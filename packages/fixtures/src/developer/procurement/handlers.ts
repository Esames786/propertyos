import {
  PO_FILTERS,
  PR_FILTERS,
  RFQ_FILTERS,
  SPEND_CATEGORIES,
  UNITS_OF_MEASURE,
  type BillProcurement,
  type MatchOptions,
  type MatchView,
  type PoFilter,
  type PoList,
  type PoView,
  type PrFilter,
  type PrList,
  type PrOptions,
  type PrView,
  type ProcEvent,
  type ProcOverview,
  type ReceiptsPage,
  type ReceiptView,
  type RfqFilter,
  type RfqList,
  type RfqOptions,
  type RfqView,
  type SpendCategory,
  type SupplierProcurement,
  type UnitOfMeasure,
} from '@repo/contracts';
import { matches as textMatches, notFound, requires, type Handler, type HandlerContext } from '../../handler-types';
import { remember, replayOf } from '../../idempotency';
import { stamp } from '../../society/handlers';
import { findBill as findPayBill, findSupplier as findPaySupplier, SUP_VIEW, supplierVisible } from '../payables/views';
import { entityOfProject, projectGoverned } from '../scope';
import { amountText, can, lineValue, matchLine, matchResult, milliOf, money, paisaOf, PO_FROM, PR_FROM, qtyText, receiptProblems, RFQ_FROM, sum } from './rules';
import { nextRef, type StoredEvent, type StoredLine, type StoredMatch, type StoredPo, type StoredPoLine, type StoredPr, type StoredRfq } from './state';
import {
  billOf,
  billSeen,
  blocksApproval,
  costCentreOfProject,
  entityRef,
  event,
  findException,
  findPo,
  findPr,
  findReceipt,
  findRfq,
  inScope,
  listed,
  liveMatches,
  liveQuotes,
  lowestQuoteIds,
  MATCH,
  matchStatus,
  matchView,
  may,
  me,
  MTE_APPROVE,
  ownPo,
  ownPr,
  pendingAmendment,
  PO_APPROVE,
  poCommitted,
  poSummary,
  poView,
  PR_APPROVE,
  PROC_MANAGE,
  projectOrderHistory,
  projectRef,
  prSummary,
  prView,
  px,
  quoteExpired,
  quoteTotal,
  readQx,
  RECEIVE,
  receivedOn,
  receiptSummary,
  receiptView,
  rfqSummary,
  rfqView,
  scopeOf,
  billedOn,
  toReceive,
  writeQx,
  type Qx,
} from './views';
import { alsoNeeds, body, crossEntityRefusal, dateOf, evidenceOf, idsOf, oneOf, path, Problems, q as query, quantityOf, amountOf, reasonOf, refuse, stateConflict, str, text, official } from './validate';

/**
 * Gate E.9 (candidate) mock API (plan §6 E.9 "Mock API"): purchase requests, RFQs, supplier quotes and the
 * selection, purchase orders and amendments, receipts, the three-way match and its exceptions, plus the two
 * E.8 connections (a supplier's procurement for Supplier 360, a bill's match for the bill workspace).
 *
 * The transport checks the `procurement` module, the permission and the suspension class first. Every
 * changing handler then follows the plan §4.2 order: (1) practice mode and the area's read permission (and
 * `supplier.view` where E.8's suppliers or bills are named); (2)+(4) authority over the record's legal entity
 * and project, with an id out of scope answering exactly like one never issued (404 for the path; the same
 * field problem for a body id); (3) the record's state (409); (5) maker ≠ checker by principal (403
 * `separation_of_duties`); (6) validation of every field, all problems at once (422); then the bound replay
 * check (E.0 `idempotency.ts`) just before the state-dependent checks (a duplicate, what remains to receive);
 * (7) mutate, then audit. A refusal changes nothing (every negative test compares the store byte for byte).
 *
 * There is no journal, posting, payment or settlement route here (E-17, E-18): an order is a commitment.
 */

const save = (x: Qx) => x.ctx.demo.save();
const who = (x: Qx) => ({ by: me(x).principalId, byName: me(x).name });
const milli = (s: string) => milliOf(s) ?? 0n;

function newId(x: Qx, prefix: string): string {
  const key = `id:${prefix}`;
  const n = (x.st.seq[key] ?? 0) + 1;
  x.st.seq[key] = n;
  return `${prefix}_n${String(n).padStart(4, '0')}`;
}

/** A project named in a body or query: one the reader may use for the need, else exactly like never issued. */
function projectFor(x: Qx, id: string, need = PROC_MANAGE): string {
  if (!id || !projectGoverned(x.ctx, [id], need) || !entityOfProject(x.ctx, id)) notFound(x.ctx);
  return id;
}

const stateFilter = <F extends string>(raw: string, list: readonly F[]): F => ((list as readonly string[]).includes(raw) ? (raw as F) : ('all' as F));
const newestFirst = <T extends { createdAt: string; ref: string }>(a: T, b: T) => (a.createdAt === b.createdAt ? b.ref.localeCompare(a.ref) : a.createdAt < b.createdAt ? 1 : -1);

/** A list's project filter: a project of the listed entity the reader may see (else 404, no oracle). */
function projectFilter(x: Qx, scopeProjects: ReadonlyArray<{ id: string }>): string {
  const p = query(x.ctx, 'project');
  if (p && !scopeProjects.some((s) => s.id === p)) notFound(x.ctx);
  return p;
}

// ---- overview -----------------------------------------------------------------------------------

function overview(ctx: HandlerContext): ProcOverview {
  const x = readQx(ctx);
  const scope = scopeOf(x);
  const ofEntity = <T extends { projectId: string; legalEntityId: string }>(r: T) => r.legalEntityId === scope.entity.id && listed(x, r);
  const prs = x.st.requests.filter(ofEntity);
  const rfqs = x.st.rfqs.filter(ofEntity);
  const pos = x.st.orders.filter(ofEntity);
  const approverPr = may(x, 'purchase_request.approve');
  const approverPo = may(x, 'purchase_order.approve');
  const exceptionDecider = may(x, 'match_exception.approve') && may(x, 'supplier.view');
  const receiver = may(x, 'goods_receipt.record');
  const recent: Array<ProcEvent & { sort: string }> = [
    ...prs.flatMap((r) => r.history.map((e) => ({ ...event(e), sort: e.at, values: { ...(e.values ?? {}) } }))),
    ...rfqs.flatMap((r) => r.history.map((e) => ({ ...event(e), sort: e.at }))),
    ...pos.flatMap((o) => projectOrderHistory(x, o.history).map((e) => ({ ...e, sort: e.at }))),
  ];
  return {
    scope,
    requests: { draft: prs.filter((r) => r.state === 'draft').length, submitted: prs.filter((r) => r.state === 'submitted').length, approvedWithoutRfq: prs.filter((r) => r.state === 'approved' && !r.rfqId).length },
    rfqs: { open: rfqs.filter((r) => r.state === 'open').length, awaitingSelection: rfqs.filter((r) => r.state === 'open' && liveQuotes(r).length > 0).length, selectedWithoutPo: rfqs.filter((r) => r.state === 'selected' && !r.poId).length },
    orders: {
      draft: pos.filter((o) => o.state === 'draft').length,
      submitted: pos.filter((o) => o.state === 'submitted').length,
      approved: pos.filter((o) => o.state === 'approved').length,
      issued: pos.filter((o) => o.state === 'issued').length,
      toReceive: pos.filter((o) => toReceive(x, o)).length,
      pendingAmendments: pos.filter((o) => !!pendingAmendment(o)).length,
    },
    matches: { exceptionRequired: pos.filter((o) => o.matches.some((m) => matchStatus(x, m) === 'exception_required')).length, exceptionPending: pos.filter((o) => o.matches.some((m) => matchStatus(x, m) === 'exception_pending')).length },
    committed: money(sum(pos.map((o) => poCommitted(x, o)))),
    mine: {
      approveRequests: approverPr ? prs.filter((r) => r.state === 'submitted' && inScope(x, r, PR_APPROVE) && !ownPr(x, r)).length : 0,
      approveOrders: approverPo ? pos.filter((o) => inScope(x, o, PO_APPROVE) && ((o.state === 'submitted' && !ownPo(x, o)) || (!!pendingAmendment(o) && pendingAmendment(o)!.preparedBy !== me(x).principalId))).length : 0,
      approveExceptions: exceptionDecider ? x.st.exceptions.filter((e) => e.legalEntityId === scope.entity.id && e.state === 'pending' && listed(x, e) && inScope(x, e, MTE_APPROVE) && e.raisedBy !== me(x).principalId && billSeen(x, e.billId)).length : 0,
      receive: receiver ? pos.filter((o) => toReceive(x, o) && inScope(x, o, RECEIVE)).length : 0,
    },
    recent: recent
      .sort((a, b) => (a.sort < b.sort ? 1 : a.sort > b.sort ? -1 : 0))
      .slice(0, 8)
      .map(({ sort: _s, ...e }) => e),
  };
}

// ---- purchase requests --------------------------------------------------------------------------

function prList(ctx: HandlerContext): PrList {
  const x = readQx(ctx);
  const scope = scopeOf(x);
  const project = projectFilter(x, scope.projects);
  const term = query(ctx, 'q');
  const state = stateFilter<PrFilter>(query(ctx, 'state'), PR_FILTERS);
  const base = x.st.requests.filter((r) => r.legalEntityId === scope.entity.id && listed(x, r) && (!project || r.projectId === project) && (!term || textMatches(term, r.ref, r.title, ...r.lines.map((l) => l.description))));
  const inFilter = (r: StoredPr, f: PrFilter) => f === 'all' || (f === 'to_source' ? r.state === 'approved' && !r.rfqId : r.state === f);
  const counts = Object.fromEntries(PR_FILTERS.map((f) => [f, base.filter((r) => inFilter(r, f)).length])) as PrList['counts'];
  const items = base.filter((r) => inFilter(r, state)).sort(newestFirst);
  const canCreate = may(x, 'procurement.manage') && x.ctx.data.projects.some((p) => p.legalEntityId === scope.entity.id && projectGoverned(ctx, [p.id], PROC_MANAGE));
  return { scope, items: items.map((r) => prSummary(x, r)), counts, canCreate };
}

function prOptions(ctx: HandlerContext): PrOptions {
  alsoNeeds(ctx, 'procurement.view');
  const x = readQx(ctx);
  const scope = scopeOf(x, PROC_MANAGE);
  return { scope, projects: scope.projects, today: ctx.at };
}

function linesOf<T>(pr: Problems, raw: unknown, max: number, each: (l: Record<string, unknown>, i: number) => T): T[] {
  const list = Array.isArray(raw) ? (raw as Array<Record<string, unknown>>) : [];
  if (!list.length) pr.add('lines', 'procurement:errors.noLines');
  if (list.length > max) pr.add('lines', 'procurement:errors.tooManyLines', { max: String(max) });
  return list.slice(0, max).map((l, i) => each(l && typeof l === 'object' ? l : {}, i));
}

function createPr(ctx: HandlerContext): PrView {
  official(ctx);
  alsoNeeds(ctx, 'procurement.view');
  const x0 = readQx(ctx);
  const b = body(ctx);
  // (2)+(4) the project: one the maker may raise for; out of scope answers like never issued.
  const projectId = projectFor(x0, str(b.projectId));
  const entityId = entityOfProject(ctx, projectId)!;
  const costCentreId = costCentreOfProject(x0, projectId);
  if (!costCentreId) refuse(ctx, 409, 'no_cost_centre', 'noCostCentre');
  // (6) every field.
  const pr = new Problems();
  const title = text(pr, 'title', b.title, 3, 120);
  const neededBy = dateOf(pr, 'neededBy', b.neededBy, ctx.at, 'future');
  const justification = text(pr, 'justification', b.justification, 3, 300);
  const lines = linesOf(pr, b.lines, 20, (l, i) => ({
    description: text(pr, `lines.${i}.description`, l.description, 3, 120),
    category: oneOf<SpendCategory>(pr, `lines.${i}.category`, l.category, SPEND_CATEGORIES, 'procurement:errors.category'),
    uom: oneOf<UnitOfMeasure>(pr, `lines.${i}.uom`, l.uom, UNITS_OF_MEASURE, 'procurement:errors.uom'),
    quantity: quantityOf(pr, `lines.${i}.quantity`, l.quantity),
    estimatedUnitPrice: amountOf(pr, `lines.${i}.estimatedUnitPrice`, l.estimatedUnitPrice),
  }));
  pr.throwIfAny(ctx);
  const input = { projectId, title, neededBy, justification, lines };
  const again = replayOf(ctx, x0.st.idempotency, { op: 'procurement.pr.create', target: projectId, input, stillAuthorized: () => projectGoverned(ctx, [projectId], PROC_MANAGE) });
  if (again) return prView(x0, findPr(x0, again));
  // (7) mutate, then audit.
  const x = writeQx(x0);
  const at = stamp(ctx);
  const id = newId(x, 'prq');
  const ref = nextRef(x.st, x.dev, entityId, 'purchase_request', ctx.at);
  const total = amountText(sum(lines.map((l) => lineValue(milli(l.quantity), paisaOf(l.estimatedUnitPrice)))));
  const r: StoredPr = {
    id,
    ref,
    legalEntityId: entityId,
    projectId,
    costCentreId: costCentreId!,
    title,
    neededBy,
    justification,
    lines: lines.map((l, i) => ({ id: `${id}_l${i + 1}`, ...l })),
    state: 'draft',
    createdBy: me(x).principalId,
    createdByName: me(x).name,
    createdAt: at,
    demo: false,
    history: [{ at, ...who(x), action: 'pr_created', values: { ref, amount: total } }],
  };
  x.st.requests.push(r);
  remember(ctx, x.st.idempotency, { op: 'procurement.pr.create', target: projectId, input }, id);
  save(x);
  return prView(x, r);
}

function prAction(action: 'submit' | 'approve' | 'reject' | 'cancel') {
  return (ctx: HandlerContext): PrView => {
    official(ctx);
    alsoNeeds(ctx, 'procurement.view');
    const x0 = readQx(ctx);
    const deciding = action === 'approve' || action === 'reject';
    // (2)+(4) the request in the person's scope for this action, else exactly like never issued.
    const r0 = findPr(x0, ctx.params.id, deciding ? PR_APPROVE : PROC_MANAGE);
    // (3) state.
    if (!can(PR_FROM, action, r0.state)) stateConflict(ctx);
    // (5) requester ≠ approver, by principal; only the requester submits or cancels their request.
    if (deciding && ownPr(x0, r0)) refuse(ctx, 403, 'separation_of_duties', 'ownRequest');
    if (!deciding && r0.createdBy !== me(x0).principalId) refuse(ctx, 403, 'not_maker', 'notMaker');
    // (6) validation.
    const note = reasonOf(ctx, action === 'reject' || (action === 'cancel' && r0.state === 'submitted'));
    // (7) mutate, then audit.
    const x = writeQx(x0);
    const r = findPr(x, r0.id, deciding ? PR_APPROVE : PROC_MANAGE);
    const at = stamp(ctx);
    if (action === 'submit') Object.assign(r, { state: 'submitted', submittedBy: me(x).principalId, submittedByName: me(x).name, submittedAt: at });
    if (deciding) Object.assign(r, { state: action === 'approve' ? 'approved' : 'rejected', decidedBy: me(x).principalId, decidedByName: me(x).name, decidedAt: at, ...(note ? { decisionNote: note } : {}) });
    if (action === 'cancel') Object.assign(r, { state: 'cancelled' });
    const total = amountText(sum(r.lines.map((l) => lineValue(milli(l.quantity), paisaOf(l.estimatedUnitPrice)))));
    r.history.push({ at, ...who(x), action: `pr_${action === 'submit' ? 'submitted' : action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'cancelled'}`, values: { ref: r.ref, amount: total }, ...(note ? { note } : {}) });
    save(x);
    return prView(x, r);
  };
}

// ---- RFQs and supplier quotes ---------------------------------------------------------------------

function rfqList(ctx: HandlerContext): RfqList {
  const x = readQx(ctx);
  const scope = scopeOf(x);
  const project = projectFilter(x, scope.projects);
  const term = query(ctx, 'q');
  const state = stateFilter<RfqFilter>(query(ctx, 'state'), RFQ_FILTERS);
  const base = x.st.rfqs.filter((r) => r.legalEntityId === scope.entity.id && listed(x, r) && (!project || r.projectId === project) && (!term || textMatches(term, r.ref, r.title, ...r.supplierIds.map((id) => x.pay.suppliers.find((s) => s.id === id)?.name))));
  const inFilter = (r: StoredRfq, f: RfqFilter) => f === 'all' || (f === 'to_select' ? r.state === 'open' && liveQuotes(r).length > 0 : r.state === f);
  const counts = Object.fromEntries(RFQ_FILTERS.map((f) => [f, base.filter((r) => inFilter(r, f)).length])) as RfqList['counts'];
  const items = base.filter((r) => inFilter(r, state)).sort(newestFirst);
  const canCreate = may(x, 'procurement.manage') && may(x, 'supplier.view');
  return { scope, items: items.map((r) => rfqSummary(x, r)), counts, canCreate };
}

function rfqOptions(ctx: HandlerContext): RfqOptions {
  alsoNeeds(ctx, 'procurement.view', 'supplier.view');
  const x = readQx(ctx);
  const named = query(ctx, 'pr');
  // A request named here is one the maker may use, else exactly like never issued (the picker is no oracle).
  const chosen = named ? findPr(x, named, PROC_MANAGE) : undefined;
  const requests = x.st.requests.filter((r) => r.state === 'approved' && !r.rfqId && listed(x, r, PROC_MANAGE)).map((r) => ({ id: r.id, ref: r.ref, title: r.title, project: projectRef(x, r.projectId), legalEntityId: r.legalEntityId }));
  // Suppliers come from E.8's scoped list: the chosen request's legal entity only.
  const suppliers = chosen
    ? x.pay.suppliers
        .filter((s) => s.legalEntityId === chosen.legalEntityId && supplierVisible(px(x), s, SUP_VIEW))
        .map((s) => ({ id: s.id, ref: s.ref, name: s.name, category: s.category, servesProject: s.projectIds.includes(chosen.projectId) }))
        .sort((a, b) => Number(b.servesProject) - Number(a.servesProject) || a.name.localeCompare(b.name))
    : [];
  return { requests, suppliers, today: ctx.at };
}

function createRfq(ctx: HandlerContext): RfqView {
  official(ctx);
  alsoNeeds(ctx, 'procurement.view', 'supplier.view');
  const x0 = readQx(ctx);
  const b = body(ctx);
  // (2)+(4) the request, in the maker's scope.
  const pr0 = findPr(x0, str(b.prId), PROC_MANAGE);
  // (3) only an approved request without a live RFQ.
  if (!can(PR_FROM, 'raiseRfq', pr0.state) || pr0.rfqId) stateConflict(ctx);
  // (4) suppliers named in the body: an unknown and a hidden one get the same problem; one of another entity is cross-entity.
  const pr = new Problems();
  const cross: string[] = [];
  const supplierIds = idsOf(b.supplierIds, 6);
  if (!supplierIds.length) pr.add('supplierIds', 'procurement:errors.noSuppliers');
  if (supplierIds.length > 6) pr.add('supplierIds', 'procurement:errors.tooManySuppliers', { max: '6' });
  for (const id of supplierIds.slice(0, 6)) {
    const s = x0.pay.suppliers.find((y) => y.id === id && supplierVisible(px(x0), y, SUP_VIEW));
    if (!s) pr.add('supplierIds', 'procurement:errors.unknownSupplier');
    else if (s.legalEntityId !== pr0.legalEntityId) cross.push('supplierIds');
  }
  if (!pr.has('supplierIds')) crossEntityRefusal(ctx, [...new Set(cross)]);
  // (6) every other field.
  const responseDue = dateOf(pr, 'responseDue', b.responseDue, ctx.at, 'future');
  pr.throwIfAny(ctx);
  const input = { prId: pr0.id, supplierIds: [...supplierIds].sort(), responseDue };
  const again = replayOf(ctx, x0.st.idempotency, { op: 'procurement.rfq.create', target: pr0.id, input, stillAuthorized: () => inScope(x0, pr0, PROC_MANAGE) });
  if (again) return rfqView(x0, findRfq(x0, again));
  const x = writeQx(x0);
  const r = findPr(x, pr0.id, PROC_MANAGE);
  const at = stamp(ctx);
  const id = newId(x, 'rfq');
  const ref = nextRef(x.st, x.dev, r.legalEntityId, 'rfq', ctx.at);
  const rfq: StoredRfq = {
    id,
    ref,
    legalEntityId: r.legalEntityId,
    projectId: r.projectId,
    prId: r.id,
    title: r.title,
    lines: r.lines.map((l, i): StoredLine => ({ id: `${id}_l${i + 1}`, description: l.description, category: l.category, uom: l.uom, quantity: l.quantity })),
    supplierIds,
    responseDue,
    state: 'open',
    quotes: [],
    createdBy: me(x).principalId,
    createdByName: me(x).name,
    createdAt: at,
    demo: false,
    history: [{ at, ...who(x), action: 'rfq_created', values: { ref, pr: r.ref, suppliers: String(supplierIds.length) } }],
  };
  x.st.rfqs.push(rfq);
  r.rfqId = id;
  r.history.push({ at, ...who(x), action: 'rfq_raised', values: { ref } });
  remember(ctx, x.st.idempotency, { op: 'procurement.rfq.create', target: r.id, input }, id);
  save(x);
  return rfqView(x, rfq);
}

function recordQuote(ctx: HandlerContext): RfqView {
  official(ctx);
  alsoNeeds(ctx, 'procurement.view');
  const x0 = readQx(ctx);
  const rfq0 = findRfq(x0, ctx.params.id, PROC_MANAGE);
  if (!can(RFQ_FROM, 'quote', rfq0.state)) stateConflict(ctx);
  const b = body(ctx);
  const pr = new Problems();
  // (4) the supplier must be one invited to this RFQ (an unknown and an uninvited id answer alike).
  const supplierId = str(b.supplierId);
  if (!supplierId) pr.add('supplierId', 'forms:errors.required');
  else if (!rfq0.supplierIds.includes(supplierId)) pr.add('supplierId', 'procurement:errors.notInvited');
  // (6) every field: one price for every line of the RFQ, and the supplier's own document.
  const supplierQuoteNo = text(pr, 'supplierQuoteNo', b.supplierQuoteNo, 1, 40);
  const quotedOn = dateOf(pr, 'quotedOn', b.quotedOn, ctx.at, 'past');
  const validUntil = dateOf(pr, 'validUntil', b.validUntil, ctx.at);
  if (!pr.has('quotedOn') && !pr.has('validUntil') && validUntil < quotedOn) pr.add('validUntil', 'procurement:errors.validBeforeQuoted');
  const daysRaw = str(b.deliveryDays);
  const deliveryDays = /^\d{1,3}$/.test(daysRaw) ? Number(daysRaw) : NaN;
  if (!daysRaw) pr.add('deliveryDays', 'forms:errors.required');
  else if (!Number.isInteger(deliveryDays) || deliveryDays < 1 || deliveryDays > 365) pr.add('deliveryDays', 'procurement:errors.deliveryDays');
  const raw = Array.isArray(b.lines) ? (b.lines as Array<Record<string, unknown>>) : [];
  const lines = rfq0.lines.map((line, i) => {
    const given = raw.find((l) => l && str(l.rfqLineId) === line.id);
    return { rfqLineId: line.id, unitPrice: amountOf(pr, `lines.${i}.unitPrice`, given?.unitPrice) };
  });
  if (raw.some((l) => !rfq0.lines.some((line) => line.id === str(l?.rfqLineId)))) pr.add('lines', 'procurement:errors.unknownLine');
  const evidence = evidenceOf(pr, b.evidence);
  if (!evidence && !pr.has('evidence')) pr.add('evidence', 'procurement:errors.evidenceRequired');
  const note = text(pr, 'note', b.note, 3, 300, true);
  pr.throwIfAny(ctx);
  const input = { rfqId: rfq0.id, supplierId, supplierQuoteNo, quotedOn, validUntil, deliveryDays, lines, evidence: evidence ?? null, note };
  const again = replayOf(ctx, x0.st.idempotency, { op: 'procurement.quote.record', target: rfq0.id, input, stillAuthorized: () => inScope(x0, rfq0, PROC_MANAGE) });
  if (again) return rfqView(x0, findRfq(x0, rfq0.id));
  // State-dependent: one live quote per supplier (withdraw the earlier one to record a revised quote).
  if (rfq0.quotes.some((y) => y.supplierId === supplierId && y.state === 'recorded')) refuse(ctx, 409, 'quote_exists', 'quoteExists', 'supplierId');
  const x = writeQx(x0);
  const rfq = findRfq(x, rfq0.id, PROC_MANAGE);
  const at = stamp(ctx);
  const id = newId(x, 'sqt');
  const ref = nextRef(x.st, x.dev, rfq.legalEntityId, 'supplier_quote', ctx.at);
  const quote = { id, ref, supplierId, supplierQuoteNo, quotedOn, validUntil, deliveryDays, lines, ...(evidence ? { evidence } : {}), ...(note ? { note } : {}), state: 'recorded' as const, recordedBy: me(x).principalId, recordedByName: me(x).name, recordedAt: at };
  rfq.quotes.push(quote);
  const supplier = x.pay.suppliers.find((s) => s.id === supplierId)?.name ?? '';
  rfq.history.push({ at, ...who(x), action: 'quote_recorded', values: { ref, supplier, amount: amountText(quoteTotal(rfq, quote)) } });
  remember(ctx, x.st.idempotency, { op: 'procurement.quote.record', target: rfq.id, input }, rfq.id);
  save(x);
  return rfqView(x, rfq);
}

function withdrawQuote(ctx: HandlerContext): RfqView {
  official(ctx);
  alsoNeeds(ctx, 'procurement.view');
  const x0 = readQx(ctx);
  const rfq0 = findRfq(x0, ctx.params.id, PROC_MANAGE);
  const quote0 = rfq0.quotes.find((y) => y.id === ctx.params.sub);
  if (!quote0) notFound(ctx);
  if (!can(RFQ_FROM, 'withdrawQuote', rfq0.state) || quote0.state !== 'recorded') stateConflict(ctx);
  const reason = reasonOf(ctx, true);
  const x = writeQx(x0);
  const rfq = findRfq(x, rfq0.id, PROC_MANAGE);
  const quote = rfq.quotes.find((y) => y.id === quote0.id)!;
  const at = stamp(ctx);
  Object.assign(quote, { state: 'withdrawn', withdrawnByName: me(x).name, withdrawnAt: at });
  rfq.history.push({ at, ...who(x), action: 'quote_withdrawn', values: { ref: quote.ref, supplier: x.pay.suppliers.find((s) => s.id === quote.supplierId)?.name ?? '' }, note: reason });
  save(x);
  return rfqView(x, rfq);
}

/** The selection: never automatic (no default, owner decision E-31); a written reason; only a live, unexpired quote. */
function selectQuote(ctx: HandlerContext): RfqView {
  official(ctx);
  alsoNeeds(ctx, 'procurement.view');
  const x0 = readQx(ctx);
  const rfq0 = findRfq(x0, ctx.params.id, PROC_MANAGE);
  if (!can(RFQ_FROM, 'select', rfq0.state)) stateConflict(ctx);
  const b = body(ctx);
  const pr = new Problems();
  const quoteId = str(b.quoteId);
  const quote0 = quoteId ? rfq0.quotes.find((y) => y.id === quoteId) : undefined;
  if (!quoteId) pr.add('quoteId', 'procurement:errors.chooseQuote');
  else if (!quote0) pr.add('quoteId', 'procurement:errors.unknownQuote');
  const reason = text(pr, 'reason', b.reason, 10, 300);
  pr.throwIfAny(ctx);
  // The named quote's own state: a withdrawn or lapsed quote cannot be selected.
  if (quote0!.state !== 'recorded' || quoteExpired(x0, quote0!)) refuse(ctx, 409, 'quote_not_selectable', 'quoteNotSelectable', 'quoteId');
  const x = writeQx(x0);
  const rfq = findRfq(x, rfq0.id, PROC_MANAGE);
  const quote = rfq.quotes.find((y) => y.id === quoteId)!;
  const at = stamp(ctx);
  const lowest = lowestQuoteIds(x, rfq);
  rfq.selection = { quoteId, reason, lowestQuoteIds: lowest, by: me(x).principalId, byName: me(x).name, at };
  rfq.state = 'selected';
  rfq.history.push({ at, ...who(x), action: lowest.includes(quoteId) ? 'quote_selected_lowest' : 'quote_selected_not_lowest', values: { ref: quote.ref, supplier: x.pay.suppliers.find((s) => s.id === quote.supplierId)?.name ?? '', amount: amountText(quoteTotal(rfq, quote)) }, note: reason });
  save(x);
  return rfqView(x, rfq);
}

function cancelRfq(ctx: HandlerContext): RfqView {
  official(ctx);
  alsoNeeds(ctx, 'procurement.view');
  const x0 = readQx(ctx);
  const rfq0 = findRfq(x0, ctx.params.id, PROC_MANAGE);
  if (!can(RFQ_FROM, 'cancel', rfq0.state) || rfq0.poId) stateConflict(ctx);
  const reason = reasonOf(ctx, true);
  const x = writeQx(x0);
  const rfq = findRfq(x, rfq0.id, PROC_MANAGE);
  const at = stamp(ctx);
  rfq.state = 'cancelled';
  rfq.history.push({ at, ...who(x), action: 'rfq_cancelled', values: { ref: rfq.ref }, note: reason });
  // The request may be sourced again.
  const r = x.st.requests.find((y) => y.id === rfq.prId);
  if (r && r.rfqId === rfq.id) {
    delete r.rfqId;
    r.history.push({ at, ...who(x), action: 'rfq_cancelled', values: { ref: rfq.ref } });
  }
  save(x);
  return rfqView(x, rfq);
}

// ---- purchase orders ------------------------------------------------------------------------------

function poList(ctx: HandlerContext): PoList {
  const x = readQx(ctx);
  const scope = scopeOf(x);
  const project = projectFilter(x, scope.projects);
  const supplier = query(ctx, 'supplier');
  const term = query(ctx, 'q');
  const state = stateFilter<PoFilter>(query(ctx, 'state'), PO_FILTERS);
  const base = x.st.orders.filter((o) => o.legalEntityId === scope.entity.id && listed(x, o) && (!project || o.projectId === project) && (!supplier || o.supplierId === supplier) && (!term || textMatches(term, o.ref, x.pay.suppliers.find((s) => s.id === o.supplierId)?.name, ...o.lines.map((l) => l.description))));
  const hasStatus = (o: StoredPo, s: 'exception_required' | 'exception_pending') => o.matches.some((m) => matchStatus(x, m) === s);
  const inFilter = (o: StoredPo, f: PoFilter) =>
    f === 'all' || (f === 'open' ? o.state === 'approved' || o.state === 'issued' : f === 'to_receive' ? toReceive(x, o) : f === 'amendment_pending' ? !!pendingAmendment(o) : f === 'exception_required' || f === 'exception_pending' ? hasStatus(o, f) : o.state === f);
  const counts = Object.fromEntries(PO_FILTERS.map((f) => [f, base.filter((o) => inFilter(o, f)).length])) as PoList['counts'];
  const items = base.filter((o) => inFilter(o, state)).sort(newestFirst);
  const byCc = new Map<string, { committed: bigint; orders: number }>();
  for (const o of base) {
    const c = poCommitted(x, o);
    if (c <= 0n) continue;
    const e = byCc.get(o.costCentreId) ?? { committed: 0n, orders: 0 };
    byCc.set(o.costCentreId, { committed: e.committed + c, orders: e.orders + 1 });
  }
  return {
    scope,
    items: items.map((o) => poSummary(x, o)),
    counts,
    commitments: [...byCc.entries()].map(([id, v]) => ({ costCentre: poSummary(x, base.find((o) => o.costCentreId === id)!).costCentre, committed: money(v.committed), orders: v.orders })),
    budgetsVisible: may(x, 'expense.view'),
  };
}

function createPo(ctx: HandlerContext): PoView {
  official(ctx);
  alsoNeeds(ctx, 'procurement.view');
  const x0 = readQx(ctx);
  const b = body(ctx);
  const rfq0 = findRfq(x0, str(b.rfqId), PROC_MANAGE);
  if (!can(RFQ_FROM, 'createPo', rfq0.state) || rfq0.poId || !rfq0.selection) stateConflict(ctx);
  const quote0 = rfq0.quotes.find((y) => y.id === rfq0.selection!.quoteId)!;
  // The selected quote must still be live and valid: an order is never placed on a lapsed quote (fail closed).
  if (quote0.state !== 'recorded' || quoteExpired(x0, quote0)) refuse(ctx, 409, 'quote_not_selectable', 'quoteLapsed');
  const supplier = x0.pay.suppliers.find((s) => s.id === quote0.supplierId);
  if (!supplier || supplier.legalEntityId !== rfq0.legalEntityId) crossEntityRefusal(ctx, ['rfqId']);
  const costCentreId = costCentreOfProject(x0, rfq0.projectId);
  if (!costCentreId) refuse(ctx, 409, 'no_cost_centre', 'noCostCentre');
  const pr = new Problems();
  const deliverBy = dateOf(pr, 'deliverBy', b.deliverBy, ctx.at, 'future');
  const terms = text(pr, 'terms', b.terms, 3, 300, true);
  pr.throwIfAny(ctx);
  const input = { rfqId: rfq0.id, deliverBy, terms };
  const again = replayOf(ctx, x0.st.idempotency, { op: 'procurement.po.create', target: rfq0.id, input, stillAuthorized: () => inScope(x0, rfq0, PROC_MANAGE) });
  if (again) return poView(x0, findPo(x0, again));
  const x = writeQx(x0);
  const rfq = findRfq(x, rfq0.id, PROC_MANAGE);
  const at = stamp(ctx);
  const id = newId(x, 'pco');
  const ref = nextRef(x.st, x.dev, rfq.legalEntityId, 'purchase_order', ctx.at);
  const lines: StoredPoLine[] = rfq.lines.map((l, i) => ({ id: `${id}_l${i + 1}`, description: l.description, category: l.category, uom: l.uom, quantity: l.quantity, unitPrice: quote0.lines.find((y) => y.rfqLineId === l.id)!.unitPrice, rfqLineId: l.id }));
  const po: StoredPo = {
    id,
    ref,
    legalEntityId: rfq.legalEntityId,
    projectId: rfq.projectId,
    costCentreId: costCentreId!,
    supplierId: quote0.supplierId,
    rfqId: rfq.id,
    prId: rfq.prId,
    orderDate: ctx.at,
    deliverBy,
    ...(terms ? { terms } : {}),
    lines,
    version: 1,
    state: 'draft',
    createdBy: me(x).principalId,
    createdByName: me(x).name,
    createdAt: at,
    amendments: [],
    matches: [],
    demo: false,
    history: [],
  };
  const total = amountText(sum(lines.map((l) => lineValue(milli(l.quantity), paisaOf(l.unitPrice)))));
  po.history.push({ at, ...who(x), action: 'po_created', values: { ref, rfq: rfq.ref, amount: total } });
  x.st.orders.push(po);
  rfq.poId = id;
  rfq.state = 'ordered';
  rfq.history.push({ at, ...who(x), action: 'po_created', values: { ref, amount: total } });
  remember(ctx, x.st.idempotency, { op: 'procurement.po.create', target: rfq.id, input }, id);
  save(x);
  return poView(x, po);
}

/** Only a draft can be edited: once submitted, approved or issued an order changes by amendment only. */
function editPo(ctx: HandlerContext): PoView {
  official(ctx);
  alsoNeeds(ctx, 'procurement.view');
  const x0 = readQx(ctx);
  const po0 = findPo(x0, ctx.params.id, PROC_MANAGE);
  if (!can(PO_FROM, 'edit', po0.state)) refuse(ctx, 409, 'po_immutable', 'poImmutable');
  const b = body(ctx);
  const pr = new Problems();
  const deliverBy = dateOf(pr, 'deliverBy', b.deliverBy, ctx.at, 'future');
  const terms = text(pr, 'terms', b.terms, 3, 300, true);
  pr.throwIfAny(ctx);
  const x = writeQx(x0);
  const po = findPo(x, po0.id, PROC_MANAGE);
  const at = stamp(ctx);
  po.deliverBy = deliverBy;
  if (terms) po.terms = terms;
  else delete po.terms;
  po.history.push({ at, ...who(x), action: 'po_edited', values: { ref: po.ref, date: deliverBy } });
  save(x);
  return poView(x, po);
}

function poAction(action: 'submit' | 'approve' | 'reject' | 'issue' | 'close' | 'cancel') {
  return (ctx: HandlerContext): PoView => {
    official(ctx);
    alsoNeeds(ctx, 'procurement.view');
    const x0 = readQx(ctx);
    const deciding = action === 'approve' || action === 'reject';
    const po0 = findPo(x0, ctx.params.id, deciding ? PO_APPROVE : PROC_MANAGE);
    // (3) state, and what hangs on the order.
    if (!can(PO_FROM, action, po0.state)) stateConflict(ctx);
    if ((action === 'issue' || action === 'close' || action === 'cancel') && pendingAmendment(po0)) refuse(ctx, 409, 'amendment_pending', 'amendmentPending');
    if (action === 'cancel' && po0.state === 'issued' && (x0.st.receipts.some((r) => r.poId === po0.id) || liveMatches(x0, po0).length > 0)) refuse(ctx, 409, 'po_has_receipts', 'poHasReceipts');
    // (5) PO maker ≠ PO approver, by principal (the server refuses even a person holding both permissions).
    if (deciding && ownPo(x0, po0)) refuse(ctx, 403, 'separation_of_duties', 'ownOrder');
    // (6) validation.
    const note = reasonOf(ctx, action === 'reject' || action === 'close' || action === 'cancel');
    const x = writeQx(x0);
    const po = findPo(x, po0.id, deciding ? PO_APPROVE : PROC_MANAGE);
    const at = stamp(ctx);
    if (action === 'submit') Object.assign(po, { state: 'submitted', submittedBy: me(x).principalId, submittedByName: me(x).name, submittedAt: at });
    if (deciding) Object.assign(po, { state: action === 'approve' ? 'approved' : 'rejected', decidedBy: me(x).principalId, decidedByName: me(x).name, decidedAt: at, ...(note ? { decisionNote: note } : {}) });
    // "Issued (recorded)": nothing is sent to the supplier by the prototype.
    if (action === 'issue') Object.assign(po, { state: 'issued', issuedBy: me(x).principalId, issuedByName: me(x).name, issuedAt: at });
    if (action === 'close') Object.assign(po, { state: 'closed', closedByName: me(x).name, closedAt: at, closeReason: note });
    if (action === 'cancel') Object.assign(po, { state: 'cancelled', cancelledByName: me(x).name, cancelReason: note });
    const total = amountText(sum(po.lines.map((l) => lineValue(milli(l.quantity), paisaOf(l.unitPrice)))));
    po.history.push({ at, ...who(x), action: `po_${action === 'submit' ? 'submitted' : action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : action === 'issue' ? 'issued' : action === 'close' ? 'closed' : 'cancelled'}`, values: { ref: po.ref, amount: total }, ...(note ? { note } : {}) });
    save(x);
    return poView(x, po);
  };
}

/** An amendment to an approved or issued order: the proposed lines, re-approved by someone else before they apply. */
function createAmendment(ctx: HandlerContext): PoView {
  official(ctx);
  alsoNeeds(ctx, 'procurement.view');
  const x0 = readQx(ctx);
  const po0 = findPo(x0, ctx.params.id, PROC_MANAGE);
  if (!can(PO_FROM, 'amend', po0.state)) stateConflict(ctx);
  if (pendingAmendment(po0)) refuse(ctx, 409, 'amendment_pending', 'amendmentPending');
  const b = body(ctx);
  const pr = new Problems();
  const reason = text(pr, 'reason', b.reason, 3, 300);
  const deliverBy = str(b.deliverBy) ? dateOf(pr, 'deliverBy', b.deliverBy, ctx.at, 'future') : po0.deliverBy;
  const raw = Array.isArray(b.lines) ? (b.lines as Array<Record<string, unknown>>) : [];
  if (raw.some((l) => !po0.lines.some((line) => line.id === str(l?.lineId)))) pr.add('lines', 'procurement:errors.unknownLine');
  const received = receivedOn(x0, po0);
  const billed = billedOn(x0, po0);
  const lines: StoredPoLine[] = po0.lines.map((line, i) => {
    const given = raw.find((l) => l && str(l.lineId) === line.id);
    const quantity = given ? quantityOf(pr, `lines.${i}.quantity`, given.quantity) : line.quantity;
    const unitPrice = given ? amountOf(pr, `lines.${i}.unitPrice`, given.unitPrice) : line.unitPrice;
    // Never below what was already received or billed on the line.
    const floor = (received.get(line.id) ?? 0n) > (billed.get(line.id) ?? 0n) ? (received.get(line.id) ?? 0n) : (billed.get(line.id) ?? 0n);
    if (!pr.has(`lines.${i}.quantity`) && milli(quantity) < floor) pr.add(`lines.${i}.quantity`, 'procurement:errors.belowReceived', { received: qtyText(floor) });
    return { ...line, quantity, unitPrice };
  });
  const changed = deliverBy !== po0.deliverBy || lines.some((l, i) => l.quantity !== po0.lines[i]!.quantity || l.unitPrice !== po0.lines[i]!.unitPrice);
  if (!pr.any() && !changed) pr.add('lines', 'procurement:errors.noChange');
  pr.throwIfAny(ctx);
  const input = { poId: po0.id, reason, deliverBy, lines: lines.map((l) => ({ id: l.id, quantity: l.quantity, unitPrice: l.unitPrice })) };
  const again = replayOf(ctx, x0.st.idempotency, { op: 'procurement.po.amend', target: po0.id, input, stillAuthorized: () => inScope(x0, po0, PROC_MANAGE) });
  if (again) return poView(x0, findPo(x0, again));
  const x = writeQx(x0);
  const po = findPo(x, po0.id, PROC_MANAGE);
  const at = stamp(ctx);
  const n = Math.max(po.version, ...po.amendments.map((a) => a.n)) + 1;
  po.amendments.push({ n, state: 'submitted', reason, deliverBy, lines, before: po.lines.map((l) => ({ ...l })), beforeDeliverBy: po.deliverBy, preparedBy: me(x).principalId, preparedByName: me(x).name, preparedAt: at });
  po.history.push({ at, ...who(x), action: 'amendment_submitted', values: { ref: po.ref, n: String(n), amount: amountText(sum(lines.map((l) => lineValue(milli(l.quantity), paisaOf(l.unitPrice))))) }, note: reason });
  remember(ctx, x.st.idempotency, { op: 'procurement.po.amend', target: po.id, input }, po.id);
  save(x);
  return poView(x, po);
}

function amendmentAction(action: 'approve' | 'reject' | 'withdraw') {
  return (ctx: HandlerContext): PoView => {
    official(ctx);
    alsoNeeds(ctx, 'procurement.view');
    const x0 = readQx(ctx);
    const deciding = action !== 'withdraw';
    const po0 = findPo(x0, ctx.params.id, deciding ? PO_APPROVE : PROC_MANAGE);
    const a0 = po0.amendments.find((a) => String(a.n) === ctx.params.sub);
    if (!a0) notFound(ctx);
    if (a0.state !== 'submitted') stateConflict(ctx);
    // An approval re-checks what arrived since: the amended quantities are still at least what was received.
    if (action === 'approve') {
      const received = receivedOn(x0, po0);
      if (a0.lines.some((l) => milli(l.quantity) < (received.get(l.id) ?? 0n))) refuse(ctx, 409, 'below_received', 'belowReceived');
    }
    // (5) the amendment's maker ≠ its approver; only its maker withdraws it.
    if (deciding && a0.preparedBy === me(x0).principalId) refuse(ctx, 403, 'separation_of_duties', 'ownAmendment');
    if (!deciding && a0.preparedBy !== me(x0).principalId) refuse(ctx, 403, 'not_maker', 'notMaker');
    const note = reasonOf(ctx, action === 'reject');
    const x = writeQx(x0);
    const po = findPo(x, po0.id, deciding ? PO_APPROVE : PROC_MANAGE);
    const a = po.amendments.find((y) => y.n === a0.n)!;
    const at = stamp(ctx);
    if (action === 'approve') {
      Object.assign(a, { state: 'approved', decidedBy: me(x).principalId, decidedByName: me(x).name, decidedAt: at, ...(note ? { decisionNote: note } : {}) });
      po.lines = a.lines.map((l) => ({ ...l }));
      po.deliverBy = a.deliverBy;
      po.version = a.n;
    }
    if (action === 'reject') Object.assign(a, { state: 'rejected', decidedBy: me(x).principalId, decidedByName: me(x).name, decidedAt: at, decisionNote: note });
    if (action === 'withdraw') Object.assign(a, { state: 'withdrawn' });
    po.history.push({ at, ...who(x), action: `amendment_${action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'withdrawn'}`, values: { ref: po.ref, n: String(a.n), amount: amountText(sum(a.lines.map((l) => lineValue(milli(l.quantity), paisaOf(l.unitPrice))))) }, ...(note ? { note } : {}) });
    save(x);
    return poView(x, po);
  };
}

// ---- receipts ----------------------------------------------------------------------------------

/** A goods or service receipt: never above what remains to receive, never against a closed or cancelled order. */
function createReceipt(ctx: HandlerContext): PoView {
  official(ctx);
  alsoNeeds(ctx, 'procurement.view');
  const x0 = readQx(ctx);
  const po0 = findPo(x0, ctx.params.id, RECEIVE);
  if (!can(PO_FROM, 'receive', po0.state)) refuse(ctx, 409, 'po_not_receivable', 'poNotReceivable');
  const b = body(ctx);
  const pr = new Problems();
  const receivedOnDate = dateOf(pr, 'receivedOn', b.receivedOn, ctx.at, 'past');
  if (!pr.has('receivedOn') && receivedOnDate < po0.orderDate) pr.add('receivedOn', 'procurement:errors.beforeOrder');
  const raw = Array.isArray(b.lines) ? (b.lines as Array<Record<string, unknown>>) : [];
  const given = raw.filter((l) => l && str(l.quantity) !== '' && str(l.quantity) !== '0');
  if (!given.length) pr.add('lines', 'procurement:errors.noReceiptLines');
  const seen = new Set<string>();
  const lines = given.map((l, i) => {
    const poLineId = str(l.poLineId);
    if (!po0.lines.some((line) => line.id === poLineId)) pr.add(`lines.${i}.poLineId`, 'procurement:errors.unknownLine');
    else if (seen.has(poLineId)) pr.add(`lines.${i}.poLineId`, 'procurement:errors.duplicateLine');
    seen.add(poLineId);
    return { poLineId, quantity: quantityOf(pr, `lines.${i}.quantity`, l.quantity) };
  });
  const note = text(pr, 'note', b.note, 3, 300, true);
  const evidence = evidenceOf(pr, b.evidence);
  if (!evidence && !pr.has('evidence')) pr.add('evidence', 'procurement:errors.deliveryNoteRequired');
  pr.throwIfAny(ctx);
  const input = { poId: po0.id, receivedOn: receivedOnDate, lines: [...lines].sort((a, c) => a.poLineId.localeCompare(c.poLineId)), note, evidence: evidence ?? null };
  const again = replayOf(ctx, x0.st.idempotency, { op: 'procurement.receipt.create', target: po0.id, input, stillAuthorized: () => inScope(x0, po0, RECEIVE) });
  if (again) return poView(x0, findPo(x0, po0.id));
  // State-dependent: the cumulative received quantity never exceeds the ordered quantity (checked and written atomically).
  const received = receivedOn(x0, po0);
  const over = receiptProblems(lines.map((l) => ({ lineId: l.poLineId, ordered: milli(po0.lines.find((y) => y.id === l.poLineId)!.quantity), received: received.get(l.poLineId) ?? 0n, requested: milli(l.quantity) })));
  if (over.length) {
    const pr2 = new Problems();
    for (const o of over) pr2.add(`lines.${lines.findIndex((l) => l.poLineId === o.lineId)}.quantity`, 'procurement:errors.overReceipt', { remaining: qtyText(o.remaining) });
    pr2.throwIfAny(ctx, 'over_receipt');
  }
  const x = writeQx(x0);
  const po = findPo(x, po0.id, RECEIVE);
  const at = stamp(ctx);
  const id = newId(x, 'grn');
  const ref = nextRef(x.st, x.dev, po.legalEntityId, 'goods_receipt', ctx.at);
  x.st.receipts.push({ id, ref, legalEntityId: po.legalEntityId, projectId: po.projectId, poId: po.id, receivedOn: receivedOnDate, lines, ...(note ? { note } : {}), ...(evidence ? { evidence } : {}), receivedBy: me(x).principalId, receivedByName: me(x).name, receivedAt: at, history: [{ at, ...who(x), action: 'receipt_recorded', values: { ref, po: po.ref, lines: String(lines.length) } }] });
  po.history.push({ at, ...who(x), action: 'receipt_recorded', values: { ref, lines: String(lines.length) } });
  remember(ctx, x.st.idempotency, { op: 'procurement.receipt.create', target: po.id, input }, id);
  save(x);
  return poView(x, po);
}

function receiptsPage(ctx: HandlerContext): ReceiptsPage {
  const x = readQx(ctx);
  const scope = scopeOf(x);
  const project = projectFilter(x, scope.projects);
  const ofList = <T extends { projectId: string; legalEntityId: string }>(r: T) => r.legalEntityId === scope.entity.id && listed(x, r) && (!project || r.projectId === project);
  const poFilter = query(ctx, 'po');
  const receipts = x.st.receipts.filter((r) => ofList(r) && (!poFilter || r.poId === poFilter)).sort((a, b) => (a.receivedAt < b.receivedAt ? 1 : -1));
  return {
    scope,
    receipts: receipts.map((r) => receiptSummary(x, r)),
    toReceive: x.st.orders.filter((o) => ofList(o) && toReceive(x, o)).map((o) => poSummary(x, o)),
    canReceive: may(x, 'goods_receipt.record'),
  };
}

// ---- the three-way match ----------------------------------------------------------------------------

/** E.8 bills the matcher may link to this order: same supplier, entity and cost centre; not approved; not matched. */
function matchOptions(ctx: HandlerContext): MatchOptions {
  alsoNeeds(ctx, 'procurement.view', 'supplier.view');
  const x = readQx(ctx);
  const po = findPo(x, ctx.params.id, MATCH);
  const taken = new Set(x.st.orders.flatMap((o) => liveMatches(x, o).map((m) => m.billId)));
  const bills = x.pay.bills.filter((b) => b.supplierId === po.supplierId && b.legalEntityId === po.legalEntityId && (b.state === 'draft' || b.state === 'submitted') && b.lines.every((l) => l.costCentreId === po.costCentreId) && !taken.has(b.id) && billSeen(x, b.id));
  return { bills: bills.map((b) => ({ id: b.id, ref: b.ref, supplierInvoiceNo: b.supplierInvoiceNo, state: b.state, total: money(sum(b.lines.map((l) => paisaOf(l.amount)))), invoiceDate: b.invoiceDate })) };
}

const ref2 = (poId: string, n: number) => `${poId}#${n}`;

function createMatch(ctx: HandlerContext): PoView {
  official(ctx);
  alsoNeeds(ctx, 'procurement.view', 'supplier.view');
  const x0 = readQx(ctx);
  const po0 = findPo(x0, ctx.params.id, MATCH);
  if (!can(PO_FROM, 'match', po0.state)) stateConflict(ctx);
  const b = body(ctx);
  const pr = new Problems();
  // (4) the bill, by E.8's rule: an unknown and a hidden bill give the same problem; another entity's is cross-entity.
  const billId = str(b.billId);
  const bill = billId ? x0.pay.bills.find((y) => y.id === billId && billSeen(x0, y.id)) : undefined;
  if (!billId) pr.add('billId', 'procurement:errors.chooseBill');
  else if (!bill) pr.add('billId', 'procurement:errors.unknownBill');
  else if (bill.legalEntityId !== po0.legalEntityId) crossEntityRefusal(ctx, ['billId']);
  else if (bill.supplierId !== po0.supplierId) pr.add('billId', 'procurement:errors.supplierDiffers');
  else if (bill.lines.some((l) => l.costCentreId !== po0.costCentreId)) pr.add('billId', 'procurement:errors.billCostCentre');
  // (3) the bill's own state: only a draft or a bill awaiting approval is matched.
  if (bill && !pr.has('billId') && bill.state !== 'draft' && bill.state !== 'submitted') refuse(ctx, 409, 'bill_not_matchable', 'billNotMatchable', 'billId');
  // (6) the lines: positive quantities and amounts that together are exactly the bill's total.
  const raw = Array.isArray(b.lines) ? (b.lines as Array<Record<string, unknown>>) : [];
  const given = raw.filter((l) => l && (str(l.quantity) !== '' || str(l.amount) !== ''));
  if (!given.length) pr.add('lines', 'procurement:errors.noMatchLines');
  const seen = new Set<string>();
  const lines = given.map((l, i) => {
    const poLineId = str(l.poLineId);
    if (!po0.lines.some((line) => line.id === poLineId)) pr.add(`lines.${i}.poLineId`, 'procurement:errors.unknownLine');
    else if (seen.has(poLineId)) pr.add(`lines.${i}.poLineId`, 'procurement:errors.duplicateLine');
    seen.add(poLineId);
    return { poLineId, quantity: quantityOf(pr, `lines.${i}.quantity`, l.quantity), amount: amountOf(pr, `lines.${i}.amount`, l.amount) };
  });
  if (bill && !pr.any()) {
    const billTotal = sum(bill.lines.map((l) => paisaOf(l.amount)));
    const allocated = sum(lines.map((l) => paisaOf(l.amount)));
    if (allocated !== billTotal) pr.add('lines', 'procurement:errors.matchTotal', { total: amountText(billTotal), allocated: amountText(allocated) });
  }
  pr.throwIfAny(ctx);
  const input = { poId: po0.id, billId, lines: [...lines].sort((a, c) => a.poLineId.localeCompare(c.poLineId)) };
  const again = replayOf(ctx, x0.st.idempotency, { op: 'procurement.match.create', target: po0.id, input, stillAuthorized: () => inScope(x0, po0, MATCH) && billSeen(x0, billId) });
  if (again) return poView(x0, findPo(x0, again.split('#')[0]));
  // State-dependent: one live match per bill, whatever the order.
  if (x0.st.orders.some((o) => liveMatches(x0, o).some((m) => m.billId === billId))) refuse(ctx, 409, 'bill_already_matched', 'billAlreadyMatched', 'billId');
  // Zero tolerance (E-31): each line against the ordered price and what was received and not yet billed.
  const received = receivedOn(x0, po0);
  const billedElsewhere = billedOn(x0, po0);
  const stored = lines.map((l) => {
    const line = po0.lines.find((y) => y.id === l.poLineId)!;
    const r = matchLine({ unitPrice: paisaOf(line.unitPrice), received: received.get(line.id) ?? 0n, billedElsewhere: billedElsewhere.get(line.id) ?? 0n, billedQty: milli(l.quantity), billedAmount: paisaOf(l.amount) });
    return { poLineId: l.poLineId, quantity: l.quantity, amount: l.amount, unitPrice: line.unitPrice, available: qtyText(r.available), expected: amountText(r.expected), issues: r.issues };
  });
  const result = matchResult(stored);
  const x = writeQx(x0);
  const po = findPo(x, po0.id, MATCH);
  const at = stamp(ctx);
  const n = po.matches.length + 1;
  const m: StoredMatch = { n, billId, lines: stored, result, matchedBy: me(x).principalId, matchedByName: me(x).name, matchedAt: at };
  po.matches.push(m);
  const billRow = billOf(x, billId)!;
  po.history.push({ at, ...who(x), action: 'bill_matched', values: { ref: billRow.ref, amount: amountText(sum(billRow.lines.map((l) => paisaOf(l.amount)))), result }, billId });
  remember(ctx, x.st.idempotency, { op: 'procurement.match.create', target: po.id, input }, ref2(po.id, n));
  save(x);
  return poView(x, po);
}

function matchOf(x: Qx, po: StoredPo, sub: string | undefined): StoredMatch {
  const m = po.matches.find((y) => String(y.n) === sub);
  // A match whose bill the reader may not see answers like one never made.
  if (!m || !billSeen(x, m.billId)) notFound(x.ctx);
  return m;
}

function removeMatch(ctx: HandlerContext): PoView {
  official(ctx);
  alsoNeeds(ctx, 'procurement.view', 'supplier.view');
  const x0 = readQx(ctx);
  const po0 = findPo(x0, ctx.params.id, MATCH);
  const m0 = matchOf(x0, po0, ctx.params.sub);
  if (m0.removed || billOf(x0, m0.billId)?.state === 'approved' || matchStatus(x0, m0) === 'exception_pending') stateConflict(ctx);
  const reason = reasonOf(ctx, true);
  const x = writeQx(x0);
  const po = findPo(x, po0.id, MATCH);
  const m = po.matches.find((y) => y.n === m0.n)!;
  const at = stamp(ctx);
  m.removed = { by: me(x).principalId, byName: me(x).name, at, reason };
  po.history.push({ at, ...who(x), action: 'match_removed', values: { ref: billOf(x, m.billId)?.ref ?? '' }, note: reason, billId: m.billId });
  save(x);
  return poView(x, po);
}

/** Raises an exception for a match with a difference: a second person must approve it before the bill can be (E-31). */
function raiseException(ctx: HandlerContext): PoView {
  official(ctx);
  alsoNeeds(ctx, 'procurement.view', 'supplier.view');
  const x0 = readQx(ctx);
  const po0 = findPo(x0, ctx.params.id, MATCH);
  const m0 = matchOf(x0, po0, ctx.params.sub);
  if (matchStatus(x0, m0) !== 'exception_required' || billOf(x0, m0.billId)?.state === 'approved') stateConflict(ctx);
  const reason = reasonOf(ctx, true, 10);
  const x = writeQx(x0);
  const po = findPo(x, po0.id, MATCH);
  const m = po.matches.find((y) => y.n === m0.n)!;
  const at = stamp(ctx);
  const id = newId(x, 'mte');
  const ref = nextRef(x.st, x.dev, po.legalEntityId, 'match_exception', ctx.at);
  const bill = billOf(x, m.billId)!;
  const e: StoredEvent = { at, ...who(x), action: 'exception_raised', values: { ref, bill: bill.ref }, note: reason };
  x.st.exceptions.push({ id, ref, legalEntityId: po.legalEntityId, projectId: po.projectId, poId: po.id, matchN: m.n, billId: m.billId, reason, state: 'pending', raisedBy: me(x).principalId, raisedByName: me(x).name, raisedAt: at, history: [e] });
  m.exceptionId = id;
  po.history.push({ ...e, billId: m.billId });
  save(x);
  return poView(x, po);
}

function exceptionAction(action: 'approve' | 'reject') {
  return (ctx: HandlerContext): PoView => {
    official(ctx);
    alsoNeeds(ctx, 'procurement.view', 'supplier.view');
    const x0 = readQx(ctx);
    const e0 = findException(x0, ctx.params.id, MTE_APPROVE);
    // The decider must be able to see the bill the exception is about; otherwise exactly like never raised.
    if (!billSeen(x0, e0.billId)) notFound(ctx);
    if (e0.state !== 'pending') stateConflict(ctx);
    // (5) whoever raised it never approves it (by principal).
    if (e0.raisedBy === me(x0).principalId) refuse(ctx, 403, 'separation_of_duties', 'ownException');
    const note = reasonOf(ctx, action === 'reject');
    const x = writeQx(x0);
    const e = findException(x, e0.id, MTE_APPROVE);
    const po = x.st.orders.find((o) => o.id === e.poId)!;
    const at = stamp(ctx);
    Object.assign(e, { state: action === 'approve' ? 'approved' : 'rejected', decidedBy: me(x).principalId, decidedByName: me(x).name, decidedAt: at, ...(note ? { decisionNote: note } : {}) });
    const ev: StoredEvent = { at, ...who(x), action: action === 'approve' ? 'exception_approved' : 'exception_rejected', values: { ref: e.ref, bill: billOf(x, e.billId)?.ref ?? '' }, ...(note ? { note } : {}) };
    e.history.push(ev);
    po.history.push({ ...ev, billId: e.billId });
    save(x);
    return poView(x, po);
  };
}

// ---- E.8 connections -----------------------------------------------------------------------------

/** Supplier 360's procurement tab: RFQs, quotes and orders of the supplier in the reader's projects. */
function supplierProcurement(ctx: HandlerContext): SupplierProcurement {
  alsoNeeds(ctx, 'supplier.view');
  const x = readQx(ctx);
  const s = findPaySupplier(px(x), ctx.params.id);
  const rfqs = x.st.rfqs.filter((r) => r.supplierIds.includes(s.id) && inScope(x, r));
  const orders = x.st.orders.filter((o) => o.supplierId === s.id && inScope(x, o));
  const quotes = rfqs.flatMap((r) => r.quotes.filter((y) => y.supplierId === s.id).map((y) => ({ id: y.id, ref: y.ref, rfqId: r.id, rfqRef: r.ref, total: money(quoteTotal(r, y)), state: y.state, selected: r.selection?.quoteId === y.id, quotedOn: y.quotedOn })));
  const activity = [
    ...rfqs.flatMap((r) => r.history.filter((e) => e.values?.supplier === s.name || e.action === 'rfq_created').map(event)),
    ...orders.flatMap((o) => projectOrderHistory(x, o.history)),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));
  return {
    supplierId: s.id,
    rfqs: rfqs.map((r) => ({ ...rfqSummary(x, r), quoted: liveQuotes(r).some((y) => y.supplierId === s.id) })),
    quotes,
    orders: orders.map((o) => poSummary(x, o)),
    committed: money(sum(orders.map((o) => poCommitted(x, o)))),
    activity: activity.slice(0, 20),
  };
}

/** The bill workspace's procurement panel: the bill's live match (in the reader's procurement scope), its order and receipts. */
function billProcurement(ctx: HandlerContext): BillProcurement {
  alsoNeeds(ctx, 'supplier.view');
  const x = readQx(ctx);
  const bill = findPayBill(px(x), ctx.params.id);
  const hit = x.st.orders.flatMap((o) => o.matches.filter((m) => m.billId === bill.id && !m.removed).map((m) => ({ o, m })))[0];
  if (!hit || !inScope(x, hit.o)) return { billId: bill.id, match: null, receipts: [] };
  const match: MatchView = matchView(x, hit.o, hit.m);
  return { billId: bill.id, match, po: poSummary(x, hit.o), receipts: x.st.receipts.filter((r) => r.poId === hit.o.id).map((r) => receiptSummary(x, r)) };
}

// ---- registration -------------------------------------------------------------------------------

const read = (permission: Parameters<typeof requires>[1]) => requires('procurement', permission, 'history_read');
const write = (permission: Parameters<typeof requires>[1]) => requires('procurement', permission, 'operational');
const getPo = (ctx: HandlerContext): PoView => {
  const x = readQx(ctx);
  return poView(x, findPo(x, ctx.params.id));
};

export const PROCUREMENT_HANDLERS: readonly Handler[] = [
  { method: 'GET', pattern: path('/procurement/overview'), access: read('procurement.view'), handle: overview },
  { method: 'GET', pattern: path('/purchase-requests/options'), access: read('procurement.manage'), handle: prOptions },
  { method: 'GET', pattern: path('/purchase-requests'), access: read('procurement.view'), handle: prList },
  { method: 'POST', pattern: path('/purchase-requests'), access: write('procurement.manage'), handle: createPr },
  { method: 'GET', pattern: path('/purchase-requests/:id'), access: read('procurement.view'), handle: (ctx) => prView(readQx(ctx), findPr(readQx(ctx), ctx.params.id)) },
  { method: 'POST', pattern: path('/purchase-requests/:id/submit'), access: write('procurement.manage'), handle: prAction('submit') },
  { method: 'POST', pattern: path('/purchase-requests/:id/approve'), access: write('purchase_request.approve'), handle: prAction('approve') },
  { method: 'POST', pattern: path('/purchase-requests/:id/reject'), access: write('purchase_request.approve'), handle: prAction('reject') },
  { method: 'POST', pattern: path('/purchase-requests/:id/cancel'), access: write('procurement.manage'), handle: prAction('cancel') },
  { method: 'GET', pattern: path('/rfqs/options'), access: read('procurement.manage'), handle: rfqOptions },
  { method: 'GET', pattern: path('/rfqs'), access: read('procurement.view'), handle: rfqList },
  { method: 'POST', pattern: path('/rfqs'), access: write('procurement.manage'), handle: createRfq },
  { method: 'GET', pattern: path('/rfqs/:id'), access: read('procurement.view'), handle: (ctx) => rfqView(readQx(ctx), findRfq(readQx(ctx), ctx.params.id)) },
  { method: 'POST', pattern: path('/rfqs/:id/quotes'), access: write('procurement.manage'), handle: recordQuote },
  { method: 'POST', pattern: path('/rfqs/:id/quotes/:sub/withdraw'), access: write('procurement.manage'), handle: withdrawQuote },
  { method: 'POST', pattern: path('/rfqs/:id/select'), access: write('procurement.manage'), handle: selectQuote },
  { method: 'POST', pattern: path('/rfqs/:id/cancel'), access: write('procurement.manage'), handle: cancelRfq },
  { method: 'GET', pattern: path('/purchase-orders'), access: read('procurement.view'), handle: poList },
  { method: 'POST', pattern: path('/purchase-orders'), access: write('procurement.manage'), handle: createPo },
  { method: 'GET', pattern: path('/purchase-orders/:id'), access: read('procurement.view'), handle: getPo },
  { method: 'POST', pattern: path('/purchase-orders/:id/edit'), access: write('procurement.manage'), handle: editPo },
  { method: 'POST', pattern: path('/purchase-orders/:id/submit'), access: write('procurement.manage'), handle: poAction('submit') },
  { method: 'POST', pattern: path('/purchase-orders/:id/approve'), access: write('purchase_order.approve'), handle: poAction('approve') },
  { method: 'POST', pattern: path('/purchase-orders/:id/reject'), access: write('purchase_order.approve'), handle: poAction('reject') },
  { method: 'POST', pattern: path('/purchase-orders/:id/issue'), access: write('procurement.manage'), handle: poAction('issue') },
  { method: 'POST', pattern: path('/purchase-orders/:id/close'), access: write('procurement.manage'), handle: poAction('close') },
  { method: 'POST', pattern: path('/purchase-orders/:id/cancel'), access: write('procurement.manage'), handle: poAction('cancel') },
  { method: 'POST', pattern: path('/purchase-orders/:id/amendments'), access: write('procurement.manage'), handle: createAmendment },
  { method: 'POST', pattern: path('/purchase-orders/:id/amendments/:sub/approve'), access: write('purchase_order.approve'), handle: amendmentAction('approve') },
  { method: 'POST', pattern: path('/purchase-orders/:id/amendments/:sub/reject'), access: write('purchase_order.approve'), handle: amendmentAction('reject') },
  { method: 'POST', pattern: path('/purchase-orders/:id/amendments/:sub/withdraw'), access: write('procurement.manage'), handle: amendmentAction('withdraw') },
  { method: 'POST', pattern: path('/purchase-orders/:id/receipts'), access: write('goods_receipt.record'), handle: createReceipt },
  { method: 'GET', pattern: path('/purchase-orders/:id/match'), access: read('procurement.view'), handle: (ctx): MatchView[] => getPo(ctx).matches },
  { method: 'GET', pattern: path('/purchase-orders/:id/match-options'), access: read('procurement.match'), handle: matchOptions },
  { method: 'POST', pattern: path('/purchase-orders/:id/matches'), access: write('procurement.match'), handle: createMatch },
  { method: 'POST', pattern: path('/purchase-orders/:id/matches/:sub/remove'), access: write('procurement.match'), handle: removeMatch },
  { method: 'POST', pattern: path('/purchase-orders/:id/matches/:sub/exception'), access: write('procurement.match'), handle: raiseException },
  { method: 'POST', pattern: path('/match-exceptions/:id/approve'), access: write('match_exception.approve'), handle: exceptionAction('approve') },
  { method: 'POST', pattern: path('/match-exceptions/:id/reject'), access: write('match_exception.approve'), handle: exceptionAction('reject') },
  { method: 'GET', pattern: path('/goods-receipts'), access: read('procurement.view'), handle: receiptsPage },
  { method: 'GET', pattern: path('/goods-receipts/:id'), access: read('procurement.view'), handle: (ctx): ReceiptView => receiptView(readQx(ctx), findReceipt(readQx(ctx), ctx.params.id)) },
  { method: 'GET', pattern: path('/suppliers/:id/procurement'), access: read('procurement.view'), handle: supplierProcurement },
  { method: 'GET', pattern: path('/supplier-bills/:id/procurement'), access: read('procurement.view'), handle: billProcurement },
];

/** Re-exported for the register's mock_api column and the E.13 provider (the reader's entity reference). */
export { entityRef, blocksApproval };
