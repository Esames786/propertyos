import type { MatchLineIssue, PoState, PrState, SpendCategory } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import vectors from './procurement.vectors.json';
import { amountText, can, committedByCategory, committedOf, documentTotal, lineValue, lowestOf, matchLine, matchResult, milliOf, paisaOf, PO_FROM, PR_FROM, qtyText, receiptProblems, receiptProgress } from './rules';

/** Gate E.9 (candidate) golden vectors: the pure rules behind procurement (`rules.ts`). */
const m = (s: string) => milliOf(s)!;

describe('procurement.vectors.json: exact quantities and money', () => {
  it('quantities are integer thousandths, never floats; anything else is refused', () => {
    for (const v of vectors.quantities) {
      expect(milliOf(v.text)?.toString(), v.text).toBe(v.milli);
      expect(qtyText(milliOf(v.text)!), v.text).toBe(v.normal);
    }
    for (const t of vectors.invalidQuantities) expect(milliOf(t), JSON.stringify(t)).toBeNull();
  });

  it('a line is quantity × unit price, rounded half-up to the paisa', () => {
    for (const v of vectors.rounding) expect(amountText(lineValue(m(v.quantity), paisaOf(v.unitPrice))), v.name).toBe(v.total);
  });

  it('a document total is the sum of its rounded lines', () => {
    for (const v of vectors.documents) expect(amountText(documentTotal(v.lines)), v.name).toBe(v.total);
  });
});

describe('procurement.vectors.json: receipts never exceed the order', () => {
  it('each receipt line fits what remains to receive', () => {
    for (const v of vectors.receipts) {
      const r = receiptProblems([{ lineId: 'l1', ordered: m(v.ordered), received: m(v.received), requested: milliOf(v.requested) ?? 0n }]);
      expect(r[0]?.problem ?? null, v.name).toBe(v.refused);
      if (r[0]) expect(qtyText(r[0].remaining), v.name).toBe(v.remaining);
    }
  });

  it('two receipts decided on the same state: one wins, the other is refused', () => {
    const c = vectors.concurrentReceipts;
    let received = 0n;
    const results = [c.first, c.second].map((q) => {
      const refused = receiptProblems([{ lineId: 'l1', ordered: m(c.ordered), received, requested: m(q) }]);
      if (refused.length) return refused[0]!.problem;
      received += m(q);
      return 'accepted';
    });
    expect(results).toEqual(c.results);
  });

  it('receipt progress: none, part or complete', () => {
    for (const v of vectors.progress) expect(receiptProgress(v.lines.map((l) => ({ ordered: m(l.ordered), received: m(l.received) })))).toBe(v.progress);
  });
});

describe('procurement.vectors.json: the three-way match, zero tolerance (E-31)', () => {
  it('each billed line against the ordered price and what was received and not yet billed', () => {
    for (const v of vectors.match) {
      const r = matchLine({ unitPrice: paisaOf(v.unitPrice), received: m(v.received), billedElsewhere: m(v.billedElsewhere), billedQty: m(v.billedQty), billedAmount: paisaOf(v.billedAmount) });
      expect({ available: qtyText(r.available), expected: amountText(r.expected), variance: amountText(r.variance), issues: r.issues }, v.name).toEqual({ available: v.available, expected: v.expected, variance: v.variance, issues: v.issues });
    }
  });

  it('a match is matched only when no line differs', () => {
    for (const v of vectors.matchResults) expect(matchResult(v.issues.map((issues) => ({ issues: issues as MatchLineIssue[] })))).toBe(v.result);
  });
});

describe('procurement.vectors.json: commitments ("Committed — not an expense")', () => {
  const lines = (ls: Array<{ category: string; quantity: string; unitPrice: string; approvedBilled: string }>) => ls.map((l) => ({ category: l.category as SpendCategory, quantity: l.quantity, unitPrice: l.unitPrice, approvedBilled: paisaOf(l.approvedBilled) }));
  it('an approved or issued order commits its ordered value less approved bills; nothing else commits', () => {
    for (const v of vectors.commitments) expect(committedOf(v.state as PoState, lines(v.lines)).map((x) => amountText(x.committed)), v.name).toEqual(v.committed);
  });

  it('summed by spend category for budget vs actual', () => {
    const c = vectors.commitmentsByCategory;
    const r = committedByCategory(c.orders.map((o) => ({ state: o.state as PoState, lines: lines(o.lines) })));
    expect(Object.fromEntries([...r.entries()].map(([k, v]) => [k, amountText(v)]))).toEqual(c.byCategory);
  });
});

describe('procurement.vectors.json: quotes and transitions', () => {
  it('the lowest live total is informational only (ties are all lowest)', () => {
    for (const v of vectors.lowest) expect(lowestOf(v.quotes.map((q) => ({ id: q.id, total: paisaOf(q.total), live: q.live }))), v.name).toEqual(v.lowest);
  });

  it('each action starts only from its states; an approved or issued order is never edited', () => {
    for (const v of vectors.transitions.pr) expect(can(PR_FROM, v.action as keyof typeof PR_FROM, v.from as PrState), `pr ${v.action} from ${v.from}`).toBe(v.allowed);
    for (const v of vectors.transitions.po) expect(can(PO_FROM, v.action as keyof typeof PO_FROM, v.from as PoState), `po ${v.action} from ${v.from}`).toBe(v.allowed);
  });
});
