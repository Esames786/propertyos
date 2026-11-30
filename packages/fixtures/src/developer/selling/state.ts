import type { Money, ReservationEventAction } from '@repo/contracts';
import type { HandlerContext } from '../../handler-types';
import type { IdempotencyStore } from '../../idempotency';

/**
 * Gate E.4 (candidate): the reservations of a developer organisation, one versioned section of its demo
 * partition (`developer.selling`). Holds are NOT here: a hold is the canonical session hold of a unit
 * (`DemoOverlay['holds']`, `crm-holds.ts`); a reservation names the hold it was made from (`holdId`).
 *
 * Reads never create the section (`sellingRead`), so a refused request leaves the store byte-identical; a
 * change takes the live section (`sellingWrite`) only after every check has passed.
 */
export const SELLING_SECTION = 'developer.selling';
export const SELLING_STATE_VERSION = 1;

export interface StoredEvent {
  at: string;
  action: ReservationEventAction;
  by?: string;
  byName?: string;
  values?: Record<string, string>;
  note?: string;
}

/** A token proof: what the buyer declared, and the E.13 document holding the demo file. Never a payment. */
export interface StoredTokenProof {
  id: string;
  documentId: string;
  amount: Money;
  paidOn: string;
  payerRef: string;
  receivedAt: string;
  by: string;
  byName: string;
}

export interface StoredReservation {
  id: string;
  ref: string;
  legalEntityId: string;
  unitId: string;
  projectId: string;
  leadId: string;
  /** The canonical hold it was made from (`hld_…`); that hold is marked converted in the hold store. */
  holdId: string;
  /** Stored states only; "expired" is derived on the hold clock when `until` passes while open. */
  state: 'reserved' | 'proof_received' | 'cancelled';
  /** The hold's own deadline (no extension by conversion: E-11, E-12). */
  until: string;
  createdAt: string;
  createdBy: string;
  createdByName: string;
  proof?: StoredTokenProof;
  cancellation?: { at: string; by: string; byName: string; reason: string };
  history: StoredEvent[];
}

export interface SellingState {
  version: number;
  /** Reference sequences per legal entity and year (`LSP-RSV-2026-0001`). */
  seq: Record<string, number>;
  reservations: StoredReservation[];
  /** Bound idempotency entries (E.0's `idempotency.ts`). */
  idempotency: IdempotencyStore;
}

const empty = (): SellingState => ({ version: SELLING_STATE_VERSION, seq: {}, reservations: [], idempotency: {} });

/** The section for reading: never created by a read (an organisation without one has no reservations). */
export function sellingRead(ctx: Pick<HandlerContext, 'demo'>): SellingState {
  const stored = ctx.demo.peekSection<SellingState>(SELLING_SECTION);
  return stored && stored.version === SELLING_STATE_VERSION ? stored : empty();
}

/** The live section for a change that passed every check (re-created when its version differs). */
export function sellingWrite(ctx: Pick<HandlerContext, 'demo'>): SellingState {
  const stored = ctx.demo.peekSection<SellingState>(SELLING_SECTION);
  if (stored && stored.version !== SELLING_STATE_VERSION) ctx.demo.resetSection(SELLING_SECTION);
  return ctx.demo.section<SellingState>(SELLING_SECTION, empty);
}

/** Active reservations hold no unit of their own: the converted hold does (one record per unit in the hold store). */
export const openStates: ReadonlySet<StoredReservation['state']> = new Set(['reserved', 'proof_received']);
