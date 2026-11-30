import type {
  BillState,
  CostCentreRef,
  DeveloperState,
  MatchExceptionView,
  MatchStatus,
  MatchView,
  PayEntityRef,
  Permission,
  PoAmendmentView,
  PoBudgetLink,
  PoLineView,
  PoSummary,
  PoView,
  PrSummary,
  PrView,
  ProcEvent,
  ProcProjectRef,
  ProcScope,
  QuoteSelectionView,
  ReceiptSummary,
  ReceiptView,
  RfqSummary,
  RfqView,
  SupplierQuoteView,
} from '@repo/contracts';
import { can as holds, notFound, type HandlerContext } from '../../handler-types';
import { projectHistory } from '../../projection';
import { budgetVisible, billVisible, ccRef as payCcRef, EXP_VIEW, SUP_VIEW, type Px } from '../payables/views';
import { fiscalYearOf } from '../payables/rules';
import { payablesState, type PayablesState, type StoredBill } from '../payables/state';
import { entityOfProject, entityVisible, projectGoverned, type ScopeNeed } from '../scope';
import { developerState } from '../state';
import { AMENDMENT_FROM, amountText, can, committedOf, COMMITTING, lineValue, lowestOf, milliOf, money, paisaOf, PO_FROM, PR_FROM, qtyText, receiptProgress, RFQ_FROM, sum } from './rules';
import { procurementState, procurementStateForWrite, type ProcurementState, type StoredEvent, type StoredException, type StoredLine, type StoredMatch, type StoredPo, type StoredPoLine, type StoredPr, type StoredQuote, type StoredReceipt, type StoredRfq } from './state';

/**
 * Gate E.9 (candidate) read models, worked out per request from the reader's current access (a revoked or
 * narrowed grant applies at once), with E.0's canonical helpers only:
 * - **Scope: legal entity + project** (`developer/scope.ts`). Every procurement record belongs to one project
 *   and to that project's legal entity. A record is in scope when the reader's grant (module `procurement`,
 *   the permission of the need) covers its project (`projectGoverned`) and the record's entity is its
 *   project's. Lists also follow the header project (a view, `ctx.allowsProject`); an id named in a request
 *   does not (the header is not authority, as E.2's named-id rule). Out of scope answers exactly like never
 *   issued (404, left out of lists, counts and totals).
 * - **E.8's records stay E.8's.** Suppliers and bills are read from `developer.payables` through E.8's own
 *   rules (`supplierVisible`, `billVisible`): a bill's reference and amounts reach only readers who may see
 *   that bill (`supplier.view` over every cost centre it touches). Nothing here writes E.8's section.
 * - **Projection** (`projection.ts`). An order's events about a bill are sanitised for a reader who may not
 *   see that bill (action and time kept; reference, amount and note removed); a match exception's reason and
 *   history go only to readers who may see its bill.
 * - No amount here is paid, posted or settled (E-17, E-18): an order's money is a commitment.
 */

export const PROC_VIEW: ScopeNeed = { module: 'procurement', permission: 'procurement.view' };
export const PROC_MANAGE: ScopeNeed = { module: 'procurement', permission: 'procurement.manage' };
export const PR_APPROVE: ScopeNeed = { module: 'procurement', permission: 'purchase_request.approve' };
export const PO_APPROVE: ScopeNeed = { module: 'procurement', permission: 'purchase_order.approve' };
export const RECEIVE: ScopeNeed = { module: 'procurement', permission: 'goods_receipt.record' };
export const MATCH: ScopeNeed = { module: 'procurement', permission: 'procurement.match' };
export const MTE_APPROVE: ScopeNeed = { module: 'procurement', permission: 'match_exception.approve' };

export interface Qx {
  ctx: HandlerContext;
  st: ProcurementState;
  dev: DeveloperState;
  /** E.8's section, read only (suppliers and bills). */
  pay: PayablesState;
}

/** The reader's procurement context (reads never store anything). Another kind of organisation has none: 404. */
export function readQx(ctx: HandlerContext): Qx {
  const dev = developerState(ctx);
  if (!dev) notFound(ctx);
  return { ctx, st: procurementState(ctx), dev, pay: payablesState(ctx) };
}

/** The live section, for a handler whose every check has passed. */
export function writeQx(q: Qx): Qx {
  return { ...q, st: procurementStateForWrite(q.ctx) };
}

/** E.8's view of the same request (to use E.8's own supplier and bill rules). */
export const px = (q: Qx): Px => ({ ctx: q.ctx, st: q.pay, dev: q.dev });

export const may = (q: Qx, permission: Permission) => holds(q.ctx, permission);
export const me = (q: Qx) => ({ principalId: q.ctx.persona?.principalId ?? '', name: q.ctx.persona?.displayName ?? '' });

export const entityRef = (q: Qx, id: string): PayEntityRef => {
  const e = q.dev.legalEntities.find((x) => x.id === id);
  return e ? { id: e.id, name: e.name, code: e.code } : { id, name: id, code: id };
};
export const ccRef = (q: Qx, id: string): CostCentreRef => payCcRef(px(q), id);
export const projectRef = (q: Qx, id: string): ProcProjectRef => ({ id, name: q.ctx.data.projects.find((p) => p.id === id)?.name ?? id });
/** The project's own cost centre (E.0 seeds one per project). */
export const costCentreOfProject = (q: Qx, projectId: string) => q.dev.costCentres.find((c) => c.projectId === projectId)?.id;

// ---- scope ------------------------------------------------------------------------------------

type Scoped = { projectId: string; legalEntityId: string };

/** In the reader's scope for a need: their grant covers the record's project, and the record is that project's entity's. */
export const inScope = (q: Qx, r: Scoped, need: ScopeNeed = PROC_VIEW) => projectGoverned(q.ctx, [r.projectId], need) && entityOfProject(q.ctx, r.projectId) === r.legalEntityId;
/** Listed: in scope and inside the header project (a view). */
export const listed = (q: Qx, r: Scoped, need: ScopeNeed = PROC_VIEW) => inScope(q, r, need) && q.ctx.allowsProject(r.projectId);

/** Which entity a list is for (`?entity=`: hidden, unknown and another organisation's alike → 404) and its projects. */
export function scopeOf(q: Qx, need: ScopeNeed = PROC_VIEW): ProcScope {
  const visible = q.dev.legalEntities.filter((e) => entityVisible(q.ctx, e.id, need));
  const raw = q.ctx.req.query?.entity;
  const named = raw === undefined || raw === '' ? undefined : String(raw);
  const entity = named !== undefined ? visible.find((e) => e.id === named) : visible[0];
  if (!entity) notFound(q.ctx);
  const projects = q.ctx.data.projects.filter((p) => p.legalEntityId === entity.id && projectGoverned(q.ctx, [p.id], need) && q.ctx.allowsProject(p.id)).map((p) => projectRef(q, p.id));
  return { entity: entityRef(q, entity.id), entities: visible.map((e) => entityRef(q, e.id)), projects };
}

// ---- finders: out of scope answers exactly like never issued ------------------------------------

function finder<T extends Scoped & { id: string }>(list: (q: Qx) => readonly T[]) {
  return (q: Qx, id: string | undefined, need: ScopeNeed = PROC_VIEW): T => {
    const r = id ? list(q).find((x) => x.id === id) : undefined;
    if (!r || !inScope(q, r, need)) notFound(q.ctx);
    return r;
  };
}
export const findPr = finder<StoredPr>((q) => q.st.requests);
export const findRfq = finder<StoredRfq>((q) => q.st.rfqs);
export const findPo = finder<StoredPo>((q) => q.st.orders);
export const findReceipt = finder<StoredReceipt>((q) => q.st.receipts);
export const findException = finder<StoredException>((q) => q.st.exceptions);

// ---- E.8 records, through E.8's rules -----------------------------------------------------------

export const billOf = (q: Qx, id: string): StoredBill | undefined => q.pay.bills.find((b) => b.id === id);
/** The reader may see this bill (E.8's rule: supplier.view over its entity and every cost centre it touches). */
export const billSeen = (q: Qx, id: string) => {
  const b = billOf(q, id);
  return !!b && billVisible(px(q), b, SUP_VIEW);
};
const LIVE_BILL = (s: BillState | undefined) => s !== undefined && s !== 'cancelled' && s !== 'rejected';
export const supplierRef = (q: Qx, id: string) => {
  const s = q.pay.suppliers.find((x) => x.id === id);
  return { id, ref: s?.ref ?? '', name: s?.name ?? '' };
};

// ---- quantities on an order -----------------------------------------------------------------------

const milli = (s: string) => milliOf(s) ?? 0n;

/** Received per order line (every receipt of the order). */
export function receivedOn(q: Qx, po: StoredPo): Map<string, bigint> {
  const m = new Map<string, bigint>();
  for (const r of q.st.receipts.filter((x) => x.poId === po.id)) for (const l of r.lines) m.set(l.poLineId, (m.get(l.poLineId) ?? 0n) + milli(l.quantity));
  return m;
}

/** Live matches (not removed) whose bill is live (not cancelled or rejected). */
export const liveMatches = (q: Qx, po: StoredPo) => po.matches.filter((m) => !m.removed && LIVE_BILL(billOf(q, m.billId)?.state));

/** Billed quantity per order line on live matches, optionally leaving one match out. */
export function billedOn(q: Qx, po: StoredPo, except?: number): Map<string, bigint> {
  const m = new Map<string, bigint>();
  for (const x of liveMatches(q, po).filter((y) => y.n !== except)) for (const l of x.lines) m.set(l.poLineId, (m.get(l.poLineId) ?? 0n) + milli(l.quantity));
  return m;
}

/** Amounts of approved bills matched to each order line (E.8's "approved, not posted"; never a payment). */
export function approvedBilledOn(q: Qx, po: StoredPo): Map<string, bigint> {
  const m = new Map<string, bigint>();
  for (const x of po.matches.filter((y) => !y.removed && billOf(q, y.billId)?.state === 'approved')) for (const l of x.lines) m.set(l.poLineId, (m.get(l.poLineId) ?? 0n) + paisaOf(l.amount));
  return m;
}

export const poTotal = (lines: readonly StoredPoLine[]) => sum(lines.map((l) => lineValue(milli(l.quantity), paisaOf(l.unitPrice))));

/** "Committed — not an expense": the order's open commitment (zero unless approved or issued). */
export function poCommitted(q: Qx, po: StoredPo): bigint {
  const billed = approvedBilledOn(q, po);
  return sum(committedOf(po.state, po.lines.map((l) => ({ category: l.category, quantity: l.quantity, unitPrice: l.unitPrice, approvedBilled: billed.get(l.id) ?? 0n }))).map((x) => x.committed));
}

export function poReceipt(q: Qx, po: StoredPo): 'none' | 'partial' | 'complete' {
  const rec = receivedOn(q, po);
  return receiptProgress(po.lines.map((l) => ({ ordered: milli(l.quantity), received: rec.get(l.id) ?? 0n })));
}

export const pendingAmendment = (po: StoredPo) => po.amendments.find((a) => a.state === 'submitted');
/** Something remains to receive on an issued order. */
export const toReceive = (q: Qx, po: StoredPo) => po.state === 'issued' && poReceipt(q, po) !== 'complete';

// ---- events ------------------------------------------------------------------------------------

export const event = (e: StoredEvent): ProcEvent => ({ at: e.at, ...(e.by ? { by: e.by } : {}), ...(e.byName ? { byName: e.byName } : {}), action: e.action, ...(e.values ? { values: e.values } : {}), ...(e.note ? { note: e.note } : {}) });

/** Order events whose wording names a bill's reference or amount: a reader who may not see the bill gets the `_limited` wording. */
export const BILL_ACTIONS: ReadonlySet<string> = new Set(['bill_matched', 'match_removed', 'exception_raised', 'exception_approved', 'exception_rejected']);

/**
 * An order's history for the reader: its own events whole; an event about a bill the reader may not see is
 * kept as action and time only (`…_limited`, no reference, amount or note). E.0's canonical projection.
 */
export function projectOrderHistory(q: Qx, events: readonly StoredEvent[]): ProcEvent[] {
  const hidden = (e: StoredEvent) => !!e.billId && !billSeen(q, e.billId);
  const whole = !events.some(hidden);
  return projectHistory<StoredEvent>(events, { whole, about: (e) => (hidden(e) ? undefined : 'self'), sees: () => true, limitedActions: BILL_ACTIONS, internal: ['billId'] }).map((e) => event(e as StoredEvent));
}

// ---- purchase requests ---------------------------------------------------------------------------

const prTotal = (pr: StoredPr) => sum(pr.lines.map((l) => lineValue(milli(l.quantity), paisaOf(l.estimatedUnitPrice))));
const lineView = (l: StoredLine) => ({ id: l.id, description: l.description, category: l.category, uom: l.uom, quantity: qtyText(milli(l.quantity)) });

export function prSummary(q: Qx, pr: StoredPr): PrSummary {
  return {
    id: pr.id,
    ref: pr.ref,
    title: pr.title,
    legalEntityId: pr.legalEntityId,
    project: projectRef(q, pr.projectId),
    costCentre: ccRef(q, pr.costCentreId),
    neededBy: pr.neededBy,
    estimatedTotal: money(prTotal(pr)),
    state: pr.state,
    requestedByName: pr.createdByName,
    createdAt: pr.createdAt,
    ...(pr.rfqId ? { rfqId: pr.rfqId } : {}),
    demo: pr.demo,
  };
}

export const ownPr = (q: Qx, pr: StoredPr) => pr.createdBy === me(q).principalId || pr.submittedBy === me(q).principalId;

export function prView(q: Qx, pr: StoredPr): PrView {
  const maker = may(q, 'procurement.manage') && inScope(q, pr, PROC_MANAGE);
  const approver = may(q, 'purchase_request.approve') && inScope(q, pr, PR_APPROVE);
  const own = ownPr(q, pr);
  const rfq = pr.rfqId ? q.st.rfqs.find((r) => r.id === pr.rfqId) : undefined;
  return {
    ...prSummary(q, pr),
    legalEntity: entityRef(q, pr.legalEntityId),
    justification: pr.justification,
    lines: pr.lines.map((l) => ({ ...lineView(l), estimatedUnitPrice: money(paisaOf(l.estimatedUnitPrice)), estimatedTotal: money(lineValue(milli(l.quantity), paisaOf(l.estimatedUnitPrice))) })),
    ...(pr.submittedByName ? { submittedByName: pr.submittedByName, submittedAt: pr.submittedAt! } : {}),
    ...(pr.decidedByName ? { decidedByName: pr.decidedByName, decidedAt: pr.decidedAt! } : {}),
    ...(pr.decisionNote ? { decisionNote: pr.decisionNote } : {}),
    ...(rfq ? { rfq: { id: rfq.id, ref: rfq.ref, state: rfq.state } } : {}),
    history: pr.history.map(event),
    actions: {
      submit: maker && pr.createdBy === me(q).principalId && can(PR_FROM, 'submit', pr.state),
      approve: approver && !own && can(PR_FROM, 'approve', pr.state),
      reject: approver && !own && can(PR_FROM, 'reject', pr.state),
      cancel: maker && pr.createdBy === me(q).principalId && can(PR_FROM, 'cancel', pr.state),
      raiseRfq: maker && may(q, 'supplier.view') && can(PR_FROM, 'raiseRfq', pr.state) && !pr.rfqId,
    },
    ...(pr.state === 'submitted' ? (approver && own ? { blocked: 'own_request' as const } : !approver ? { blocked: 'no_permission' as const } : {}) : {}),
  };
}

// ---- RFQs and quotes ---------------------------------------------------------------------------

export const quoteTotal = (rfq: StoredRfq, quote: StoredQuote) =>
  sum(quote.lines.map((l) => {
    const line = rfq.lines.find((x) => x.id === l.rfqLineId);
    return line ? lineValue(milli(line.quantity), paisaOf(l.unitPrice)) : 0n;
  }));

export const quoteExpired = (q: Qx, quote: StoredQuote) => quote.validUntil < q.ctx.at;
export const liveQuotes = (rfq: StoredRfq) => rfq.quotes.filter((x) => x.state === 'recorded');

export function rfqSummary(q: Qx, rfq: StoredRfq): RfqSummary {
  const pr = q.st.requests.find((x) => x.id === rfq.prId);
  return {
    id: rfq.id,
    ref: rfq.ref,
    title: rfq.title,
    legalEntityId: rfq.legalEntityId,
    project: projectRef(q, rfq.projectId),
    prId: rfq.prId,
    prRef: pr?.ref ?? '',
    responseDue: rfq.responseDue,
    state: rfq.state,
    supplierCount: rfq.supplierIds.length,
    quoteCount: liveQuotes(rfq).length,
    createdByName: rfq.createdByName,
    createdAt: rfq.createdAt,
    ...(rfq.poId ? { poId: rfq.poId } : {}),
    demo: rfq.demo,
  };
}

export function quoteView(q: Qx, rfq: StoredRfq, quote: StoredQuote, lowest: readonly string[]): SupplierQuoteView {
  return {
    id: quote.id,
    ref: quote.ref,
    supplier: supplierRef(q, quote.supplierId),
    supplierQuoteNo: quote.supplierQuoteNo,
    quotedOn: quote.quotedOn,
    validUntil: quote.validUntil,
    expired: quoteExpired(q, quote),
    deliveryDays: quote.deliveryDays,
    lines: quote.lines.map((l) => {
      const line = rfq.lines.find((x) => x.id === l.rfqLineId);
      return { rfqLineId: l.rfqLineId, unitPrice: money(paisaOf(l.unitPrice)), lineTotal: money(line ? lineValue(milli(line.quantity), paisaOf(l.unitPrice)) : 0n) };
    }),
    total: money(quoteTotal(rfq, quote)),
    lowest: lowest.includes(quote.id),
    ...(quote.evidence ? { evidence: quote.evidence } : {}),
    ...(quote.note ? { note: quote.note } : {}),
    state: quote.state,
    recordedByName: quote.recordedByName,
    recordedAt: quote.recordedAt,
  };
}

export const lowestQuoteIds = (q: Qx, rfq: StoredRfq) => lowestOf(rfq.quotes.map((x) => ({ id: x.id, total: quoteTotal(rfq, x), live: x.state === 'recorded' && !quoteExpired(q, x) })));

export function selectionView(q: Qx, rfq: StoredRfq): QuoteSelectionView | undefined {
  const s = rfq.selection;
  const quote = s ? rfq.quotes.find((x) => x.id === s.quoteId) : undefined;
  if (!s || !quote) return undefined;
  return { quoteId: quote.id, quoteRef: quote.ref, supplierName: supplierRef(q, quote.supplierId).name, total: money(quoteTotal(rfq, quote)), reason: s.reason, selectedIsLowest: s.lowestQuoteIds.includes(quote.id), byName: s.byName, at: s.at };
}

export function rfqView(q: Qx, rfq: StoredRfq): RfqView {
  const maker = may(q, 'procurement.manage') && inScope(q, rfq, PROC_MANAGE);
  const lowest = lowestQuoteIds(q, rfq);
  const live = liveQuotes(rfq);
  const po = rfq.poId ? q.st.orders.find((x) => x.id === rfq.poId) : undefined;
  const selection = selectionView(q, rfq);
  return {
    ...rfqSummary(q, rfq),
    legalEntity: entityRef(q, rfq.legalEntityId),
    lines: rfq.lines.map(lineView),
    invited: rfq.supplierIds.map((id) => ({ ...supplierRef(q, id), quoted: live.some((x) => x.supplierId === id) })),
    quotes: [...rfq.quotes].sort((a, b) => (a.state === b.state ? a.ref.localeCompare(b.ref) : a.state === 'recorded' ? -1 : 1)).map((x) => quoteView(q, rfq, x, lowest)),
    ...(selection ? { selection } : {}),
    ...(po ? { po: { id: po.id, ref: po.ref, state: po.state } } : {}),
    history: rfq.history.map(event),
    today: q.ctx.at,
    actions: {
      recordQuote: maker && can(RFQ_FROM, 'quote', rfq.state) && rfq.supplierIds.some((id) => !live.some((x) => x.supplierId === id)),
      withdrawQuote: maker && can(RFQ_FROM, 'withdrawQuote', rfq.state) && live.length > 0,
      select: maker && can(RFQ_FROM, 'select', rfq.state) && live.some((x) => !quoteExpired(q, x)),
      createPo: maker && can(RFQ_FROM, 'createPo', rfq.state) && !rfq.poId,
      cancel: maker && can(RFQ_FROM, 'cancel', rfq.state) && !rfq.poId,
    },
  };
}

// ---- purchase orders ---------------------------------------------------------------------------

export function poSummary(q: Qx, po: StoredPo): PoSummary {
  return {
    id: po.id,
    ref: po.ref,
    legalEntityId: po.legalEntityId,
    project: projectRef(q, po.projectId),
    costCentre: ccRef(q, po.costCentreId),
    supplier: supplierRef(q, po.supplierId),
    orderDate: po.orderDate,
    deliverBy: po.deliverBy,
    total: money(poTotal(po.lines)),
    state: po.state,
    version: po.version,
    committed: money(poCommitted(q, po)),
    receipt: poReceipt(q, po),
    pendingAmendment: !!pendingAmendment(po),
    createdByName: po.createdByName,
    demo: po.demo,
  };
}

export const ownPo = (q: Qx, po: StoredPo) => po.createdBy === me(q).principalId || po.submittedBy === me(q).principalId;

export function receiptSummary(q: Qx, r: StoredReceipt): ReceiptSummary {
  const po = q.st.orders.find((x) => x.id === r.poId);
  return {
    id: r.id,
    ref: r.ref,
    poId: r.poId,
    poRef: po?.ref ?? '',
    project: projectRef(q, r.projectId),
    supplierName: po ? supplierRef(q, po.supplierId).name : '',
    receivedOn: r.receivedOn,
    lines: r.lines.map((l) => {
      const line = po?.lines.find((x) => x.id === l.poLineId);
      return { poLineId: l.poLineId, description: line?.description ?? '', uom: line?.uom ?? 'piece', quantity: qtyText(milli(l.quantity)), service: line ? SERVICE_CATEGORIES.has(line.category) || line.uom === 'lot' || line.uom === 'day' : false };
    }),
    receivedByName: r.receivedByName,
    receivedAt: r.receivedAt,
  };
}

/** Lines that are a service confirmed rather than goods delivered. */
const SERVICE_CATEGORIES: ReadonlySet<string> = new Set(['contractors', 'professional_fees']);

export function receiptView(q: Qx, r: StoredReceipt): ReceiptView {
  return { ...receiptSummary(q, r), legalEntity: entityRef(q, r.legalEntityId), ...(r.note ? { note: r.note } : {}), ...(r.evidence ? { evidence: r.evidence } : {}), history: r.history.map(event) };
}

/** A match's status from its result, its exception and whether it was removed. */
export function matchStatus(q: Qx, m: StoredMatch): MatchStatus {
  if (m.removed) return 'removed';
  if (m.result === 'matched') return 'matched';
  const x = m.exceptionId ? q.st.exceptions.find((e) => e.id === m.exceptionId) : undefined;
  if (x?.state === 'approved') return 'exception_approved';
  if (x?.state === 'pending') return 'exception_pending';
  return 'exception_required';
}

/** The match blocks the bill's approval in E.8: a difference without an approved exception (E-31, fail closed). */
export const blocksApproval = (q: Qx, m: StoredMatch) => !m.removed && m.result === 'mismatch' && matchStatus(q, m) !== 'exception_approved';

export function exceptionView(q: Qx, x: StoredException, seesBill: boolean): MatchExceptionView {
  const approver = may(q, 'match_exception.approve') && may(q, 'supplier.view') && inScope(q, x, MTE_APPROVE);
  const own = x.raisedBy === me(q).principalId;
  return {
    id: x.id,
    ref: x.ref,
    state: x.state,
    // The reason and the history can name the bill's amounts: only readers who may see the bill get them.
    ...(seesBill ? { reason: x.reason } : {}),
    raisedByName: x.raisedByName,
    raisedAt: x.raisedAt,
    ...(x.decidedByName ? { decidedByName: x.decidedByName, decidedAt: x.decidedAt! } : {}),
    ...(seesBill && x.decisionNote ? { decisionNote: x.decisionNote } : {}),
    history: seesBill ? x.history.map(event) : [],
    actions: { approve: approver && seesBill && !own && x.state === 'pending', reject: approver && seesBill && !own && x.state === 'pending' },
    ...(x.state === 'pending' ? (approver && own ? { blocked: 'own_exception' as const } : !approver ? { blocked: 'no_permission' as const } : {}) : {}),
  };
}

export function matchView(q: Qx, po: StoredPo, m: StoredMatch): MatchView {
  const bill = billOf(q, m.billId);
  const seen = billSeen(q, m.billId);
  const matcher = may(q, 'procurement.match') && may(q, 'supplier.view') && inScope(q, po, MATCH);
  const x = m.exceptionId ? q.st.exceptions.find((e) => e.id === m.exceptionId) : undefined;
  const status = matchStatus(q, m);
  const billApproved = bill?.state === 'approved';
  return {
    n: m.n,
    poId: po.id,
    poRef: po.ref,
    bill: seen && bill ? { id: bill.id, ref: bill.ref, supplierInvoiceNo: bill.supplierInvoiceNo, state: bill.state, total: money(sum(bill.lines.map((l) => paisaOf(l.amount)))) } : null,
    status,
    blocksApproval: blocksApproval(q, m),
    // Amounts and quantities billed are the bill's: only readers who may see it.
    lines: seen
      ? m.lines.map((l) => {
          const line = po.lines.find((y) => y.id === l.poLineId);
          return {
            poLineId: l.poLineId,
            description: line?.description ?? '',
            uom: line?.uom ?? 'piece',
            orderedQty: qtyText(milli(line?.quantity ?? '0')),
            unitPrice: money(paisaOf(l.unitPrice)),
            availableQty: qtyText(milli(l.available)),
            billedQty: qtyText(milli(l.quantity)),
            billedAmount: money(paisaOf(l.amount)),
            expectedAmount: money(paisaOf(l.expected)),
            variance: money(paisaOf(l.amount) - paisaOf(l.expected)),
            issues: l.issues,
          };
        })
      : [],
    matchedByName: m.matchedByName,
    matchedAt: m.matchedAt,
    ...(x ? { exception: exceptionView(q, x, seen) } : {}),
    ...(m.removed ? { removedByName: m.removed.byName, removedAt: m.removed.at, ...(seen ? { removeReason: m.removed.reason } : {}) } : {}),
    actions: {
      raiseException: matcher && seen && status === 'exception_required' && !billApproved,
      remove: matcher && seen && !m.removed && !billApproved && status !== 'exception_pending',
    },
  };
}

/** The open commitments of a cost centre and fiscal year over the orders the reader may see. */
export function committedInCostCentre(q: Qx, costCentreId: string, fiscalYear: string): bigint {
  return sum(q.st.orders.filter((o) => o.costCentreId === costCentreId && fiscalYearOf(o.orderDate) === fiscalYear && inScope(q, o)).map((o) => poCommitted(q, o)));
}

export function budgetLink(q: Qx, po: StoredPo): PoBudgetLink {
  const fiscalYear = fiscalYearOf(po.orderDate)!;
  const b = q.pay.budgets.find((x) => x.costCentreId === po.costCentreId && x.year === fiscalYear && budgetVisible(px(q), x, EXP_VIEW));
  return { costCentre: ccRef(q, po.costCentreId), fiscalYear, committedInCostCentre: money(committedInCostCentre(q, po.costCentreId, fiscalYear)), ...(b ? { budget: { id: b.id, ref: b.ref } } : {}) };
}

function amendmentView(a: StoredPo['amendments'][number]): PoAmendmentView {
  const before = a.before;
  return {
    n: a.n,
    state: a.state,
    reason: a.reason,
    deliverBy: a.deliverBy,
    lines: a.lines.map((l) => {
      const was = before.find((x) => x.id === l.id);
      return { lineId: l.id, description: l.description, uom: l.uom, quantity: qtyText(milli(l.quantity)), unitPrice: money(paisaOf(l.unitPrice)), lineTotal: money(lineValue(milli(l.quantity), paisaOf(l.unitPrice))), changed: !was || was.quantity !== l.quantity || was.unitPrice !== l.unitPrice };
    }),
    total: money(poTotal(a.lines)),
    preparedByName: a.preparedByName,
    preparedAt: a.preparedAt,
    ...(a.decidedByName ? { decidedByName: a.decidedByName, decidedAt: a.decidedAt! } : {}),
    ...(a.decisionNote ? { decisionNote: a.decisionNote } : {}),
  };
}

export function poView(q: Qx, po: StoredPo): PoView {
  const who = me(q).principalId;
  const maker = may(q, 'procurement.manage') && inScope(q, po, PROC_MANAGE);
  const approver = may(q, 'purchase_order.approve') && inScope(q, po, PO_APPROVE);
  const receiver = may(q, 'goods_receipt.record') && inScope(q, po, RECEIVE);
  const matcher = may(q, 'procurement.match') && may(q, 'supplier.view') && inScope(q, po, MATCH);
  const own = ownPo(q, po);
  const pending = pendingAmendment(po);
  const ownAmendment = !!pending && pending.preparedBy === who;
  const rec = receivedOn(q, po);
  const billed = billedOn(q, po);
  const rfq = q.st.rfqs.find((x) => x.id === po.rfqId);
  const pr = q.st.requests.find((x) => x.id === po.prId);
  const selection = rfq ? selectionView(q, rfq) : undefined;
  const hasReceipts = q.st.receipts.some((r) => r.poId === po.id);
  const hasLiveMatch = liveMatches(q, po).length > 0;
  return {
    ...poSummary(q, po),
    legalEntity: entityRef(q, po.legalEntityId),
    rfq: { id: po.rfqId, ref: rfq?.ref ?? '' },
    pr: { id: po.prId, ref: pr?.ref ?? '' },
    ...(selection ? { selection } : {}),
    ...(po.terms ? { terms: po.terms } : {}),
    lines: po.lines.map((l): PoLineView => {
      const received = rec.get(l.id) ?? 0n;
      const ordered = milli(l.quantity);
      return { ...lineView(l), unitPrice: money(paisaOf(l.unitPrice)), lineTotal: money(lineValue(ordered, paisaOf(l.unitPrice))), received: qtyText(received), remaining: qtyText(ordered - received > 0n ? ordered - received : 0n), billed: qtyText(billed.get(l.id) ?? 0n) };
    }),
    ...(po.submittedByName ? { submittedByName: po.submittedByName, submittedAt: po.submittedAt! } : {}),
    ...(po.decidedByName && po.state !== 'rejected' && po.decidedAt ? { approvedByName: po.decidedByName, approvedAt: po.decidedAt } : {}),
    ...(po.state === 'rejected' && po.decidedByName ? { rejectedByName: po.decidedByName } : {}),
    ...(po.decisionNote ? { decisionNote: po.decisionNote } : {}),
    ...(po.issuedByName ? { issuedByName: po.issuedByName, issuedAt: po.issuedAt! } : {}),
    ...(po.closedByName ? { closedByName: po.closedByName, closedAt: po.closedAt!, ...(po.closeReason ? { closeReason: po.closeReason } : {}) } : {}),
    ...(po.cancelledByName ? { cancelledByName: po.cancelledByName, ...(po.cancelReason ? { cancelReason: po.cancelReason } : {}) } : {}),
    amendments: [...po.amendments].reverse().map(amendmentView),
    receipts: q.st.receipts.filter((r) => r.poId === po.id).map((r) => receiptSummary(q, r)),
    matches: po.matches.map((m) => matchView(q, po, m)),
    budget: budgetLink(q, po),
    history: projectOrderHistory(q, po.history),
    actions: {
      edit: maker && can(PO_FROM, 'edit', po.state),
      submit: maker && can(PO_FROM, 'submit', po.state),
      approve: approver && !own && can(PO_FROM, 'approve', po.state),
      reject: approver && !own && can(PO_FROM, 'reject', po.state),
      issue: maker && can(PO_FROM, 'issue', po.state) && !pending,
      amend: maker && can(PO_FROM, 'amend', po.state) && !pending,
      approveAmendment: approver && !!pending && !ownAmendment && can(AMENDMENT_FROM, 'approve', pending.state),
      rejectAmendment: approver && !!pending && !ownAmendment && can(AMENDMENT_FROM, 'reject', pending.state),
      withdrawAmendment: maker && !!pending && ownAmendment,
      receive: receiver && can(PO_FROM, 'receive', po.state) && toReceive(q, po),
      match: matcher && can(PO_FROM, 'match', po.state) && hasReceipts,
      close: maker && can(PO_FROM, 'close', po.state) && !pending,
      cancel: maker && can(PO_FROM, 'cancel', po.state) && !(po.state === 'issued' && (hasReceipts || hasLiveMatch)) && !pending,
    },
    ...(po.state === 'submitted'
      ? approver && own
        ? { blocked: 'own_order' as const }
        : !approver
          ? { blocked: 'no_permission' as const }
          : {}
      : pending
        ? approver && ownAmendment
          ? { blocked: 'own_amendment' as const }
          : !approver
            ? { blocked: 'no_permission' as const }
            : {}
        : {}),
  };
}

export const isCommitting = (po: StoredPo) => COMMITTING.includes(po.state);
export const amountOf = amountText;
