import type { Money } from './money';
import type { BillState, CostCentreRef, PayablesEvidence, PayEntityRef, SpendCategory } from './payables';

/**
 * Gate E.9 (candidate, Wave 3): procurement for developer organisations (plan §6 E.9, PROC-001…008).
 * Everything here is fictional demo data.
 *
 * The chain: purchase request (PR) → request for quotation (RFQ) → supplier quotes → comparison and a
 * selection with a written reason → purchase order (PO) → goods or service receipts → a supplier bill
 * (E.8) matched three ways against the PO and its receipts.
 *
 * Rules (plan §4.6–4.8; owner decisions, fail-closed):
 * - **Money is exact.** Amounts are integer paisa; quantities are decimal text with at most three places,
 *   held as integer thousandths (never a float). A line total is quantity × unit price rounded half-up to
 *   the paisa; a document total is the sum of its rounded line totals. No tax rule exists (E.8 has none).
 * - **No posting, no payment, no settlement (E-17, E-18).** A PO is a commitment, "Committed — not an
 *   expense"; nothing here is paid, posted or settled. Bills, approval and payment instructions stay E.8's.
 * - **Every approvable item needs a second person (E-27).** No amount threshold is invented: requester ≠ PR
 *   approver; PO maker ≠ PO approver; an amendment's maker ≠ its approver; whoever raised a match
 *   exception ≠ whoever approves it. Principals are compared, never names.
 * - **Zero tolerance (E-31).** Any difference between the PO, its receipts and the bill (quantity or price)
 *   needs an exception approved by a second person before the bill may be approved. The lowest quote is
 *   never selected automatically; every selection needs a written reason.
 * - **One legal entity.** Nothing links records of two legal entities (`cross_entity_forbidden`).
 * - **Immutable once approved.** An approved or issued PO is changed only by an amendment, which needs
 *   re-approval; receipts never exceed the ordered quantity.
 */

/** Units a line is ordered in (illustrative, E-37: configured by administration). */
export const UNITS_OF_MEASURE = ['bag', 'tonne', 'kg', 'cubic_metre', 'square_metre', 'metre', 'piece', 'litre', 'lot', 'day'] as const;
export type UnitOfMeasure = (typeof UNITS_OF_MEASURE)[number];

/** Quantities carry at most this many decimal places (held as integer thousandths). */
export const QUANTITY_DECIMALS = 3;

export const PR_STATES = ['draft', 'submitted', 'approved', 'rejected', 'cancelled'] as const;
export type PrState = (typeof PR_STATES)[number];
/** `to_source` = approved and not yet on an RFQ. */
export const PR_FILTERS = ['all', 'to_source', ...PR_STATES] as const;
export type PrFilter = (typeof PR_FILTERS)[number];

export const RFQ_STATES = ['open', 'selected', 'ordered', 'cancelled'] as const;
export type RfqState = (typeof RFQ_STATES)[number];
/** `to_select` = open with at least one live quote. */
export const RFQ_FILTERS = ['all', 'to_select', ...RFQ_STATES] as const;
export type RfqFilter = (typeof RFQ_FILTERS)[number];

export const QUOTE_STATES = ['recorded', 'withdrawn'] as const;
export type SupplierQuoteState = (typeof QUOTE_STATES)[number];

export const PO_STATES = ['draft', 'submitted', 'approved', 'rejected', 'issued', 'closed', 'cancelled'] as const;
export type PoState = (typeof PO_STATES)[number];
/**
 * `open` = approved or issued (a live commitment); `to_receive` = issued with something still to receive;
 * `amendment_pending` = an amendment awaits approval; `exception_required` / `exception_pending` = a bill's match
 * has a difference without an exception, or with one awaiting a second person.
 */
export const PO_FILTERS = ['all', 'open', 'to_receive', 'amendment_pending', 'exception_required', 'exception_pending', ...PO_STATES] as const;
export type PoFilter = (typeof PO_FILTERS)[number];

export const AMENDMENT_STATES = ['submitted', 'approved', 'rejected', 'withdrawn'] as const;
export type AmendmentState = (typeof AMENDMENT_STATES)[number];

/** A line's three-way check: ok, or what differs (both may). */
export const MATCH_LINE_ISSUES = ['quantity_over_received', 'price_differs'] as const;
export type MatchLineIssue = (typeof MATCH_LINE_ISSUES)[number];

/**
 * A match's status: `matched` (no difference), `exception_required` (a difference and no exception, or the
 * exception was rejected), `exception_pending`, `exception_approved`, or `removed` (unlinked; kept in history).
 */
export const MATCH_STATUSES = ['matched', 'exception_required', 'exception_pending', 'exception_approved', 'removed'] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const EXCEPTION_STATES = ['pending', 'approved', 'rejected'] as const;
export type MatchExceptionState = (typeof EXCEPTION_STATES)[number];

/** One entry of a procurement record's history (who, when, what). Values are display text. */
export interface ProcEvent {
  at: string;
  by?: string;
  byName?: string;
  action: string;
  values?: Record<string, string>;
  note?: string;
}

/** The project a record belongs to, and its legal entity. */
export interface ProcProjectRef {
  id: string;
  name: string;
}

/** Which entity and projects a list covers (the header project narrows the projects). */
export interface ProcScope {
  entity: PayEntityRef;
  entities: PayEntityRef[];
  projects: ProcProjectRef[];
}

export interface ProcLineView {
  id: string;
  description: string;
  category: SpendCategory;
  uom: UnitOfMeasure;
  /** Decimal text with three places, e.g. "250.000". */
  quantity: string;
}

// ---- purchase requests (PROC-002, PROC-003) --------------------------------------------------------

export interface PrLineView extends ProcLineView {
  estimatedUnitPrice: Money;
  estimatedTotal: Money;
}

export interface PrSummary {
  id: string;
  ref: string;
  title: string;
  legalEntityId: string;
  project: ProcProjectRef;
  costCentre: CostCentreRef;
  neededBy: string;
  estimatedTotal: Money;
  state: PrState;
  requestedByName: string;
  createdAt: string;
  rfqId?: string;
  demo: boolean;
}

export interface PrView extends PrSummary {
  legalEntity: PayEntityRef;
  justification: string;
  lines: PrLineView[];
  submittedByName?: string;
  submittedAt?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
  rfq?: { id: string; ref: string; state: RfqState };
  history: ProcEvent[];
  actions: { submit: boolean; approve: boolean; reject: boolean; cancel: boolean; raiseRfq: boolean };
  /** Why the reader may not decide (in words, never a silent missing button). */
  blocked?: 'own_request' | 'no_permission';
}

export interface PrList {
  scope: ProcScope;
  items: PrSummary[];
  counts: Record<PrFilter, number>;
  canCreate: boolean;
}

export interface PrLineInput {
  description: string;
  category: SpendCategory;
  uom: UnitOfMeasure;
  quantity: string;
  estimatedUnitPrice: string;
}

export interface PrInput {
  projectId: string;
  title: string;
  neededBy: string;
  justification: string;
  lines: PrLineInput[];
}

export interface PrOptions {
  scope: ProcScope;
  /** Projects the maker may raise for (the procurement.manage scope). */
  projects: ProcProjectRef[];
  today: string;
}

// ---- RFQs and supplier quotes (PROC-004, PROC-005) --------------------------------------------------

export interface RfqSupplierRef {
  id: string;
  ref: string;
  name: string;
  /** A quote of this supplier is recorded (and live). */
  quoted: boolean;
}

export interface RfqSummary {
  id: string;
  ref: string;
  title: string;
  legalEntityId: string;
  project: ProcProjectRef;
  prId: string;
  prRef: string;
  responseDue: string;
  state: RfqState;
  /** How many suppliers were invited, and how many live quotes are recorded. */
  supplierCount: number;
  quoteCount: number;
  createdByName: string;
  createdAt: string;
  poId?: string;
  demo: boolean;
}

export interface RfqList {
  scope: ProcScope;
  items: RfqSummary[];
  counts: Record<RfqFilter, number>;
  canCreate: boolean;
}

/** Approved PRs without an RFQ, for the maker's "New RFQ" picker (only PRs the reader may use). */
export interface RfqOptions {
  requests: Array<{ id: string; ref: string; title: string; project: ProcProjectRef; legalEntityId: string }>;
  /** The suppliers of the chosen request's legal entity (E.8's scoped list); empty until one is chosen. */
  suppliers: Array<{ id: string; ref: string; name: string; category: string; servesProject: boolean }>;
  today: string;
}

export interface RfqInput {
  prId: string;
  supplierIds: string[];
  responseDue: string;
}

export interface QuoteLineView {
  rfqLineId: string;
  unitPrice: Money;
  lineTotal: Money;
}

export interface SupplierQuoteView {
  id: string;
  ref: string;
  supplier: { id: string; ref: string; name: string };
  supplierQuoteNo: string;
  quotedOn: string;
  validUntil: string;
  /** Validity has lapsed by the business date: the quote can no longer be selected. */
  expired: boolean;
  deliveryDays: number;
  lines: QuoteLineView[];
  total: Money;
  /** Informational only: the lowest live total (never a selection). Ties are all lowest. */
  lowest: boolean;
  evidence?: PayablesEvidence;
  note?: string;
  state: SupplierQuoteState;
  recordedByName: string;
  recordedAt: string;
}

export interface QuoteSelectionView {
  quoteId: string;
  quoteRef: string;
  supplierName: string;
  total: Money;
  reason: string;
  /** Whether the selected quote had the lowest total when selected (recorded, not a rule). */
  selectedIsLowest: boolean;
  byName: string;
  at: string;
}

export interface RfqView extends RfqSummary {
  legalEntity: PayEntityRef;
  lines: ProcLineView[];
  invited: RfqSupplierRef[];
  quotes: SupplierQuoteView[];
  selection?: QuoteSelectionView;
  po?: { id: string; ref: string; state: PoState };
  history: ProcEvent[];
  today: string;
  actions: { recordQuote: boolean; withdrawQuote: boolean; select: boolean; createPo: boolean; cancel: boolean };
}

export interface QuoteInput {
  supplierId: string;
  supplierQuoteNo: string;
  quotedOn: string;
  validUntil: string;
  deliveryDays: number | string;
  lines: Array<{ rfqLineId: string; unitPrice: string }>;
  evidence?: PayablesEvidence;
  note?: string;
}

// ---- purchase orders (PROC-006, PROC-007) -----------------------------------------------------------

export interface PoLineView extends ProcLineView {
  unitPrice: Money;
  lineTotal: Money;
  /** Cumulative accepted quantity received against this line (three places). */
  received: string;
  /** Ordered − received (never below zero; receipts never exceed the order). */
  remaining: string;
  /** Quantity on live bill matches (bills not cancelled or rejected). */
  billed: string;
}

export interface PoSummary {
  id: string;
  ref: string;
  legalEntityId: string;
  project: ProcProjectRef;
  costCentre: CostCentreRef;
  supplier: { id: string; ref: string; name: string };
  orderDate: string;
  deliverBy: string;
  total: Money;
  state: PoState;
  version: number;
  /** "Committed — not an expense": ordered value not yet on approved bills, while the PO is approved or issued. */
  committed: Money;
  receipt: 'none' | 'partial' | 'complete';
  pendingAmendment: boolean;
  createdByName: string;
  demo: boolean;
}

export interface PoAmendmentView {
  n: number;
  state: AmendmentState;
  reason: string;
  deliverBy: string;
  lines: Array<{ lineId: string; description: string; uom: UnitOfMeasure; quantity: string; unitPrice: Money; lineTotal: Money; changed: boolean }>;
  total: Money;
  preparedByName: string;
  preparedAt: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface MatchLineView {
  poLineId: string;
  description: string;
  uom: UnitOfMeasure;
  orderedQty: string;
  unitPrice: Money;
  /** Received on the line, less quantities already on other live matches, when this match was recorded. */
  availableQty: string;
  billedQty: string;
  billedAmount: Money;
  expectedAmount: Money;
  /** billed − expected (signed). */
  variance: Money;
  issues: MatchLineIssue[];
}

export interface MatchExceptionView {
  id: string;
  ref: string;
  state: MatchExceptionState;
  /** Withheld from a reader who may not see the bill (a reason can name its amounts). */
  reason?: string;
  raisedByName: string;
  raisedAt: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
  history: ProcEvent[];
  actions: { approve: boolean; reject: boolean };
  blocked?: 'own_exception' | 'no_permission';
}

/**
 * A bill's three-way match against a PO. The bill reference and amounts appear only to readers who may see
 * that bill (E.8's rule, `supplier.view` and its cost centres): others get `bill: null` and no line amounts.
 */
export interface MatchView {
  n: number;
  poId: string;
  poRef: string;
  bill: { id: string; ref: string; supplierInvoiceNo: string; state: BillState; total: Money } | null;
  status: MatchStatus;
  /** The match blocks the bill's approval in E.8 (a difference without an approved exception). */
  blocksApproval: boolean;
  lines: MatchLineView[];
  matchedByName: string;
  matchedAt: string;
  exception?: MatchExceptionView;
  removedByName?: string;
  removedAt?: string;
  removeReason?: string;
  actions: { raiseException: boolean; remove: boolean };
}

export interface ReceiptSummary {
  id: string;
  ref: string;
  poId: string;
  poRef: string;
  project: ProcProjectRef;
  supplierName: string;
  receivedOn: string;
  lines: Array<{ poLineId: string; description: string; uom: UnitOfMeasure; quantity: string; service: boolean }>;
  receivedByName: string;
  receivedAt: string;
}

export interface ReceiptView extends ReceiptSummary {
  legalEntity: PayEntityRef;
  note?: string;
  evidence?: PayablesEvidence;
  history: ProcEvent[];
}

/** The PO's place in its cost centre's budget: commitments only (budget figures need expense.view on EXP-009). */
export interface PoBudgetLink {
  costCentre: CostCentreRef;
  fiscalYear: string;
  /** Open commitments of this cost centre and year that the reader may see, this PO included. */
  committedInCostCentre: Money;
  /** The budget of the cost centre and year, when the reader may open it (E.8 `expense.view`). */
  budget?: { id: string; ref: string };
}

export interface PoView extends PoSummary {
  legalEntity: PayEntityRef;
  rfq: { id: string; ref: string };
  pr: { id: string; ref: string };
  selection?: QuoteSelectionView;
  terms?: string;
  lines: PoLineView[];
  submittedByName?: string;
  submittedAt?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectedByName?: string;
  decisionNote?: string;
  issuedByName?: string;
  issuedAt?: string;
  closedByName?: string;
  closedAt?: string;
  closeReason?: string;
  cancelledByName?: string;
  cancelReason?: string;
  amendments: PoAmendmentView[];
  receipts: ReceiptSummary[];
  matches: MatchView[];
  budget: PoBudgetLink;
  history: ProcEvent[];
  actions: { edit: boolean; submit: boolean; approve: boolean; reject: boolean; issue: boolean; amend: boolean; approveAmendment: boolean; rejectAmendment: boolean; withdrawAmendment: boolean; receive: boolean; match: boolean; close: boolean; cancel: boolean };
  blocked?: 'own_order' | 'own_amendment' | 'no_permission';
}

export interface PoList {
  scope: ProcScope;
  items: PoSummary[];
  counts: Record<PoFilter, number>;
  /** Commitments by cost centre over the listed projects ("Committed — not an expense"). */
  commitments: Array<{ costCentre: CostCentreRef; committed: Money; orders: number }>;
  /** The reader may open budget vs actual (E.8 `expense.view`): commitments are shown there too. */
  budgetsVisible: boolean;
}

export interface PoInput {
  rfqId: string;
  deliverBy: string;
  terms?: string;
}

export interface PoAmendmentInput {
  reason: string;
  deliverBy?: string;
  lines: Array<{ lineId: string; quantity: string; unitPrice: string }>;
}

export interface ReceiptInput {
  receivedOn: string;
  lines: Array<{ poLineId: string; quantity: string }>;
  note?: string;
  evidence?: PayablesEvidence;
}

export interface MatchInput {
  billId: string;
  lines: Array<{ poLineId: string; quantity: string; amount: string }>;
}

/** PROC-008: receipts and the orders awaiting them, for the reader's projects. */
export interface ReceiptsPage {
  scope: ProcScope;
  receipts: ReceiptSummary[];
  /** Issued orders with something still to receive. */
  toReceive: PoSummary[];
  canReceive: boolean;
}

/** Bills the matcher may link to a PO: the same supplier and legal entity, not yet approved, not matched. */
export interface MatchOptions {
  bills: Array<{ id: string; ref: string; supplierInvoiceNo: string; state: BillState; total: Money; invoiceDate: string }>;
}

// ---- overview (PROC-001) ----------------------------------------------------------------------------

export interface ProcOverview {
  scope: ProcScope;
  requests: { draft: number; submitted: number; approvedWithoutRfq: number };
  rfqs: { open: number; awaitingSelection: number; selectedWithoutPo: number };
  orders: { draft: number; submitted: number; approved: number; issued: number; toReceive: number; pendingAmendments: number };
  /** Orders with a match needing an exception, and orders with one awaiting a second person. */
  matches: { exceptionRequired: number; exceptionPending: number };
  /** "Committed — not an expense", over the listed projects. */
  committed: Money;
  /** Work the reader may do now (their own permissions; never their own approvals). */
  mine: { approveRequests: number; approveOrders: number; approveExceptions: number; receive: number };
  recent: ProcEvent[];
}

// ---- E.8 connections -------------------------------------------------------------------------------

/** Supplier 360's procurement tab: the supplier's RFQs, quotes and POs in the reader's projects. */
export interface SupplierProcurement {
  supplierId: string;
  rfqs: Array<RfqSummary & { quoted: boolean }>;
  quotes: Array<{ id: string; ref: string; rfqId: string; rfqRef: string; total: Money; state: SupplierQuoteState; selected: boolean; quotedOn: string }>;
  orders: PoSummary[];
  /** Over the reader's projects only. */
  committed: Money;
  activity: ProcEvent[];
}

/** The bill workspace's procurement panel: the bill's live match, its PO and receipts, or none. */
export interface BillProcurement {
  billId: string;
  match: MatchView | null;
  po?: PoSummary;
  receipts: ReceiptSummary[];
}
