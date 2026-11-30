import type { BudgetVsActual, BvaBudget, SpendCategory } from '@repo/contracts';
import { can, type HandlerContext } from '../../handler-types';
import { fiscalYearOf } from '../payables/rules';
import { payablesState } from '../payables/state';
import { entityOfProject, projectGoverned, type ScopeNeed } from '../scope';
import { developerState } from '../state';
import { committedByCategory, money, paisaOf } from './rules';
import { procurementState, type ProcurementState, type StoredMatch } from './state';

/**
 * Gate E.9 (candidate): what E.8 asks of procurement, kept apart so E.8's modules import only this (no import
 * cycle: it reads the stored sections and E.0's scope, never procurement's or E.8's views).
 *
 * - `matchHoldsBill`: a supplier bill matched to a purchase order with a difference and no approved exception
 *   cannot be approved (owner decision E-31, zero tolerance, fail closed). This is a fact of the bill, not of
 *   the reader: it holds for every approver, whatever their procurement access.
 * - `commitmentsFor`: "Committed — not an expense" for budget vs actual, by spend category, only for a reader
 *   who may see the cost centre's purchase orders (`procurement.view` over its project); null otherwise, so
 *   nothing about an order reaches a reader who may not see orders (the conservative rule E.8 applies to bills).
 */

const PROC_VIEW: ScopeNeed = { module: 'procurement', permission: 'procurement.view' };

const holdOf = (st: ProcurementState, m: StoredMatch) => {
  if (m.removed || m.result !== 'mismatch') return false;
  const x = m.exceptionId ? st.exceptions.find((e) => e.id === m.exceptionId) : undefined;
  return x?.state !== 'approved';
};

/** The bill is matched (live) to an order with a difference that no second person has approved. */
export function matchHoldsBill(ctx: Pick<HandlerContext, 'access' | 'data' | 'demo'>, billId: string): boolean {
  if (!developerState(ctx)) return false;
  const st = procurementState(ctx);
  return st.orders.some((o) => o.matches.some((m) => m.billId === billId && holdOf(st, m)));
}

/**
 * Open commitments of a cost centre in a fiscal year, by spend category, over the orders the reader may see;
 * null when the reader may not see the cost centre's orders (then nothing is shown or counted).
 */
export function commitmentsFor(ctx: HandlerContext, costCentreId: string, fiscalYear: string): Map<SpendCategory, bigint> | null {
  const dev = developerState(ctx);
  if (!dev || !can(ctx, 'procurement.view', 'history_read')) return null;
  const cc = dev.costCentres.find((c) => c.id === costCentreId);
  if (!cc) return null;
  // An entity-level cost centre (head office, sales) has no project, so no order: nothing is committed there.
  if (!cc.projectId) return new Map();
  if (!projectGoverned(ctx, [cc.projectId], PROC_VIEW)) return null;
  const st = procurementState(ctx);
  const bills = payablesState(ctx).bills;
  const approvedBilled = (m: StoredMatch, lineId: string) => (!m.removed && bills.find((b) => b.id === m.billId)?.state === 'approved' ? m.lines.filter((l) => l.poLineId === lineId).reduce((s, l) => s + paisaOf(l.amount), 0n) : 0n);
  const orders = st.orders.filter((o) => o.costCentreId === costCentreId && fiscalYearOf(o.orderDate) === fiscalYear && entityOfProject(ctx, o.projectId) === o.legalEntityId && o.projectId === cc.projectId);
  return committedByCategory(orders.map((o) => ({ state: o.state, lines: o.lines.map((l) => ({ category: l.category, quantity: l.quantity, unitPrice: l.unitPrice, approvedBilled: o.matches.reduce((s, m) => s + approvedBilled(m, l.id), 0n) })) })));
}

/**
 * E.8's budget vs actual with commitments added ("Committed — not an expense"), budget by budget, only where the
 * reader may see the cost centre's orders (`commitmentsFor`). A committed category the budget does not name gets
 * its own row (budget 0), as E.8 does for unbudgeted spend; a commitment never reduces "remaining" (it is not an
 * actual). Readers who may see no orders get E.8's answer unchanged (`commitments: 'planned'`).
 */
export function withCommitments(ctx: HandlerContext, r: BudgetVsActual): BudgetVsActual {
  const zero = money(0n);
  const budgets = r.budgets.map((b): BvaBudget => {
    const committed = commitmentsFor(ctx, b.costCentre.id, b.year);
    if (!committed) return b;
    const named = new Set(b.rows.map((x) => x.category));
    const extra = [...committed.keys()].filter((c) => !named.has(c)).map((category) => ({ category, budget: zero, actualPosted: zero, approvedNotPosted: zero, remaining: zero }));
    const rows = [...b.rows, ...extra].map((x) => ({ ...x, committed: money(committed.get(x.category) ?? 0n) }));
    return { ...b, rows, commitmentsIncluded: true, committedTotal: money([...committed.values()].reduce((s, v) => s + v, 0n)) };
  });
  const included = budgets.some((b) => b.commitmentsIncluded);
  const everyIncluded = budgets.length > 0 && budgets.every((b) => b.commitmentsIncluded);
  return {
    ...r,
    budgets,
    commitments: included ? 'included' : r.commitments,
    ...(r.entityTotals && everyIncluded ? { entityCommitted: money(budgets.reduce((s, b) => s + paisaOf(b.committedTotal!.amount), 0n)) } : {}),
  };
}
