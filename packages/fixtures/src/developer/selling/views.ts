import {
  HOLD_EXPIRING_HOURS,
  type HoldEvent,
  type HoldLeadRef,
  type HoldRow,
  type HoldUnitRef,
  type Lead,
  type ReservationDetail,
  type ReservationEvent,
  type ReservationState,
  type ReservationSummary,
  type TokenProofView,
  type Unit,
} from '@repo/contracts';
import { currentHoldId, holdActive, holdOpen, holdPlacedAt, holdStateAt, holdViewFor, releasableBy, requestNow, type EndedHold, type StoredHold } from '../../crm-holds';
import { can, decideRecord, notFound, projectRecord, type HandlerContext } from '../../handler-types';
import { ALL_PERSONAS } from '../../people';
import { leadOpenTo } from '../crm/scope';
import { partyOf } from '../crm/views';
import { DOC_SECTION, type DocumentsState } from '../documents/state';
import { inventoryVisible } from '../inventory/scope';
import { projectGoverned, type ScopeNeed } from '../scope';
import { openStates, sellingRead, type StoredReservation } from './state';

/**
 * Gate E.4 (candidate) read models and scope. Every rule is a canonical one:
 * - **Units** through E.2's `inventory/scope.ts` (`inventoryVisible`: inventory licensed on the site, `unit.view`,
 *   the person's scope) AND the CRM scope of the unit's project (E.0's `projectGoverned` with `lead.view`): the
 *   hold screens are CRM screens about inventory. A unit named by id ignores the header project; lists add it.
 * - **Leads** through `developer/crm/scope.ts` `leadOpenTo` (F-GPT-W1-01): a lead's id, reference and name reach
 *   a reader only when they may see THAT lead (assigned to them, or `lead.assign` in its project).
 * - **Holds** through `crm-holds.ts`: one clock reading per request (`requestNow`), the canonical projection
 *   `holdViewFor` for a hold in force (holder name, releasable), unchanged (D-INT-05).
 * - **Staff names** (D-INT-05, open): on these new surfaces another person's name appears only where `holdViewFor`
 *   already names the holder of that unit for this reader, i.e. while the unit's hold is in force. Every other
 *   actor is "a colleague"; the reader's own actions are theirs (`mine`). Nothing is grouped, filtered or sorted by
 *   another person's holds.
 * - **Reservations**: visible when the unit is open to the reader AND the reader may see its lead.
 * Every embedded history is projected here before it is serialised (§4.4): action and time always; the lead,
 * the reason, the reservation and names only for a reader who may see them.
 */

const CRM_LEADS: ScopeNeed = { module: 'crm', permission: 'lead.view' };

/** Open leads a unit may be held for or a hold converted for (E.2's hold-picker rule). */
export const OPEN_LEAD: readonly string[] = ['new', 'assigned', 'contacted', 'qualified'];

export const nowOf = (ctx: HandlerContext): number => requestNow(ctx.req);
export const iso = (t: number): string => new Date(t).toISOString();
const me = (ctx: HandlerContext) => ctx.persona?.principalId ?? '';

/** Per-request memo of the project checks (a list asks the same question for every unit of a project). */
const UNIT_SCOPE = new WeakMap<HandlerContext, Map<string, boolean>>();
function projectOpen(ctx: HandlerContext, projectId: string): boolean {
  let memo = UNIT_SCOPE.get(ctx);
  if (!memo) UNIT_SCOPE.set(ctx, (memo = new Map()));
  if (!memo.has(projectId)) memo.set(projectId, inventoryVisible(ctx, projectId) && projectGoverned(ctx, projectId, CRM_LEADS));
  return memo.get(projectId)!;
}

/** A unit the reader may see on the hold and reservation screens, named by id (header project ignored). */
export const unitOpen = (ctx: HandlerContext, unit: Pick<Unit, 'projectId'>): boolean => projectOpen(ctx, unit.projectId);
/** Lists also follow the header's project. */
export const unitListed = (ctx: HandlerContext, unit: Pick<Unit, 'projectId'>): boolean => ctx.allowsProject(unit.projectId) && unitOpen(ctx, unit);

/** A unit named in a path: unknown and hidden answer alike (404, §4.3). */
export function scopedUnit(ctx: HandlerContext, unitId: string | undefined): Unit {
  const unit = unitId ? ctx.data.units.find((u) => u.id === unitId) : undefined;
  if (!unit || !unitOpen(ctx, unit)) notFound(ctx);
  return unit;
}

/** The reader may use a sales permission on this project's records (the access rule on the project's record). */
export const salesIn = (ctx: HandlerContext, projectId: string, permission: 'unit.hold' | 'unit.hold.override' | 'reservation.manage'): boolean =>
  can(ctx, permission) && decideRecord(ctx, 'sales', projectRecord(ctx, projectId), permission).allowed;

export function unitRef(ctx: HandlerContext, unit: Unit): HoldUnitRef {
  return { id: unit.id, ref: unit.ref, projectId: unit.projectId, projectName: ctx.data.projects.find((p) => p.id === unit.projectId)?.name ?? '' };
}

export const leadById = (ctx: HandlerContext, id: string): Lead | undefined => ctx.demo.leads(ctx.data.leads).find((l) => l.id === id);

/** A lead as this reader may see it, or nothing (F-GPT-W1-01). */
export function leadFor(ctx: HandlerContext, leadId: string): HoldLeadRef | undefined {
  const lead = leadById(ctx, leadId);
  if (!lead || !leadOpenTo(ctx, lead)) return undefined;
  return { id: lead.id, ref: lead.ref, name: partyOf(ctx, lead.partyId)?.displayName ?? lead.ref };
}

const staffName = (ctx: HandlerContext, principalId: string | undefined): string | undefined =>
  principalId ? ALL_PERSONAS.find((p) => p.principalId === principalId && p.tenantId === ctx.tenantId)?.displayName : undefined;

/**
 * D-INT-05: may this reader be told staff names around this unit's holds? Exactly when the canonical projection
 * names the holder of the hold in force on it (today: every reader of the unit; whatever the owner decides, these
 * surfaces follow `holdViewFor`, which is not changed here).
 */
export function namesShown(ctx: HandlerContext, unitId: string, now: number, holdId?: string): boolean {
  const hold = ctx.demo.holds()[unitId];
  if (!holdActive(hold, now)) return false;
  if (holdId && currentHoldId(ctx, unitId) !== holdId) return false;
  const view = holdViewFor(ctx, hold, now);
  return view.source === 'live' && !!view.holderName;
}

/** An actor as the reader may know them: their own name, a named colleague (D-INT-05 rule), or nothing. */
export function actor(ctx: HandlerContext, principalId: string | undefined, shown: boolean): { name?: string; mine: boolean } {
  const mine = !!principalId && principalId === me(ctx);
  const name = mine ? ctx.persona?.displayName : shown ? staffName(ctx, principalId) : undefined;
  return { mine, ...(name ? { name } : {}) };
}

// ---------------------------------------------------------------------------------------------
// Reservations
// ---------------------------------------------------------------------------------------------

export const reservationsOf = (ctx: HandlerContext): readonly StoredReservation[] => sellingRead(ctx).reservations;

/** Open to this reader: the unit is open to them AND they may see its lead. */
export function reservationVisible(ctx: HandlerContext, r: StoredReservation): boolean {
  const unit = ctx.data.units.find((u) => u.id === r.unitId);
  const lead = leadById(ctx, r.leadId);
  return !!unit && !!lead && unitOpen(ctx, unit) && leadOpenTo(ctx, lead);
}

/** A reservation named in a path: unknown and hidden answer alike (404). */
export function scopedReservation(ctx: HandlerContext, id: string | undefined): StoredReservation {
  const r = id ? reservationsOf(ctx).find((x) => x.id === id) : undefined;
  if (!r || !reservationVisible(ctx, r)) notFound(ctx);
  return r;
}

export function reservationLink(ctx: HandlerContext, id: string): { id: string; ref: string } | undefined {
  const r = reservationsOf(ctx).find((x) => x.id === id);
  return r && reservationVisible(ctx, r) ? { id: r.id, ref: r.ref } : undefined;
}

/** Expired is derived on the hold clock: an open reservation whose deadline passed (it is never rewritten). */
export function reservationState(r: StoredReservation, now: number): ReservationState {
  if (r.state === 'cancelled') return 'cancelled';
  const until = Date.parse(r.until);
  return Number.isFinite(until) && now < until ? r.state : 'expired';
}

export const reservationOpen = (r: StoredReservation, now: number): boolean => openStates.has(r.state) && reservationState(r, now) !== 'expired';
export const expiringSoon = (until: string | null, now: number): boolean => !!until && Date.parse(until) - now <= HOLD_EXPIRING_HOURS * 3_600_000 && Date.parse(until) > now;

/** The reservation's own hold, kept on the unit while it is converted, else in the store's history. */
function reservationHold(ctx: HandlerContext, r: StoredReservation): StoredHold | EndedHold | undefined {
  const stored = ctx.demo.holds()[r.unitId];
  if (stored && stored.convertedTo === r.id) return stored;
  return ctx.demo.holdHistory().find((h) => h.id === r.holdId && h.unitId === r.unitId);
}

export function reservationSummary(ctx: HandlerContext, r: StoredReservation, now: number): ReservationSummary {
  const unit = ctx.data.units.find((u) => u.id === r.unitId)!;
  const lead = leadFor(ctx, r.leadId)!;
  const shown = namesShown(ctx, r.unitId, now, r.holdId);
  const by = actor(ctx, r.createdBy, shown);
  return {
    id: r.id,
    ref: r.ref,
    state: reservationState(r, now),
    unit: unitRef(ctx, unit),
    lead,
    holdId: r.holdId,
    until: r.until,
    createdAt: r.createdAt,
    ...(by.name ? { createdByName: by.name } : {}),
    mine: by.mine,
    proofReceived: !!r.proof,
    quotationId: null,
  };
}

function proofView(ctx: HandlerContext, r: StoredReservation, shown: boolean): TokenProofView | null {
  const p = r.proof;
  if (!p) return null;
  // The demo file is an E.13 document linked to this reservation: it follows the reservation, and opening a
  // document also needs `document.view` (E.13's rule). Read without creating anything.
  const doc = can(ctx, 'document.view', 'operational') ? ctx.demo.peekSection<DocumentsState>(DOC_SECTION)?.docs.find((d) => d.id === p.documentId && d.recordId === r.id) : undefined;
  const by = actor(ctx, p.by, shown);
  return {
    id: p.id,
    state: 'awaiting_bank_evidence',
    amount: p.amount,
    paidOn: p.paidOn,
    payerRef: p.payerRef,
    receivedAt: p.receivedAt,
    ...(by.name ? { receivedByName: by.name } : {}),
    receivedByMe: by.mine,
    document: doc ? { id: doc.id, ref: doc.ref, title: doc.title, href: `/backoffice/doc/document-preview?record=${doc.id}` } : null,
  };
}

export function reservationDetail(ctx: HandlerContext, r: StoredReservation, now: number): ReservationDetail {
  const summary = reservationSummary(ctx, r, now);
  const shown = namesShown(ctx, r.unitId, now, r.holdId);
  const hold = reservationHold(ctx, r);
  const state = summary.state;
  const open = state === 'reserved' || state === 'proof_received';
  const manager = salesIn(ctx, r.projectId, 'reservation.manage');
  const history: ReservationEvent[] = r.history.map((e) => {
    const by = actor(ctx, e.by, shown);
    return { at: e.at, action: e.action, ...(by.name ? { byName: by.name } : {}), mine: by.mine, ...(e.values ? { values: { ...e.values } } : {}), ...(e.note ? { note: e.note } : {}) };
  });
  if (state === 'expired') history.push({ at: r.until, action: 'expired', mine: false });
  const cancel = r.cancellation;
  const cancelledBy = cancel ? actor(ctx, cancel.by, shown) : null;
  const tokenProof = manager && state === 'reserved';
  return {
    ...summary,
    hold: { id: r.holdId, placedAt: holdPlacedAt(r.until), until: r.until, state: hold ? holdStateAt(hold, now) : 'converted' },
    proof: proofView(ctx, r, shown),
    cancellation: cancel && cancelledBy ? { at: cancel.at, ...(cancelledBy.name ? { byName: cancelledBy.name } : {}), byMe: cancelledBy.mine, reason: cancel.reason } : null,
    history: history.sort((a, b) => a.at.localeCompare(b.at)),
    actions: { tokenProof, cancel: manager && open, confirm: false, book: false },
    blocked: {
      ...(tokenProof ? {} : { tokenProof: !manager ? 'no_permission' : state === 'expired' ? 'expired' : state === 'proof_received' ? 'proof_on_file' : 'not_open' }),
      ...(manager && open ? {} : { cancel: !manager ? 'no_permission' : state === 'expired' ? 'expired' : 'not_open' }),
      confirm: 'evidence_verification_pending',
      book: 'bookings_planned',
    },
    now: iso(now),
  };
}

// ---------------------------------------------------------------------------------------------
// Holds
// ---------------------------------------------------------------------------------------------

/** The hold stored on a unit (in force, converted, or lapsed and not yet replaced) as one row for this reader. */
export function storedRow(ctx: HandlerContext, unit: Unit, hold: StoredHold, now: number): HoldRow {
  const id = currentHoldId(ctx, unit.id);
  const until = hold.until;
  const inForce = holdActive(hold, now);
  // The canonical projection, only while in force (as E.0's and E.2's screens use it): holder name, releasable.
  const view = inForce ? holdViewFor(ctx, hold, now) : undefined;
  const lead = leadFor(ctx, hold.leadId);
  const reservation = hold.convertedTo ? reservationLink(ctx, hold.convertedTo) : undefined;
  const state = holdStateAt(hold, now);
  return {
    key: id,
    holdId: id,
    unit: unitRef(ctx, unit),
    state: state as HoldRow['state'],
    until,
    placedAt: holdPlacedAt(until),
    ...(inForce ? {} : { endedAt: until }),
    ...(lead ? { lead } : {}),
    ...(view?.source === 'live' && view.holderName ? { holderName: view.holderName } : {}),
    mine: !!hold.principalId && hold.principalId === me(ctx),
    ...(view?.source === 'live' && view.releasable ? { releasable: true as const } : {}),
    ...(reservation ? { reservation } : {}),
  };
}

/** A hold from the store's history: never a holder name (no screen names the holder of an ended hold). */
export function endedRow(ctx: HandlerContext, unit: Unit, h: EndedHold): HoldRow {
  const lead = leadFor(ctx, h.leadId);
  const reservation = h.convertedTo ? reservationLink(ctx, h.convertedTo) : undefined;
  return {
    key: h.id,
    holdId: h.id,
    unit: unitRef(ctx, unit),
    state: h.ended,
    until: h.until,
    placedAt: holdPlacedAt(h.until),
    endedAt: h.endedAt,
    ...(lead ? { lead } : {}),
    mine: !!h.principalId && h.principalId === me(ctx),
    ...(reservation ? { reservation } : {}),
  };
}

/** A unit held only in the demo seed: no record, no expiry, nobody named. */
export const seedRow = (ctx: HandlerContext, unit: Unit): HoldRow => ({ key: `seed:${unit.id}`, holdId: null, unit: unitRef(ctx, unit), state: 'seed', until: null, placedAt: null, mine: false });

/** Every hold row of a unit this reader may see: the stored one, the ended ones, or the seed's. */
export function rowsOfUnit(ctx: HandlerContext, unit: Unit, now: number): HoldRow[] {
  const rows: HoldRow[] = [];
  const stored = ctx.demo.holds()[unit.id];
  if (stored) rows.push(storedRow(ctx, unit, stored, now));
  else if (unit.status === 'held') rows.push(seedRow(ctx, unit));
  for (const h of ctx.demo.holdHistory()) if (h.unitId === unit.id) rows.push(endedRow(ctx, unit, h));
  return rows;
}

/**
 * The unit's hold history as this reader may see it (§4.4): every action and its time; the lead, the reason and
 * the reservation only for a reader who may see them; names per D-INT-05 (only the hold in force, when its holder
 * is named to this reader). A reason is shown to whoever may see the lead, the person who gave it and the holder.
 */
export function eventsOfUnit(ctx: HandlerContext, unit: Unit, now: number): HoldEvent[] {
  const out: Array<HoldEvent & { seq: number }> = [];
  const stored = ctx.demo.holds()[unit.id];
  const currentId = stored ? currentHoldId(ctx, unit.id) : '';
  const named = stored ? namesShown(ctx, unit.id, now) : false;
  const push = (holdId: string, at: string, action: HoldEvent['action'], who: string | undefined, leadId: string, extra: { reason?: string | undefined; reservationId?: string | undefined; holder?: string | undefined } = {}) => {
    const by = actor(ctx, who, holdId === currentId && named);
    const lead = leadFor(ctx, leadId);
    const reservation = extra.reservationId ? reservationLink(ctx, extra.reservationId) : undefined;
    const reasonShown = !!extra.reason && (!!lead || by.mine || (!!extra.holder && extra.holder === me(ctx)));
    out.push({ seq: out.length, holdId, at, action, ...(by.name ? { actorName: by.name } : {}), mine: by.mine, ...(who ? {} : { system: true as const }), ...(lead ? { lead } : {}), ...(reasonShown ? { reason: extra.reason } : {}), ...(reservation ? { reservation } : {}) });
  };
  const reservationOf = (id: string | undefined) => (id ? reservationsOf(ctx).find((r) => r.id === id) : undefined);
  const lifecycle = (holdId: string, h: StoredHold | EndedHold, ended?: EndedHold) => {
    push(holdId, holdPlacedAt(h.until), 'placed', h.principalId, h.leadId);
    const r = reservationOf(h.convertedTo);
    if (r) push(holdId, r.createdAt, 'converted', r.createdBy, h.leadId, { reservationId: r.id });
    if (ended) {
      if (ended.ended === 'converted') push(holdId, ended.endedAt, 'reservation_ended', ended.endedBy, h.leadId, { reservationId: h.convertedTo });
      else if (ended.ended === 'expired') push(holdId, ended.endedAt, 'expired', undefined, h.leadId);
      else push(holdId, ended.endedAt, ended.ended, ended.endedBy, h.leadId, { reason: ended.reason, holder: h.principalId });
    } else {
      const lapsed = !holdActive({ ...h } as StoredHold, now);
      if (lapsed) push(holdId, h.until, h.convertedTo ? 'reservation_ended' : 'expired', undefined, h.leadId, { reservationId: h.convertedTo });
    }
  };
  for (const h of ctx.demo.holdHistory()) if (h.unitId === unit.id) lifecycle(h.id, h, h);
  if (stored) lifecycle(currentId, stored);
  // Newest first; events at the same instant in the reverse of the order they happened.
  return out.sort((a, b) => b.at.localeCompare(a.at) || b.seq - a.seq).map(({ seq: _seq, ...e }) => e);
}

/** The hold in force on a unit that is not converted (what release, override, reserve and extend act on). */
export const openHold = (ctx: HandlerContext, unitId: string, now: number): StoredHold | undefined => {
  const h = ctx.demo.holds()[unitId];
  return holdOpen(h, now) ? h : undefined;
};

export const holderIsMe = (ctx: HandlerContext, hold: StoredHold): boolean => releasableBy(hold, me(ctx));
