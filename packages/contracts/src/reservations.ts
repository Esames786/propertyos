import type { Money } from './money';
import type { UnitType } from './entities';

/**
 * Gate E.4 (candidate, Wave 3): unit holds and reservations for developer organisations (plan §6 E.4,
 * CRM-015 hold list, CRM-016 hold unit drawer, CRM-017 reservation list, CRM-018 reservation workspace).
 * Quotations (CRM-012…014) are GPT's and are not modelled here: a reservation carries `quotationId: null`.
 *
 * **One hold store.** A hold is the canonical session hold of a unit (`DemoOverlay['holds']`, one per unit,
 * fixtures `crm-holds.ts`): the same record E.0's CRM quick view and E.2's unit drawer read and write. E.4
 * adds what a hold list needs to that store: a derived id (`hld_…`), the conversion marker, and the history of
 * holds that ended. A reservation is not a hold: it has its own record (`rsv_…`), made from a hold atomically.
 *
 * **Fail-closed owner decisions.**
 * - E-11 (hold policy): one active hold per unit; the illustrative 48 hours; **no extension** (refused, and
 *   labelled "Not enabled — owner decision E-11 pending"); release by the holder, or by the new override
 *   permission (`unit.hold.override`, held by no existing role) with a reason.
 * - E-12 (reservation confirmation): a reservation reads "Reserved — token not verified"; a token proof reads
 *   "Proof received — awaiting bank evidence". Staff verification of bank evidence is E.6's (not built), so
 *   **no reservation is ever confirmed** here; nothing says paid, received, confirmed or booked.
 * - The reservation keeps its hold's deadline (no extension by conversion): a reservation period is E-12's.
 * - D-INT-05 (holder identity): a holder's name appears only where the canonical hold projection already gives
 *   it for that unit; nothing groups, filters or sorts by another person's holds ("My holds" only).
 *
 * **Privacy (F-GPT-W1-01).** A lead's id, reference and name reach a reader only when the canonical CRM record
 * rule lets them see that lead (`developer/crm/scope.ts` `leadOpenTo`). Ids out of scope answer exactly like ids
 * never issued (404).
 */

// ---------------------------------------------------------------------------------------------
// Holds (CRM-015, CRM-016)
// ---------------------------------------------------------------------------------------------

/**
 * A hold's state for a reader. `active`: in force; `converted`: made into a reservation (the unit stays held
 * until the reservation ends); `expired`: its time ran out (never shown as held); `released`: by its holder;
 * `cancelled`: by an override with a reason; `seed`: the unit is held in the demo seed only (no hold record,
 * no expiry, never releasable).
 */
export const HOLD_STATES = ['active', 'converted', 'expired', 'released', 'cancelled', 'seed'] as const;
export type HoldState = (typeof HOLD_STATES)[number];

/** List filters. `expiring`: active and within `HOLD_EXPIRING_HOURS` of its expiry. */
export const HOLD_FILTERS = ['active', 'expiring', 'converted', 'expired', 'released', 'cancelled', 'seed', 'all'] as const;
export type HoldFilter = (typeof HOLD_FILTERS)[number];

/** A display threshold for "expiring soon" (not a policy value: it changes no hold). */
export const HOLD_EXPIRING_HOURS = 12;

export interface HoldUnitRef {
  id: string;
  ref: string;
  projectId: string;
  projectName: string;
}

/** A lead as the reader may see it: present only when the CRM record rule lets them see THAT lead. */
export interface HoldLeadRef {
  id: string;
  ref: string;
  name: string;
}

export interface HoldRow {
  /** Stable row key: the hold id, or `seed:<unit id>` for a unit held only in the demo seed. */
  key: string;
  /** `hld_…`; null for a seed hold (it has no record). */
  holdId: string | null;
  unit: HoldUnitRef;
  state: HoldState;
  /** When it lapses (the one hold clock); null for a seed hold. */
  until: string | null;
  /** When it was placed (its expiry minus the illustrative duration); null for a seed hold. */
  placedAt: string | null;
  /** When it ended (released, cancelled, ended with its reservation, replaced after expiry). */
  endedAt?: string;
  /** Only for a reader who may see that lead (§4.4, F-GPT-W1-01). */
  lead?: HoldLeadRef;
  /** The colleague who placed it, only where the canonical hold projection gives it (D-INT-05, unchanged). */
  holderName?: string;
  /** The reader placed it ("My holds"). */
  mine: boolean;
  /** The reader may release it (the holder, while it is active and not converted). */
  releasable?: true;
  /** The reservation it became, when the reader may see that reservation. */
  reservation?: { id: string; ref: string };
}

export interface HoldKpis {
  active: number;
  expiring: number;
  mine: number;
  converted: number;
  expired: number;
}

export interface HoldList {
  items: HoldRow[];
  /** Of the reader's visible holds only (filters other than `state` applied). */
  counts: Record<HoldFilter, number>;
  kpis: HoldKpis;
  projects: Array<{ id: string; name: string }>;
  filter: { state: HoldFilter; mine: boolean; project: string | null; q: string };
  /** What the reader may start from this list. */
  can: { hold: boolean; override: boolean; reserve: boolean };
  /** The server's hold-clock reading for this answer. */
  now: string;
  /** The illustrative hold length (E-11), in hours. */
  durationHours: number;
}

export const HOLD_EVENT_ACTIONS = ['placed', 'released', 'cancelled', 'expired', 'converted', 'reservation_ended'] as const;
export type HoldEventAction = (typeof HOLD_EVENT_ACTIONS)[number];

/**
 * One line of a unit's hold history as the reader may see it (§4.4 nested-history projection): the action and
 * its time always; the lead's reference and name, the reason and the reservation's reference only for a reader
 * who may see them; the actor's name only where the holder's name is given (D-INT-05), else "A colleague".
 */
export interface HoldEvent {
  holdId: string;
  at: string;
  action: HoldEventAction;
  actorName?: string;
  /** The reader did it. */
  mine: boolean;
  /** The hold clock did it (an expiry), not a person. */
  system?: true;
  lead?: HoldLeadRef;
  reason?: string;
  reservation?: { id: string; ref: string };
}

export type HoldBlock = 'no_permission' | 'not_holder' | 'lead_hidden' | 'lead_not_open' | 'not_active' | 'converted' | 'own_hold';

export interface HoldUnitDetail {
  unit: HoldUnitRef & { price: Money; type: UnitType; available: boolean };
  /** The hold now on the unit: active, converted (its reservation holds the unit) or seed; null when none. */
  current: HoldRow | null;
  /** Earlier holds of this unit the reader may see (newest first). */
  past: HoldRow[];
  events: HoldEvent[];
  /** What the reader may do now (each also checked by the server). */
  actions: { hold: boolean; release: boolean; override: boolean; reserve: boolean; extend: false };
  /** Why an action is not offered, in words the screen can say (never a hidden person or lead). */
  blocked: { reserve?: HoldBlock; override?: HoldBlock; extend: 'decision_pending' };
  now: string;
  durationHours: number;
}

/** CRM-016's unit picker: units the reader may hold right now (available, in their scope). */
export interface HoldUnitOption {
  id: string;
  ref: string;
  projectId: string;
  projectName: string;
  type: UnitType;
  price: Money;
}

export interface OverrideReleaseInput {
  reason: string;
}

export interface ReserveInput {
  /** The hold the reader saw (optimistic check: a hold that changed meanwhile is not converted). */
  holdId: string;
}

// ---------------------------------------------------------------------------------------------
// Reservations (CRM-017, CRM-018)
// ---------------------------------------------------------------------------------------------

/**
 * A reservation's state. Stored: `reserved` ("Reserved — token not verified"), `proof_received` ("Proof received —
 * awaiting bank evidence"), `cancelled` (with a reason). Derived on the hold clock: `expired` once its deadline
 * passes while open. There is deliberately no `confirmed`, `paid` or `booked` state (E-12; E.6 verifies evidence,
 * E.5 books).
 */
export const RESERVATION_STATES = ['reserved', 'proof_received', 'expired', 'cancelled'] as const;
export type ReservationState = (typeof RESERVATION_STATES)[number];

export const RESERVATION_FILTERS = ['open', 'reserved', 'proof_received', 'expiring', 'expired', 'cancelled', 'all'] as const;
export type ReservationFilter = (typeof RESERVATION_FILTERS)[number];

export interface ReservationSummary {
  id: string;
  ref: string;
  state: ReservationState;
  unit: HoldUnitRef;
  lead: HoldLeadRef;
  /** The canonical hold it was made from. */
  holdId: string;
  /** Its deadline: the hold's own (no extension by conversion; E-11, E-12). */
  until: string;
  createdAt: string;
  /**
   * Who made it: only where the canonical hold projection names the holder of that unit for this reader (D-INT-05,
   * open): while its converted hold is in force. Absent otherwise ("a colleague"); `mine` says when it was the reader.
   */
  createdByName?: string;
  /** The reader made it. */
  mine: boolean;
  /** A token proof is on file (never "paid": it awaits bank evidence). */
  proofReceived: boolean;
  /** GPT's quotations (CRM-012…014) are not linked yet: always null in this wave. */
  quotationId: null;
}

export interface ReservationKpis {
  open: number;
  awaitingEvidence: number;
  expiring: number;
  expired: number;
  cancelled: number;
}

export interface ReservationList {
  items: ReservationSummary[];
  counts: Record<ReservationFilter, number>;
  kpis: ReservationKpis;
  projects: Array<{ id: string; name: string }>;
  filter: { state: ReservationFilter; mine: boolean; project: string | null; q: string };
  can: { reserve: boolean };
  now: string;
}

/** A token proof: a demo document and what the buyer declared. Never a payment until E.6 verifies bank evidence. */
export interface TokenProofView {
  id: string;
  /** Always this state in this wave (E-12, E.6). */
  state: 'awaiting_bank_evidence';
  amount: Money;
  paidOn: string;
  payerRef: string;
  receivedAt: string;
  /** As `createdByName` (D-INT-05). */
  receivedByName?: string;
  receivedByMe: boolean;
  /** The E.13 document (linked to the reservation); null when the reader may not open documents. */
  document: { id: string; ref: string; title: string; href: string } | null;
}

export const RESERVATION_EVENT_ACTIONS = ['reserved', 'proof_received', 'cancelled', 'expired'] as const;
export type ReservationEventAction = (typeof RESERVATION_EVENT_ACTIONS)[number];

export interface ReservationEvent {
  at: string;
  action: ReservationEventAction;
  /** Absent for the clock's own event (expiry). */
  byName?: string;
  mine: boolean;
  values?: Record<string, string>;
  note?: string;
}

export type ReservationBlock = 'no_permission' | 'not_open' | 'expired' | 'proof_on_file';

export interface ReservationDetail extends ReservationSummary {
  hold: { id: string; placedAt: string; until: string; state: HoldState };
  proof: TokenProofView | null;
  cancellation: { at: string; byName?: string; byMe: boolean; reason: string } | null;
  history: ReservationEvent[];
  actions: { tokenProof: boolean; cancel: boolean; confirm: false; book: false };
  blocked: { tokenProof?: ReservationBlock; cancel?: ReservationBlock; confirm: 'evidence_verification_pending'; book: 'bookings_planned' };
  now: string;
}

/** POST /reservations/:id/token-proof: what the buyer declared, and the demo file (stored as an E.13 document). */
export interface TokenProofInput {
  amount: string;
  paidOn: string;
  payerRef: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  content: string;
}

export interface CancelReservationInput {
  reason: string;
}

/** A reason's length (override release, cancellation): enough to say why, never a free essay. */
export const REASON_MIN = 10;
export const REASON_MAX = 300;
