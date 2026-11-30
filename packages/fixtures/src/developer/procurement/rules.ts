import type { AmendmentState, MatchLineIssue, PoState, PrState, RfqState, SpendCategory } from '@repo/contracts';
import { money, paisa, sum } from '../../society/finance/model';

/**
 * Gate E.9 (candidate): the pure rules of procurement, golden-tested by `procurement.vectors.json`.
 *
 * **Exact money.** Amounts are integer paisa (bigint), reusing S.1's helpers through E.8 (`money`, `paisa`,
 * `sum`). **Exact quantities.** A quantity is decimal text with at most three places, held as integer
 * thousandths ("milli", bigint); a float is never used. **Rounding is explicit:** a line's value is
 * quantity × unit price, rounded half-up to the paisa (`lineValue`); a document's total is the sum of its
 * rounded line values (never the rounded sum of unrounded products). No tax rule exists (E.8 has none), so
 * none is applied.
 *
 * - Receipts never exceed the order: the cumulative received quantity of a line is at most its ordered
 *   quantity (`receiptProblems`); the check runs atomically in the handler, so of two receipts that together
 *   exceed it, one wins.
 * - Three-way match, zero tolerance (owner decision E-31): a billed line agrees with the order and the
 *   receipts only when its quantity is no more than what was received and not yet billed, and its amount is
 *   exactly that quantity × the ordered unit price (`matchLine`). Any difference needs a second person's
 *   exception.
 * - Commitments ("Committed — not an expense"): an approved or issued PO commits, per line, its ordered value
 *   less what approved bills matched to that line already carry (those count in E.8's "approved, not posted").
 *   Drafts, submitted, rejected, closed and cancelled orders commit nothing (`committedOf`).
 */

export { money, paisa, sum };

/** Up to seven whole digits and three decimals (the receipt and order quantities). */
export const QUANTITY = /^\d{1,7}(\.\d{1,3})?$/;
/** Accepted amount text: up to nine whole digits and two decimals (the S.1, S.3 and E.8 rule). */
export const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;
export const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = (s: string) => DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

const MILLI = 1000n;

/** A quantity's integer thousandths, or null when the text is not a quantity ("12", "12.5", "12.500"). */
export function milliOf(text: string): bigint | null {
  const v = text.trim().replace(/,/g, '');
  if (!QUANTITY.test(v)) return null;
  const [whole = '0', frac = ''] = v.split('.');
  return BigInt(whole) * MILLI + BigInt(`${frac}000`.slice(0, 3));
}

/** Integer thousandths as quantity text with three places ("250.000"). */
export function qtyText(milli: bigint): string {
  const negative = milli < 0n;
  const digits = (negative ? -milli : milli).toString().padStart(4, '0');
  return `${negative ? '-' : ''}${digits.slice(0, -3)}.${digits.slice(-3)}`;
}

/** Amount text (two places) as integer paisa. */
export const paisaOf = (amount: string): bigint => paisa({ amount, currency: 'PKR' });

/** Half-up division of a non-negative numerator (the only rounding rule here). */
export function roundHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (numerator < 0n || denominator <= 0n) throw new RangeError('roundHalfUp: non-negative numerator, positive denominator');
  return (numerator * 2n + denominator) / (denominator * 2n);
}

/** A line's value: quantity × unit price, rounded half-up to the paisa. */
export const lineValue = (qtyMilli: bigint, unitPricePaisa: bigint): bigint => roundHalfUp(qtyMilli * unitPricePaisa, MILLI);

/** A document's total: the sum of its rounded line values. */
export const documentTotal = (lines: ReadonlyArray<{ quantity: string; unitPrice: string }>): bigint => sum(lines.map((l) => lineValue(milliOf(l.quantity) ?? 0n, paisaOf(l.unitPrice))));

// ---- state transitions -------------------------------------------------------------------------

export const PR_FROM: Readonly<Record<'submit' | 'approve' | 'reject' | 'cancel' | 'raiseRfq', readonly PrState[]>> = {
  submit: ['draft'],
  approve: ['submitted'],
  reject: ['submitted'],
  cancel: ['draft', 'submitted'],
  raiseRfq: ['approved'],
};
export const RFQ_FROM: Readonly<Record<'quote' | 'withdrawQuote' | 'select' | 'createPo' | 'cancel', readonly RfqState[]>> = {
  quote: ['open'],
  withdrawQuote: ['open'],
  select: ['open'],
  createPo: ['selected'],
  cancel: ['open', 'selected'],
};
export const PO_FROM: Readonly<Record<'edit' | 'submit' | 'approve' | 'reject' | 'issue' | 'amend' | 'receive' | 'match' | 'close' | 'cancel', readonly PoState[]>> = {
  edit: ['draft'],
  submit: ['draft'],
  approve: ['submitted'],
  reject: ['submitted'],
  issue: ['approved'],
  amend: ['approved', 'issued'],
  receive: ['issued'],
  match: ['issued', 'closed'],
  close: ['issued'],
  cancel: ['draft', 'submitted', 'rejected', 'approved', 'issued'],
};
export const AMENDMENT_FROM: Readonly<Record<'approve' | 'reject' | 'withdraw', readonly AmendmentState[]>> = {
  approve: ['submitted'],
  reject: ['submitted'],
  withdraw: ['submitted'],
};

export const can = <A extends string, S extends string>(table: Readonly<Record<A, readonly S[]>>, action: A, state: S) => table[action].includes(state);

/** Orders that commit money (a live commitment) and orders a receipt may be recorded against. */
export const COMMITTING: readonly PoState[] = ['approved', 'issued'];

// ---- receipts ----------------------------------------------------------------------------------

export interface ReceiptLineCheck {
  lineId: string;
  ordered: bigint;
  /** Already received on the line (every earlier receipt). */
  received: bigint;
  /** This receipt's quantity. */
  requested: bigint;
}

/**
 * The lines a receipt may not record: a quantity must be positive and at most what remains to receive
 * (ordered − received). Returns each refused line with what remains (empty = the receipt fits).
 */
export type ReceiptProblem = { lineId: string; problem: 'not_positive' | 'over_receipt'; remaining: bigint };
export function receiptProblems(lines: readonly ReceiptLineCheck[]): ReceiptProblem[] {
  return lines.flatMap((l): ReceiptProblem[] => {
    const remaining = l.ordered - l.received > 0n ? l.ordered - l.received : 0n;
    if (l.requested <= 0n) return [{ lineId: l.lineId, problem: 'not_positive', remaining }];
    if (l.requested > remaining) return [{ lineId: l.lineId, problem: 'over_receipt', remaining }];
    return [];
  });
}

/** How far an order is received: nothing, part, or every line in full. */
export function receiptProgress(lines: ReadonlyArray<{ ordered: bigint; received: bigint }>): 'none' | 'partial' | 'complete' {
  if (lines.every((l) => l.received === 0n)) return 'none';
  return lines.every((l) => l.received >= l.ordered) ? 'complete' : 'partial';
}

// ---- three-way match ---------------------------------------------------------------------------

export interface MatchLineInput {
  /** The order line's unit price (paisa). */
  unitPrice: bigint;
  /** Received on the line (every receipt). */
  received: bigint;
  /** Quantity of the line already on other live matches (bills not cancelled or rejected). */
  billedElsewhere: bigint;
  /** The bill's quantity and amount for the line. */
  billedQty: bigint;
  billedAmount: bigint;
}

export interface MatchLineResult {
  available: bigint;
  expected: bigint;
  variance: bigint;
  issues: MatchLineIssue[];
}

/** One billed line against its order line and receipts, with zero tolerance (E-31). */
export function matchLine(l: MatchLineInput): MatchLineResult {
  const available = l.received - l.billedElsewhere > 0n ? l.received - l.billedElsewhere : 0n;
  const expected = lineValue(l.billedQty, l.unitPrice);
  const issues: MatchLineIssue[] = [];
  if (l.billedQty > available) issues.push('quantity_over_received');
  if (l.billedAmount !== expected) issues.push('price_differs');
  return { available, expected, variance: l.billedAmount - expected, issues };
}

/** A whole match: `matched` only when no line differs. */
export const matchResult = (lines: ReadonlyArray<{ issues: readonly MatchLineIssue[] }>): 'matched' | 'mismatch' => (lines.every((l) => l.issues.length === 0) ? 'matched' : 'mismatch');

// ---- commitments ---------------------------------------------------------------------------------

export interface CommitmentLine {
  category: SpendCategory;
  quantity: string;
  unitPrice: string;
  /** Amounts of approved bills matched to this line (E.8 approval; never a payment). */
  approvedBilled: bigint;
}

/** One order's commitment per line (0 unless approved or issued; never below zero). */
export function committedOf(state: PoState, lines: readonly CommitmentLine[]): Array<{ category: SpendCategory; committed: bigint }> {
  const live = COMMITTING.includes(state);
  return lines.map((l) => {
    const ordered = lineValue(milliOf(l.quantity) ?? 0n, paisaOf(l.unitPrice));
    const left = ordered - l.approvedBilled;
    return { category: l.category, committed: live && left > 0n ? left : 0n };
  });
}

/** Commitments summed by spend category (the budget-vs-actual column). */
export function committedByCategory(orders: ReadonlyArray<{ state: PoState; lines: readonly CommitmentLine[] }>): Map<SpendCategory, bigint> {
  const m = new Map<SpendCategory, bigint>();
  for (const o of orders) for (const l of committedOf(o.state, o.lines)) if (l.committed > 0n) m.set(l.category, (m.get(l.category) ?? 0n) + l.committed);
  return m;
}

// ---- quotes --------------------------------------------------------------------------------------

/** The ids of the lowest live totals (ties are all lowest). Informational: a selection is never made from it. */
export function lowestOf(quotes: ReadonlyArray<{ id: string; total: bigint; live: boolean }>): string[] {
  const live = quotes.filter((q) => q.live);
  if (!live.length) return [];
  const min = live.reduce((m, q) => (q.total < m ? q.total : m), live[0]!.total);
  return live.filter((q) => q.total === min).map((q) => q.id);
}

/** Text of a money amount (two places). */
export const amountText = (p: bigint) => money(p).amount;
