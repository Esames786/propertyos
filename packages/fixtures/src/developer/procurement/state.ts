import type { AmendmentState, DeveloperState, MatchExceptionState, MatchLineIssue, PayablesEvidence, PoState, PrState, RfqState, SpendCategory, SupplierQuoteState, UnitOfMeasure } from '@repo/contracts';
import type { HandlerContext } from '../../handler-types';
import type { IdempotencyStore } from '../../idempotency';
import { findPersona } from '../../people';
import type { AuditEvent } from '../../projection';
import { formatRef } from '../../society/numbering';
import { developerState, formatDeveloperRef } from '../state';
import { documentTotal, money } from './rules';

/**
 * Gate E.9 (candidate): the procurement area's own demo-store section, `developer.procurement` (E.0's
 * pattern: each area keeps its mutable records in `developer.<area>`; the shared developer state stays
 * read-only; suppliers and bills stay E.8's, in `developer.payables`, and are only read from here).
 *
 * Reads never store anything (`procurementState` returns the seed when nothing is stored, so a read or a
 * refusal leaves the store byte-identical); the first accepted change stores the section
 * (`procurementStateForWrite`). A stored section of another version or organisation is re-seeded. "Reset
 * demo" discards it with every other partition.
 *
 * **The seed is bounded and evidence-based (owner money rules, as E.8):** four purchase requests, drafts and
 * requests awaiting approval, each raised by the fictional procurement officer and labelled demo. Nothing is
 * seeded as approved, ordered, issued, received, matched, billed, paid, posted or settled: every approval,
 * receipt and match happens in the session, by the people whose permission it is.
 */

export const PROCUREMENT_SECTION = 'developer.procurement';
export const PROCUREMENT_STATE_VERSION = 1 as const;

export interface StoredEvent extends AuditEvent {
  values?: Record<string, string>;
  /** What an order event is about when it is a bill (never returned: the projection decides who sees it). */
  billId?: string;
}

export interface StoredLine {
  id: string;
  description: string;
  category: SpendCategory;
  uom: UnitOfMeasure;
  /** Three-place quantity text ("250.000"). */
  quantity: string;
}

export interface StoredPrLine extends StoredLine {
  estimatedUnitPrice: string;
}

export interface StoredPr {
  id: string;
  ref: string;
  legalEntityId: string;
  projectId: string;
  costCentreId: string;
  title: string;
  neededBy: string;
  justification: string;
  lines: StoredPrLine[];
  state: PrState;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  submittedBy?: string;
  submittedByName?: string;
  submittedAt?: string;
  decidedBy?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
  rfqId?: string;
  demo: boolean;
  history: StoredEvent[];
}

export interface StoredQuote {
  id: string;
  ref: string;
  supplierId: string;
  supplierQuoteNo: string;
  quotedOn: string;
  validUntil: string;
  deliveryDays: number;
  lines: Array<{ rfqLineId: string; unitPrice: string }>;
  evidence?: PayablesEvidence;
  note?: string;
  state: SupplierQuoteState;
  recordedBy: string;
  recordedByName: string;
  recordedAt: string;
  withdrawnByName?: string;
  withdrawnAt?: string;
}

export interface StoredSelection {
  quoteId: string;
  reason: string;
  /** The lowest live totals when the selection was made (recorded for the audit; never a rule). */
  lowestQuoteIds: string[];
  by: string;
  byName: string;
  at: string;
}

export interface StoredRfq {
  id: string;
  ref: string;
  legalEntityId: string;
  projectId: string;
  prId: string;
  title: string;
  lines: StoredLine[];
  supplierIds: string[];
  responseDue: string;
  state: RfqState;
  quotes: StoredQuote[];
  selection?: StoredSelection;
  poId?: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  demo: boolean;
  history: StoredEvent[];
}

export interface StoredPoLine extends StoredLine {
  unitPrice: string;
  rfqLineId: string;
}

export interface StoredAmendment {
  n: number;
  state: AmendmentState;
  reason: string;
  deliverBy: string;
  lines: StoredPoLine[];
  /** The lines (and delivery date) in force when the amendment was prepared, to show what it changes. */
  before: StoredPoLine[];
  beforeDeliverBy: string;
  preparedBy: string;
  preparedByName: string;
  preparedAt: string;
  decidedBy?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface StoredMatchLine {
  poLineId: string;
  quantity: string;
  amount: string;
  /** Worked out when the match was recorded (stored, never recomputed from later lines). */
  unitPrice: string;
  available: string;
  expected: string;
  issues: MatchLineIssue[];
}

export interface StoredMatch {
  n: number;
  billId: string;
  lines: StoredMatchLine[];
  result: 'matched' | 'mismatch';
  matchedBy: string;
  matchedByName: string;
  matchedAt: string;
  exceptionId?: string;
  removed?: { by: string; byName: string; at: string; reason: string };
}

export interface StoredPo {
  id: string;
  ref: string;
  legalEntityId: string;
  projectId: string;
  costCentreId: string;
  supplierId: string;
  rfqId: string;
  prId: string;
  orderDate: string;
  deliverBy: string;
  terms?: string;
  lines: StoredPoLine[];
  version: number;
  state: PoState;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  submittedBy?: string;
  submittedByName?: string;
  submittedAt?: string;
  decidedBy?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
  issuedBy?: string;
  issuedByName?: string;
  issuedAt?: string;
  closedByName?: string;
  closedAt?: string;
  closeReason?: string;
  cancelledByName?: string;
  cancelReason?: string;
  amendments: StoredAmendment[];
  matches: StoredMatch[];
  demo: boolean;
  history: StoredEvent[];
}

export interface StoredReceipt {
  id: string;
  ref: string;
  legalEntityId: string;
  projectId: string;
  poId: string;
  receivedOn: string;
  lines: Array<{ poLineId: string; quantity: string }>;
  note?: string;
  evidence?: PayablesEvidence;
  receivedBy: string;
  receivedByName: string;
  receivedAt: string;
  history: StoredEvent[];
}

export interface StoredException {
  id: string;
  ref: string;
  legalEntityId: string;
  projectId: string;
  poId: string;
  matchN: number;
  billId: string;
  reason: string;
  state: MatchExceptionState;
  raisedBy: string;
  raisedByName: string;
  raisedAt: string;
  decidedBy?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
  history: StoredEvent[];
}

export interface ProcurementState {
  version: typeof PROCUREMENT_STATE_VERSION;
  tenantId: string;
  requests: StoredPr[];
  rfqs: StoredRfq[];
  orders: StoredPo[];
  receipts: StoredReceipt[];
  exceptions: StoredException[];
  /** Next sequence per entity, document kind and year. */
  seq: Record<string, number>;
  idempotency: IdempotencyStore;
}

/** Procurement documents numbered per entity (the society engine's tokens). Purchase orders use E.0's series. */
export const PROCUREMENT_NUMBERING = {
  purchase_request: '{code}-PR-{yyyy}-{seq:4}',
  rfq: '{code}-RFQ-{yyyy}-{seq:4}',
  supplier_quote: '{code}-SQ-{yyyy}-{seq:4}',
  goods_receipt: '{code}-GRN-{yyyy}-{seq:4}',
  match_exception: '{code}-MX-{yyyy}-{seq:4}',
} as const;
export type ProcurementDocKind = keyof typeof PROCUREMENT_NUMBERING | 'purchase_order';

/** The next reference of a kind for an entity (sequence per entity, kind and year). */
export function nextRef(st: ProcurementState, dev: DeveloperState, legalEntityId: string, kind: ProcurementDocKind, on: string): string {
  const key = `${legalEntityId}:${kind}:${on.slice(0, 4)}`;
  const seq = (st.seq[key] ?? 0) + 1;
  st.seq[key] = seq;
  if (kind === 'purchase_order') return formatDeveloperRef(dev, legalEntityId, kind, { seq, on });
  const entity = dev.legalEntities.find((e) => e.id === legalEntityId);
  if (!entity) throw new RangeError(`No entity ${legalEntityId}`);
  return formatRef(PROCUREMENT_NUMBERING[kind], { code: entity.code, seq, on });
}

// ---------------------------------------------------------------------------------------------
// Seed (Larkspur Estates only; fictional)
// ---------------------------------------------------------------------------------------------

const nameOf = (personaId: string, fallback: string) => findPersona(personaId)?.displayName ?? fallback;
const principalOf = (personaId: string, fallback: string) => findPersona(personaId)?.principalId ?? fallback;

export function seedProcurement(tenantId: string, dev: DeveloperState | null): ProcurementState {
  const st: ProcurementState = { version: PROCUREMENT_STATE_VERSION, tenantId, requests: [], rfqs: [], orders: [], receipts: [], exceptions: [], seq: {}, idempotency: {} };
  const LE = 'le_larkspur';
  if (tenantId !== 'tnt_larkspur' || !dev?.legalEntities.some((e) => e.id === LE)) return st;
  const sidra = { by: principalOf('lsp_procurement_officer', 'usr_lsp_0040'), byName: nameOf('lsp_procurement_officer', 'Sidra Farooq') }; // Wave 3 integration: display name (was Areeba Farooq; E-06)

  const request = (id: string, projectId: string, title: string, neededBy: string, justification: string, lines: Array<Omit<StoredPrLine, 'id'>>, state: 'draft' | 'submitted', at: string) => {
    const ref = nextRef(st, dev, LE, 'purchase_request', at.slice(0, 10));
    const total = money(documentTotal(lines.map((l) => ({ quantity: l.quantity, unitPrice: l.estimatedUnitPrice })))).amount;
    const pr: StoredPr = {
      id,
      ref,
      legalEntityId: LE,
      projectId,
      costCentreId: `cc_${projectId.replace(/^prj_/, '')}`,
      title,
      neededBy,
      justification,
      lines: lines.map((l, i) => ({ id: `${id}_l${i + 1}`, ...l })),
      state,
      createdBy: sidra.by,
      createdByName: sidra.byName,
      createdAt: at,
      demo: true,
      history: [{ at, ...sidra, action: 'pr_created', values: { ref, amount: total } }],
    };
    if (state === 'submitted') {
      const sub = new Date(Date.parse(at) + 2_700_000).toISOString();
      Object.assign(pr, { submittedBy: sidra.by, submittedByName: sidra.byName, submittedAt: sub });
      pr.history.push({ at: sub, ...sidra, action: 'pr_submitted', values: { ref, amount: total } });
    }
    st.requests.push(pr);
  };

  request('prq_lsp_0001', 'prj_heights', 'Cement and steel for Tower C, slab 6', '2026-11-20', 'Slab 6 of Tower C is scheduled for the week of 23 November (demo programme).', [
    { description: 'OPC cement, 50 kg bags', category: 'materials', uom: 'bag', quantity: '2400.000', estimatedUnitPrice: '1240.00' },
    { description: 'Deformed steel bars, grade 60', category: 'materials', uom: 'tonne', quantity: '18.500', estimatedUnitPrice: '265000.00' },
  ], 'submitted', '2026-10-21T05:30:00Z');
  request('prq_lsp_0002', 'prj_gardens', 'Street lighting poles, Block C phase 2', '2026-12-05', 'Phase 2 of the Block C street lighting (demo programme).', [
    { description: 'Galvanised street lighting poles, 9 m', category: 'materials', uom: 'piece', quantity: '40.000', estimatedUnitPrice: '38500.00' },
    { description: 'LED street lighting fittings, 120 W', category: 'materials', uom: 'piece', quantity: '40.000', estimatedUnitPrice: '14200.00' },
  ], 'submitted', '2026-10-22T07:10:00Z');
  request('prq_lsp_0003', 'prj_heights', 'Tower crane service, November', '2026-11-10', 'Monthly service visit for the Tower C crane (demo).', [
    { description: 'Tower crane monthly service visit', category: 'contractors', uom: 'lot', quantity: '1.000', estimatedUnitPrice: '185000.00' },
  ], 'draft', '2026-10-23T09:00:00Z');
  request('prq_lsp_0004', 'prj_gardens', 'Boundary wall bricks, Block D', '2026-12-15', 'Boundary wall of Block D (demo programme).', [
    { description: 'Burnt clay bricks, first class', category: 'materials', uom: 'piece', quantity: '45000.000', estimatedUnitPrice: '18.50' },
  ], 'draft', '2026-10-24T06:40:00Z');
  return st;
}

const current = (s: ProcurementState | undefined, tenantId: string): s is ProcurementState => !!s && s.version === PROCUREMENT_STATE_VERSION && s.tenantId === tenantId;

/** For reading: the stored section when current, else the seed (computed, never stored). */
export function procurementState(ctx: Pick<HandlerContext, 'access' | 'data' | 'demo'>): ProcurementState {
  const stored = ctx.demo.peekSection<ProcurementState>(PROCUREMENT_SECTION);
  return current(stored, ctx.data.tenantId) ? stored : seedProcurement(ctx.data.tenantId, developerState(ctx));
}

/** For a change that passed every check: stored on first use, re-seeded when stale. Call `ctx.demo.save()` after. */
export function procurementStateForWrite(ctx: Pick<HandlerContext, 'access' | 'data' | 'demo'>): ProcurementState {
  if (!current(ctx.demo.peekSection<ProcurementState>(PROCUREMENT_SECTION), ctx.data.tenantId)) ctx.demo.resetSection(PROCUREMENT_SECTION);
  return ctx.demo.section<ProcurementState>(PROCUREMENT_SECTION, () => seedProcurement(ctx.data.tenantId, developerState(ctx)));
}
