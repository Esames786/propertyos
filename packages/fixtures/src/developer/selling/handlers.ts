import {
  ApiError,
  HOLD_FILTERS,
  REASON_MAX,
  REASON_MIN,
  RESERVATION_FILTERS,
  type HoldFilter,
  type HoldList,
  type HoldRow,
  type HoldUnitDetail,
  type HoldUnitOption,
  type Money,
  type ReservationDetail,
  type ReservationFilter,
  type ReservationList,
  type ReservationSummary,
} from '@repo/contracts';
import { activeHolds, currentHoldId, HOLD_DURATION_MS } from '../../crm-holds';
import { can, matches, notFound, requires, type Handler, type HandlerContext } from '../../handler-types';
import { remember, replayOf } from '../../idempotency';
import { leadOpenTo } from '../crm/scope';
import { checkDocumentBudget, checkDocumentFile } from '../documents/handlers';
import { DOC_SECTION, documentsState, nextDocRef, type DocumentsState, type StoredVersion } from '../documents/state';
import { fingerprint } from '../workspace/common';
import { developerState, formatDeveloperRef } from '../state';
import { sellingRead, sellingWrite, type StoredReservation } from './state';
import {
  eventsOfUnit,
  expiringSoon,
  holderIsMe,
  iso,
  leadById,
  nowOf,
  OPEN_LEAD,
  openHold,
  reservationDetail,
  reservationOpen,
  reservationsOf,
  reservationState,
  reservationSummary,
  reservationVisible,
  rowsOfUnit,
  salesIn,
  scopedReservation,
  scopedUnit,
  unitListed,
  unitOpen,
  unitRef,
} from './views';

/**
 * Gate E.4 (candidate) mock API: holds (CRM-015 list, CRM-016 drawer) and reservations (CRM-017 list, CRM-018
 * workspace). Placing a hold and releasing one's own stay E.2's canonical endpoints (`POST /inventory/units/:id/
 * hold`, `/release`, the `hold-leads` picker), which the CRM-016 drawer calls; this module adds the reads, the
 * override (with a reason), the conversion into a reservation, the token proof and the cancellation. Extension
 * and confirmation are refused (owner decisions E-11 and E-12 pending; E.6 verifies evidence).
 *
 * Every changing handler follows plan §4.2: (1) module and permission (the transport, before anything is read
 * or recorded) and practice mode; (2) authority over the scope (the unit's inventory and CRM project, the
 * permission on that project's record): out of scope answers exactly like never issued (404); then the bound
 * replay (E.0 `idempotency.ts`); (3) the record's state (an active, unconverted hold; an open reservation);
 * (4) ids from the body; (5) maker ≠ checker by principal (an override is never the holder's); (6) validation of
 * every field; (7) mutate, then audit. A refusal changes nothing: nothing is written before the last check.
 */

type Body = Record<string, unknown>;
const body = (ctx: HandlerContext): Body => (ctx.req.body && typeof ctx.req.body === 'object' ? (ctx.req.body as Body) : {});
const str = (v: unknown, max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const q = (ctx: HandlerContext, key: string) => {
  const v = ctx.req.query?.[key];
  return v === undefined ? '' : String(v).trim();
};
const path = (s: string) => new RegExp(`^${s.replace(':id', '(?<id>[\\w-]+)')}$`);
const me = (ctx: HandlerContext) => ({ by: ctx.persona!.principalId, byName: ctx.persona!.displayName });
const LIMIT = 200;

function refuse(ctx: HandlerContext, status: number, code: string): never {
  throw new ApiError({ status, code, messageKey: `reservations:problems.${code}`, correlationId: ctx.correlationId, changed: false });
}

/** Every field problem at once (the form shows each at its field); codes never name a hidden record. */
class Problems {
  private errors: Record<string, Array<{ code: string; params?: Record<string, string> }>> = {};
  add(field: string, code: string, params?: Record<string, string>) {
    (this.errors[field] ??= []).push({ code: `reservations:errors.${code}`, ...(params ? { params } : {}) });
  }
  has(field: string) {
    return !!this.errors[field];
  }
  throwIfAny(ctx: HandlerContext) {
    if (Object.keys(this.errors).length) throw new ApiError({ status: 422, code: 'validation_failed', messageKey: 'errors:validation.summary', errors: this.errors, correlationId: ctx.correlationId, changed: false });
  }
}

/** Practice mode has no holds or reservations of its own: every change is refused before anything is read. */
function official(ctx: HandlerContext): void {
  if (ctx.req.training) refuse(ctx, 403, 'training_not_supported');
}

const printable = (s: string) => [...s].every((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127);
function reasonOf(pr: Problems, raw: unknown): string {
  const reason = str(raw, REASON_MAX + 50).replace(/\s+/g, ' ');
  if (!reason) pr.add('reason', 'reasonRequired');
  else if (reason.length < REASON_MIN || reason.length > REASON_MAX || !printable(reason)) pr.add('reason', 'reasonLength', { min: String(REASON_MIN), max: String(REASON_MAX) });
  return reason;
}

/** Karachi wall-clock date (YYYY-MM-DD) of an instant (Pakistan has no daylight saving). */
const karachiDate = (t: number) => new Date(t + 5 * 3_600_000).toISOString().slice(0, 10);

function leadActivity(ctx: HandlerContext, leadId: string, at: string, messageKey: string, params: Record<string, string>) {
  ctx.demo.addActivity(leadId, { id: ctx.demo.nextId('act'), at, actorName: ctx.persona?.displayName ?? 'System', messageKey, params, kind: 'status' });
}

const projectsFor = (ctx: HandlerContext) => ctx.data.projects.filter((p) => ctx.allowsProject(p.id) && unitOpen(ctx, { projectId: p.id })).map((p) => ({ id: p.id, name: p.name }));

// ---------------------------------------------------------------------------------------------
// Holds: list, unit detail, unit picker
// ---------------------------------------------------------------------------------------------

function holdCounts(rows: HoldRow[], now: number): Record<HoldFilter, number> {
  const counts = Object.fromEntries(HOLD_FILTERS.map((f) => [f, 0])) as Record<HoldFilter, number>;
  for (const r of rows) {
    counts.all += 1;
    counts[r.state] += 1;
    if (r.state === 'active' && expiringSoon(r.until, now)) counts.expiring += 1;
  }
  return counts;
}

const byState = (filter: HoldFilter, now: number) => (r: HoldRow) => (filter === 'all' ? true : filter === 'expiring' ? r.state === 'active' && expiringSoon(r.until, now) : r.state === filter);

/** Soonest expiry first for holds in force; the most recently ended first for history; seed holds by unit. */
function holdOrder(a: HoldRow, b: HoldRow): number {
  const rank = (r: HoldRow) => (r.state === 'active' ? 0 : r.state === 'converted' && !r.endedAt ? 1 : r.state === 'seed' ? 3 : 2);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (rank(a) < 2) return (a.until ?? '').localeCompare(b.until ?? '') || a.unit.ref.localeCompare(b.unit.ref);
  if (rank(a) === 2) return (b.endedAt ?? '').localeCompare(a.endedAt ?? '') || a.unit.ref.localeCompare(b.unit.ref);
  return a.unit.ref.localeCompare(b.unit.ref);
}

function listHolds(ctx: HandlerContext): HoldList {
  const now = nowOf(ctx);
  const raw = q(ctx, 'state');
  const state: HoldFilter = (HOLD_FILTERS as readonly string[]).includes(raw) ? (raw as HoldFilter) : 'active';
  const mine = q(ctx, 'mine') === '1';
  const project = q(ctx, 'project');
  const needle = q(ctx, 'q').slice(0, 60);
  const projects = projectsFor(ctx);
  const projectFilter = projects.some((p) => p.id === project) ? project : null;
  const all = ctx.data.units.filter((u) => unitListed(ctx, u)).flatMap((u) => rowsOfUnit(ctx, u, now));
  // Every filter but the state filter shapes the counts, so each pill counts what it would show.
  const scoped = all.filter((r) => (!projectFilter || r.unit.projectId === projectFilter) && (!mine || r.mine) && (!needle || matches(needle, r.unit.ref, r.unit.projectName, r.lead?.ref, r.lead?.name, r.reservation?.ref)));
  const active = all.filter((r) => r.state === 'active');
  return {
    items: scoped.filter(byState(state, now)).sort(holdOrder).slice(0, LIMIT),
    counts: holdCounts(scoped, now),
    kpis: {
      active: active.length,
      expiring: active.filter((r) => expiringSoon(r.until, now)).length,
      mine: active.filter((r) => r.mine).length,
      converted: all.filter((r) => r.state === 'converted' && !r.endedAt).length,
      expired: all.filter((r) => r.state === 'expired').length,
    },
    projects,
    filter: { state, mine, project: projectFilter, q: needle },
    can: { hold: can(ctx, 'unit.hold'), override: can(ctx, 'unit.hold.override'), reserve: can(ctx, 'reservation.manage') },
    now: iso(now),
    durationHours: HOLD_DURATION_MS / 3_600_000,
  };
}

function unitDetail(ctx: HandlerContext, unitId: string | undefined): HoldUnitDetail {
  const now = nowOf(ctx);
  const unit = scopedUnit(ctx, unitId);
  const rows = rowsOfUnit(ctx, unit, now);
  const current = rows.find((r) => r.state === 'seed' || ((r.state === 'active' || r.state === 'converted') && !r.endedAt)) ?? null;
  // Newest first; holds that ended at the same instant, the later one first (the store's own order).
  const past = rows
    .filter((r) => r !== current)
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (b.r.endedAt ?? b.r.until ?? '').localeCompare(a.r.endedAt ?? a.r.until ?? '') || b.i - a.i)
    .map(({ r }) => r);
  const open = openHold(ctx, unit.id, now);
  const available = unit.status === 'available' && !activeHolds(ctx.demo.holds(), now)[unit.id];
  const mineOpen = !!open && holderIsMe(ctx, open);
  const reserver = salesIn(ctx, unit.projectId, 'reservation.manage');
  const overrider = salesIn(ctx, unit.projectId, 'unit.hold.override');
  const lead = open ? leadById(ctx, open.leadId) : undefined;
  const reservable = reserver && mineOpen && !!lead && leadOpenTo(ctx, lead) && OPEN_LEAD.includes(lead.status);
  const overridable = overrider && !!open && !mineOpen;
  return {
    unit: { ...unitRef(ctx, unit), price: unit.price, type: unit.type, available },
    current,
    past,
    events: eventsOfUnit(ctx, unit, now),
    actions: { hold: available && salesIn(ctx, unit.projectId, 'unit.hold'), release: mineOpen, override: overridable, reserve: reservable, extend: false },
    blocked: {
      ...(reservable ? {} : { reserve: !reserver ? 'no_permission' : !open ? (current?.state === 'converted' ? 'converted' : 'not_active') : !mineOpen ? 'not_holder' : !lead || !leadOpenTo(ctx, lead) ? 'lead_hidden' : 'lead_not_open' }),
      ...(overridable ? {} : { override: !overrider ? 'no_permission' : !open ? (current?.state === 'converted' ? 'converted' : 'not_active') : 'own_hold' }),
      extend: 'decision_pending',
    },
    now: iso(now),
    durationHours: HOLD_DURATION_MS / 3_600_000,
  };
}

/** CRM-016's searchable unit picker: only units the reader may hold right now (available, in scope). */
function unitOptions(ctx: HandlerContext): HoldUnitOption[] {
  const now = nowOf(ctx);
  const held = activeHolds(ctx.demo.holds(), now);
  const needle = q(ctx, 'q').slice(0, 40);
  const project = q(ctx, 'project');
  return ctx.data.units
    .filter((u) => u.status === 'available' && !held[u.id] && unitListed(ctx, u) && salesIn(ctx, u.projectId, 'unit.hold') && (!project || u.projectId === project))
    .map((u) => ({ ...unitRef(ctx, u), type: u.type, price: u.price }))
    .filter((o) => !needle || matches(needle, o.ref, o.projectName))
    .slice(0, 50);
}

// ---------------------------------------------------------------------------------------------
// Holds: override release, extension (refused), conversion into a reservation
// ---------------------------------------------------------------------------------------------

/** E-11's override: a colleague's active hold, released by a holder of `unit.hold.override` with a reason. */
function overrideRelease(ctx: HandlerContext): HoldUnitDetail {
  official(ctx);
  const now = nowOf(ctx);
  // (2) authority: the unit is open to the reader AND the override permission covers its project; else never issued.
  const unit = scopedUnit(ctx, ctx.params.id);
  if (!salesIn(ctx, unit.projectId, 'unit.hold.override')) notFound(ctx);
  const pr = new Problems();
  const reason = reasonOf(pr, body(ctx).reason);
  const input = { reason };
  const replay = replayOf(ctx, sellingRead(ctx).idempotency, { op: 'hold.override_release', target: unit.id, input, stillAuthorized: () => unitOpen(ctx, unit) && salesIn(ctx, unit.projectId, 'unit.hold.override') });
  if (replay) return unitDetail(ctx, unit.id);
  // (3) state: an active hold that is not converted (a reservation is cancelled on its own record), else like none.
  const hold = openHold(ctx, unit.id, now);
  if (!hold) notFound(ctx);
  // (5) never one's own hold (release it instead): compared by principal.
  if (holderIsMe(ctx, hold)) refuse(ctx, 403, 'own_hold');
  // (6)
  pr.throwIfAny(ctx);
  // (7)
  const holdId = currentHoldId(ctx, unit.id);
  const at = iso(now);
  ctx.demo.release(unit.id, { ended: 'cancelled', endedAt: at, endedBy: me(ctx).by, reason });
  leadActivity(ctx, hold.leadId, at, 'activity.unitHoldCancelled', { unit: unit.ref });
  remember(ctx, sellingWrite(ctx).idempotency, { op: 'hold.override_release', target: unit.id, input }, holdId);
  ctx.demo.save();
  return unitDetail(ctx, unit.id);
}

/** E-11: extension is not enabled (no approved hold policy). Refused after the scope and state checks; nothing changes. */
function extendHold(ctx: HandlerContext): never {
  official(ctx);
  const unit = scopedUnit(ctx, ctx.params.id);
  if (!salesIn(ctx, unit.projectId, 'unit.hold')) notFound(ctx);
  const hold = openHold(ctx, unit.id, nowOf(ctx));
  if (!hold || !holderIsMe(ctx, hold)) notFound(ctx);
  refuse(ctx, 409, 'extension_not_enabled');
}

/**
 * Converts the reader's own active hold into a reservation, atomically: the reservation is created and the hold is
 * marked converted in the one hold store (it keeps the unit, so neither a second hold nor a second reservation can
 * be placed on it). The reservation keeps the hold's deadline (no extension: E-11, E-12) and reads "Reserved — token
 * not verified". A non-holder, an expired or converted hold and a hidden lead answer like a hold never placed.
 */
function reserve(ctx: HandlerContext): ReservationDetail {
  official(ctx);
  const now = nowOf(ctx);
  const unit = scopedUnit(ctx, ctx.params.id);
  const dev = developerState(ctx);
  if (!dev || !salesIn(ctx, unit.projectId, 'reservation.manage')) notFound(ctx);
  const holdId = str(body(ctx).holdId, 80);
  const input = { holdId };
  const replay = replayOf(ctx, sellingRead(ctx).idempotency, {
    op: 'hold.reserve',
    target: unit.id,
    input,
    stillAuthorized: () => unitOpen(ctx, unit) && salesIn(ctx, unit.projectId, 'reservation.manage'),
  });
  if (replay) return reservationDetail(ctx, scopedReservation(ctx, replay), now);
  // (3) the reader's own active hold, not converted; anything else answers like no hold (the holder is never named).
  const hold = openHold(ctx, unit.id, now);
  if (!hold || !holderIsMe(ctx, hold)) notFound(ctx);
  const lead = leadById(ctx, hold.leadId);
  if (!lead || !leadOpenTo(ctx, lead)) notFound(ctx);
  // (4) the hold the reader saw: one that changed meanwhile (released and placed again) is not converted.
  const pr = new Problems();
  if (!holdId) pr.add('holdId', 'holdRequired');
  pr.throwIfAny(ctx);
  if (holdId !== currentHoldId(ctx, unit.id)) refuse(ctx, 409, 'hold_changed');
  if (!OPEN_LEAD.includes(lead.status)) refuse(ctx, 409, 'lead_not_open');
  // (7)
  const project = ctx.data.projects.find((p) => p.id === unit.projectId)!;
  const st = sellingWrite(ctx);
  const at = iso(now);
  const year = at.slice(0, 4);
  const seqKey = `${project.legalEntityId}:${year}`;
  const seq = (st.seq[seqKey] ?? 0) + 1;
  st.seq[seqKey] = seq;
  const who = me(ctx);
  const r: StoredReservation = {
    id: ctx.demo.nextId('rsv'),
    ref: formatDeveloperRef(dev, project.legalEntityId, 'reservation', { seq, on: karachiDate(now) }),
    legalEntityId: project.legalEntityId,
    unitId: unit.id,
    projectId: unit.projectId,
    leadId: lead.id,
    holdId,
    state: 'reserved',
    until: hold.until,
    createdAt: at,
    createdBy: who.by,
    createdByName: who.byName,
    history: [{ at, action: 'reserved', ...who, values: { unit: unit.ref, until: hold.until } }],
  };
  st.reservations.push(r);
  ctx.demo.convertHold(unit.id, r.id);
  leadActivity(ctx, lead.id, at, 'activity.unitReserved', { unit: unit.ref, ref: r.ref });
  remember(ctx, st.idempotency, { op: 'hold.reserve', target: unit.id, input }, r.id);
  ctx.demo.save();
  return reservationDetail(ctx, r, now);
}

// ---------------------------------------------------------------------------------------------
// Reservations: list, workspace, token proof, cancellation, confirmation (refused)
// ---------------------------------------------------------------------------------------------

function listReservations(ctx: HandlerContext): ReservationList {
  const now = nowOf(ctx);
  const raw = q(ctx, 'state');
  const state: ReservationFilter = (RESERVATION_FILTERS as readonly string[]).includes(raw) ? (raw as ReservationFilter) : 'open';
  const mine = q(ctx, 'mine') === '1';
  const project = q(ctx, 'project');
  const needle = q(ctx, 'q').slice(0, 60);
  const projects = projectsFor(ctx);
  const projectFilter = projects.some((p) => p.id === project) ? project : null;
  const visible = reservationsOf(ctx).filter((r) => ctx.allowsProject(r.projectId) && reservationVisible(ctx, r));
  const all = visible.map((r) => reservationSummary(ctx, r, now));
  const scoped = all.filter((s) => (!projectFilter || s.unit.projectId === projectFilter) && (!mine || s.mine) && (!needle || matches(needle, s.ref, s.unit.ref, s.lead.ref, s.lead.name)));
  const open = (s: ReservationSummary) => s.state === 'reserved' || s.state === 'proof_received';
  const pass = (s: ReservationSummary) => (state === 'all' ? true : state === 'open' ? open(s) : state === 'expiring' ? open(s) && expiringSoon(s.until, now) : s.state === state);
  const counts = Object.fromEntries(RESERVATION_FILTERS.map((f) => [f, 0])) as Record<ReservationFilter, number>;
  for (const s of scoped) for (const f of RESERVATION_FILTERS) if ((f === 'all' ? true : f === 'open' ? open(s) : f === 'expiring' ? open(s) && expiringSoon(s.until, now) : s.state === f)) counts[f] += 1;
  const order = (a: ReservationSummary, b: ReservationSummary) => Number(open(b)) - Number(open(a)) || (open(a) ? a.until.localeCompare(b.until) : b.createdAt.localeCompare(a.createdAt)) || a.ref.localeCompare(b.ref);
  return {
    items: scoped.filter(pass).sort(order).slice(0, LIMIT),
    counts,
    kpis: {
      open: all.filter(open).length,
      awaitingEvidence: all.filter((s) => s.state === 'proof_received').length,
      expiring: all.filter((s) => open(s) && expiringSoon(s.until, now)).length,
      expired: all.filter((s) => s.state === 'expired').length,
      cancelled: all.filter((s) => s.state === 'cancelled').length,
    },
    projects,
    filter: { state, mine, project: projectFilter, q: needle },
    can: { reserve: can(ctx, 'reservation.manage') },
    now: iso(now),
  };
}

/** A reservation the reader may change: visible, and `reservation.manage` on its project's record; else never issued. */
function managed(ctx: HandlerContext): StoredReservation {
  const r = scopedReservation(ctx, ctx.params.id);
  if (!salesIn(ctx, r.projectId, 'reservation.manage')) notFound(ctx);
  return r;
}

const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;
const PAYER_REF = /^[A-Za-z0-9][A-Za-z0-9 /-]{1,38}[A-Za-z0-9]$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const paisa = (amount: string) => BigInt(amount.replace('.', ''));
const money = (v: string): Money => {
  const [whole, frac = ''] = v.split('.');
  return { amount: `${BigInt(whole!).toString()}.${frac.padEnd(2, '0')}`, currency: 'PKR' };
};

/**
 * A token proof: what the buyer declared (amount, date, bank reference) and a demo file, kept as an E.13 document
 * linked to the reservation. It reads "Proof received — awaiting bank evidence"; nothing here is a payment, and
 * nothing confirms the reservation (E-12: only E.6's staff verification of bank evidence may).
 *
 * Not the C.2 submission path: E.0 built no developer adapter onto C.2's proof and verification engine (owner
 * decision E-03 deferred), and C.2's queue is the society's. The proof therefore stops at "awaiting bank evidence".
 */
function tokenProof(ctx: HandlerContext): ReservationDetail {
  official(ctx);
  const now = nowOf(ctx);
  const r0 = managed(ctx);
  const b = body(ctx);
  const pr = new Problems();
  const rawAmount = str(b.amount, 20).replace(/,/g, '');
  const unitPrice = ctx.data.units.find((u) => u.id === r0.unitId)!.price;
  if (!rawAmount) pr.add('amount', 'amountRequired');
  else if (!AMOUNT.test(rawAmount) || paisa(money(rawAmount).amount) <= 0n) pr.add('amount', 'amountInvalid');
  else if (paisa(money(rawAmount).amount) > paisa(unitPrice.amount)) pr.add('amount', 'amountAbovePrice');
  const paidOn = str(b.paidOn, 10);
  const today = karachiDate(now);
  if (!paidOn) pr.add('paidOn', 'paidOnRequired');
  else if (!DATE.test(paidOn) || Number.isNaN(Date.parse(`${paidOn}T00:00:00Z`)) || paidOn < '2000-01-01') pr.add('paidOn', 'paidOnInvalid');
  else if (paidOn > today) pr.add('paidOn', 'paidOnFuture');
  const payerRef = str(b.payerRef, 60);
  if (!payerRef) pr.add('payerRef', 'payerRefRequired');
  else if (!PAYER_REF.test(payerRef)) pr.add('payerRef', 'payerRefInvalid');
  // E.13's own file checks (name, type, size, readable content): kept until the state has been checked (§4.2).
  let file: ReturnType<typeof checkDocumentFile> | undefined;
  let fileProblem: unknown;
  try {
    file = checkDocumentFile(ctx, b as never);
  } catch (e) {
    fileProblem = e;
  }
  // The bound request: the normalised values as sent (an invalid request never matches a remembered one).
  const input = { amount: rawAmount, paidOn, payerRef, fileName: str(b.fileName, 200), mimeType: str(b.mimeType, 100), sizeBytes: Number(b.sizeBytes) || 0, checksum: fingerprint(typeof b.content === 'string' ? b.content : '') };
  const replay = replayOf(ctx, sellingRead(ctx).idempotency, { op: 'reservation.token_proof', target: r0.id, input, stillAuthorized: () => reservationVisible(ctx, r0) && salesIn(ctx, r0.projectId, 'reservation.manage') });
  if (replay) return reservationDetail(ctx, scopedReservation(ctx, r0.id), now);
  // (3) state: an open reservation without a proof, before its deadline.
  const state = reservationState(r0, now);
  if (state === 'expired') refuse(ctx, 409, 'reservation_expired');
  if (state === 'proof_received') refuse(ctx, 409, 'proof_on_file');
  if (state !== 'reserved') refuse(ctx, 409, 'reservation_not_open');
  // (6) every field, then the file, then the organisation's demo storage budget (E.13's).
  pr.throwIfAny(ctx);
  if (fileProblem || !file) throw fileProblem;
  checkDocumentBudget(ctx, ctx.demo.peekSection<DocumentsState>(DOC_SECTION) ?? { version: 0, counter: 0, code: '', docs: [], templates: [], idempotency: {} }, file.sizeBytes);
  const amount = money(rawAmount);
  // (7)
  const at = iso(now);
  const who = me(ctx);
  const docs = documentsState(ctx);
  const docId = ctx.demo.nextId('doc');
  const version: StoredVersion = { n: 1, ...file, checksum: input.checksum, uploadedAt: at, uploadedBy: who.by, uploadedByName: who.byName, note: `Token proof for ${r0.ref}: awaiting bank evidence (demo document)`, expiresOn: null };
  docs.docs.push({ id: docId, ref: nextDocRef(docs), title: `Token proof (demo) ${r0.ref}`, kind: 'other', recordId: r0.id, versions: [version] });
  const st = sellingWrite(ctx);
  const r = st.reservations.find((x) => x.id === r0.id)!;
  const proofId = ctx.demo.nextId('tkp');
  r.proof = { id: proofId, documentId: docId, amount, paidOn, payerRef, receivedAt: at, by: who.by, byName: who.byName };
  r.state = 'proof_received';
  r.history.push({ at, action: 'proof_received', ...who, values: { amount: amount.amount, date: paidOn, payerRef } });
  leadActivity(ctx, r.leadId, at, 'activity.tokenProofReceived', { ref: r.ref });
  remember(ctx, st.idempotency, { op: 'reservation.token_proof', target: r.id, input }, proofId);
  ctx.demo.save();
  return reservationDetail(ctx, r, now);
}

/** Cancellation with a reason; the unit is free again and no money is forfeited or deducted (E-12, E-14). */
function cancelReservation(ctx: HandlerContext): ReservationDetail {
  official(ctx);
  const now = nowOf(ctx);
  const r0 = managed(ctx);
  const pr = new Problems();
  const reason = reasonOf(pr, body(ctx).reason);
  const input = { reason };
  const replay = replayOf(ctx, sellingRead(ctx).idempotency, { op: 'reservation.cancel', target: r0.id, input, stillAuthorized: () => reservationVisible(ctx, r0) && salesIn(ctx, r0.projectId, 'reservation.manage') });
  if (replay) return reservationDetail(ctx, scopedReservation(ctx, r0.id), now);
  const state = reservationState(r0, now);
  if (state === 'expired') refuse(ctx, 409, 'reservation_expired');
  if (!reservationOpen(r0, now)) refuse(ctx, 409, 'reservation_not_open');
  pr.throwIfAny(ctx);
  const at = iso(now);
  const who = me(ctx);
  const st = sellingWrite(ctx);
  const r = st.reservations.find((x) => x.id === r0.id)!;
  r.state = 'cancelled';
  r.cancellation = { at, by: who.by, byName: who.byName, reason };
  r.history.push({ at, action: 'cancelled', ...who, note: reason });
  // The converted hold ends with its reservation: the unit is available again.
  if (ctx.demo.holds()[r.unitId]?.convertedTo === r.id) ctx.demo.release(r.unitId, { ended: 'converted', endedAt: at, endedBy: who.by });
  const unit = ctx.data.units.find((u) => u.id === r.unitId)!;
  leadActivity(ctx, r.leadId, at, 'activity.reservationCancelled', { ref: r.ref, unit: unit.ref });
  remember(ctx, st.idempotency, { op: 'reservation.cancel', target: r.id, input }, r.id);
  ctx.demo.save();
  return reservationDetail(ctx, r, now);
}

/** E-12: a reservation is confirmed only by verified bank evidence (E.6's staff verification, not built). Always refused. */
function confirmReservation(ctx: HandlerContext): never {
  official(ctx);
  managed(ctx);
  refuse(ctx, 409, 'confirmation_not_available');
}

export const SELLING_HANDLERS: readonly Handler[] = [
  { method: 'GET', pattern: path('/holds'), access: requires('crm', 'lead.view', 'operational'), handle: listHolds },
  { method: 'GET', pattern: path('/holds/unit-options'), access: requires('sales', 'unit.hold', 'operational'), handle: unitOptions },
  { method: 'GET', pattern: path('/holds/units/:id'), access: requires('crm', 'lead.view', 'operational'), handle: (ctx) => unitDetail(ctx, ctx.params.id) },
  { method: 'POST', pattern: path('/holds/units/:id/override-release'), access: requires('sales', 'unit.hold.override', 'operational'), handle: overrideRelease },
  { method: 'POST', pattern: path('/holds/units/:id/extend'), access: requires('sales', 'unit.hold', 'operational'), handle: extendHold },
  { method: 'POST', pattern: path('/holds/units/:id/reserve'), access: requires('sales', 'reservation.manage', 'operational'), handle: reserve },
  { method: 'GET', pattern: path('/reservations'), access: requires('crm', 'lead.view', 'operational'), handle: listReservations },
  { method: 'GET', pattern: path('/reservations/:id'), access: requires('crm', 'lead.view', 'operational'), handle: (ctx) => reservationDetail(ctx, scopedReservation(ctx, ctx.params.id), nowOf(ctx)) },
  { method: 'POST', pattern: path('/reservations/:id/token-proof'), access: requires('sales', 'reservation.manage', 'operational'), handle: tokenProof },
  { method: 'POST', pattern: path('/reservations/:id/cancel'), access: requires('sales', 'reservation.manage', 'operational'), handle: cancelReservation },
  { method: 'POST', pattern: path('/reservations/:id/confirm'), access: requires('sales', 'reservation.manage', 'operational'), handle: confirmReservation },
];

