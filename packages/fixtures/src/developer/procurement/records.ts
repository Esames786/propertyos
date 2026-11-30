import type { ActivityGroup, ActivityItem, ModuleKey, RecordRef, RelatedGroup, TaskItem, TaskKind, TaskUrgency, WorkspaceRecordType } from '@repo/contracts';
import { can, matches, type HandlerContext } from '../../handler-types';
import { resolvePayable } from '../payables/records';
import { payablesState } from '../payables/state';
import { developerState } from '../state';
import type { RecordProvider } from '../workspace/records';
import { procurementState, type StoredEvent, type StoredException, type StoredPo, type StoredPr, type StoredReceipt, type StoredRfq } from './state';
import { billSeen, inScope, MTE_APPROVE, ownPo, ownPr, pendingAmendment, PO_APPROVE, PR_APPROVE, projectOrderHistory, projectRef, RECEIVE, toReceive, type Qx } from './views';

/**
 * Gate E.9 (candidate): procurement records in E.13's record registry, so unified search, related records,
 * favourites, recent records, tasks and projected activity reach them.
 *
 * Eligible kinds (each opens a record screen at `?record=<id>`):
 *   purchase_request (`prq_`, PROC-003) · rfq (`rfq_`, PROC-005 comparison) · purchase_order (`pco_`, PROC-007) ·
 *   goods_receipt (`grn_`, PROC-008) · match_exception (`mte_`, PROC-007's match tab).
 * Not registered: supplier quotes (`sqt_`). A quote has no record address of its own: it lives on its RFQ's
 * comparison page, which is the record to keep or find.
 *
 * Every answer uses E.9's own record rule (E.0's canonical scope, `views.ts` `inScope`: the reader's grant over
 * the record's project, the record of that project's entity). `resolve` returns null for an id never issued
 * and for one the reader may not open alike (no oracle); it is worked out per request, so a revoked grant or a
 * narrowed scope hides every search hit, favourite, recent record, task and activity entry at once. A
 * reference names the record's own facts only (reference, title or supplier name, state) and never an amount;
 * a match exception names nothing of its bill.
 */

const READ: HandlerContext['suspension'] = 'history_read';

function qxOf(ctx: HandlerContext, suspension: HandlerContext['suspension'] = READ): Qx | null {
  const dev = developerState(ctx);
  return dev ? { ctx: { ...ctx, suspension }, st: procurementState(ctx), dev, pay: payablesState(ctx) } : null;
}

export const PROC_HREF = {
  request: (id: string) => `/backoffice/proc/purchase-request-workspace?record=${id}`,
  rfq: (id: string) => `/backoffice/proc/supplier-quotation-comparison?record=${id}`,
  order: (id: string, tab?: string) => `/backoffice/proc/purchase-order-workspace?record=${id}${tab ? `&tab=${tab}` : ''}`,
  receipt: (id: string) => `/backoffice/proc/goods-service-receipt?record=${id}`,
};

const supplierName = (q: Qx, id: string) => q.pay.suppliers.find((s) => s.id === id)?.name ?? '';
const project = (q: Qx, id: string) => (q.ctx.data.projects.some((p) => p.id === id) ? { project: projectRef(q, id) } : {});

function prRef(q: Qx, r: StoredPr): RecordRef {
  return { type: 'purchase_request', id: r.id, ref: r.ref, title: r.title, subtitleKey: `procurement:prState.${r.state}`, href: PROC_HREF.request(r.id), module: 'procurement', ...project(q, r.projectId), favouritable: true };
}
function rfqRef(q: Qx, r: StoredRfq): RecordRef {
  return { type: 'rfq', id: r.id, ref: r.ref, title: r.title, subtitleKey: `procurement:rfqState.${r.state}`, href: PROC_HREF.rfq(r.id), module: 'procurement', ...project(q, r.projectId), favouritable: true };
}
function poRef(q: Qx, o: StoredPo): RecordRef {
  return { type: 'purchase_order', id: o.id, ref: o.ref, title: supplierName(q, o.supplierId), subtitleKey: `procurement:poState.${o.state}`, href: PROC_HREF.order(o.id), module: 'procurement', ...project(q, o.projectId), favouritable: true };
}
function receiptRef(q: Qx, r: StoredReceipt): RecordRef {
  const po = q.st.orders.find((o) => o.id === r.poId);
  return { type: 'goods_receipt', id: r.id, ref: r.ref, title: po ? supplierName(q, po.supplierId) : '', subtitle: projectRef(q, r.projectId).name, href: PROC_HREF.receipt(r.id), module: 'procurement', ...project(q, r.projectId), favouritable: true };
}
function exceptionRef(q: Qx, e: StoredException): RecordRef {
  const po = q.st.orders.find((o) => o.id === e.poId);
  return { type: 'match_exception', id: e.id, ref: e.ref, title: po?.ref ?? '', subtitleKey: `procurement:exceptionState.${e.state}`, href: PROC_HREF.order(e.poId, 'match'), module: 'procurement', ...project(q, e.projectId), favouritable: true };
}

type Kind = 'purchase_request' | 'rfq' | 'purchase_order' | 'goods_receipt' | 'match_exception';
const PREFIX: Record<Kind, string> = { purchase_request: 'prq_', rfq: 'rfq_', purchase_order: 'pco_', goods_receipt: 'grn_', match_exception: 'mte_' };
const kindOf = (id: string): Kind | undefined => (Object.keys(PREFIX) as Kind[]).find((k) => id.startsWith(PREFIX[k]));

/** A match exception names a bill: only a reader who may see that bill may open it as a record. */
const exceptionOpen = (q: Qx, e: StoredException) => inScope(q, e) && billSeen(q, e.billId);

/** One record, as the reader may see it, or null (never issued and hidden answer alike). */
function resolveIn(q: Qx, kind: Kind, id: string): RecordRef | null {
  if (kind === 'purchase_request') {
    const r = q.st.requests.find((x) => x.id === id && inScope(q, x));
    return r ? prRef(q, r) : null;
  }
  if (kind === 'rfq') {
    const r = q.st.rfqs.find((x) => x.id === id && inScope(q, x));
    return r ? rfqRef(q, r) : null;
  }
  if (kind === 'purchase_order') {
    const o = q.st.orders.find((x) => x.id === id && inScope(q, x));
    return o ? poRef(q, o) : null;
  }
  if (kind === 'goods_receipt') {
    const r = q.st.receipts.find((x) => x.id === id && inScope(q, x));
    return r ? receiptRef(q, r) : null;
  }
  const e = q.st.exceptions.find((x) => x.id === id && exceptionOpen(q, x));
  return e ? exceptionRef(q, e) : null;
}

const reads = (ctx: HandlerContext) => can(ctx, 'procurement.view', READ);

/** A procurement record for the reader (the registry's answer for these prefixes), or null. */
export function resolveProcurement(ctx: HandlerContext, id: string): RecordRef | null {
  const kind = kindOf(id);
  const q = kind && reads(ctx) ? qxOf(ctx) : null;
  return kind && q ? resolveIn(q, kind, id) : null;
}

// ---- related records -------------------------------------------------------------------------------

const RELATED_LIMIT = 5;
const group = (type: WorkspaceRecordType, relation: string, refs: ReadonlyArray<RecordRef | null>): RelatedGroup[] => {
  const items = refs.filter((r): r is RecordRef => !!r);
  return items.length ? [{ type, relationKey: `workspace:hub.related.rel.${relation}`, items: items.slice(0, RELATED_LIMIT), more: items.length > RELATED_LIMIT }] : [];
};

/** The E.8 records a procurement record touches (a supplier, a bill), each re-resolved for the reader by E.8's own rule. */
const resolveOther = resolvePayable;

function relatedOf(ctx: HandlerContext, id: string): RelatedGroup[] {
  const kind = kindOf(id);
  const q = kind && reads(ctx) ? qxOf(ctx) : null;
  if (!kind || !q || !resolveIn(q, kind, id)) return [];
  const supplier = (sid: string) => group('supplier', 'supplier', [resolveOther(ctx, sid)]);
  if (kind === 'purchase_request') {
    const r = q.st.requests.find((x) => x.id === id)!;
    return group('rfq', 'rfq', [r.rfqId ? resolveIn(q, 'rfq', r.rfqId) : null]);
  }
  if (kind === 'rfq') {
    const r = q.st.rfqs.find((x) => x.id === id)!;
    return [...group('purchase_request', 'purchaseRequest', [resolveIn(q, 'purchase_request', r.prId)]), ...group('purchase_order', 'purchaseOrder', [r.poId ? resolveIn(q, 'purchase_order', r.poId) : null]), ...group('supplier', 'suppliers', r.supplierIds.map((s) => resolveOther(ctx, s)))];
  }
  if (kind === 'purchase_order') {
    const o = q.st.orders.find((x) => x.id === id)!;
    const receipts = q.st.receipts.filter((r) => r.poId === o.id).map((r) => resolveIn(q, 'goods_receipt', r.id));
    const bills = o.matches.filter((m) => !m.removed).map((m) => resolveOther(ctx, m.billId));
    return [...supplier(o.supplierId), ...group('rfq', 'rfq', [resolveIn(q, 'rfq', o.rfqId)]), ...group('goods_receipt', 'receipts', receipts), ...group('supplier_bill', 'bills', bills)];
  }
  if (kind === 'goods_receipt') {
    const r = q.st.receipts.find((x) => x.id === id)!;
    return group('purchase_order', 'purchaseOrder', [resolveIn(q, 'purchase_order', r.poId)]);
  }
  const e = q.st.exceptions.find((x) => x.id === id)!;
  return [...group('purchase_order', 'purchaseOrder', [resolveIn(q, 'purchase_order', e.poId)]), ...group('supplier_bill', 'bill', [resolveOther(ctx, e.billId)])];
}

// ---- the providers ---------------------------------------------------------------------------------

function provider(type: Kind, list: (q: Qx) => RecordRef[], terms: (q: Qx, r: RecordRef) => Array<string | undefined>): RecordProvider {
  return {
    type,
    owns: (id) => id.startsWith(PREFIX[type]),
    resolve: (ctx, id) => resolveProcurement(ctx, id),
    searchable: (ctx) => reads(ctx) && !!developerState(ctx),
    search: (ctx, query, limit) => {
      const q = reads(ctx) ? qxOf(ctx) : null;
      // Search follows the header project like every list (a view of projects).
      return q ? list(q).filter((r) => (!r.project || ctx.allowsProject(r.project.id)) && matches(query, ...terms(q, r))).slice(0, limit) : [];
    },
    related: relatedOf,
  };
}

const newest = <T extends { ref: string }>(xs: readonly T[]) => [...xs].sort((a, b) => b.ref.localeCompare(a.ref));
const find = <T extends { id: string }>(xs: readonly T[], id: string) => xs.find((x) => x.id === id)!;

export const PROCUREMENT_RECORD_PROVIDERS: readonly RecordProvider[] = [
  provider('purchase_request', (q) => newest(q.st.requests.filter((r) => inScope(q, r))).map((r) => prRef(q, r)), (q, r) => [r.ref, r.title, ...find(q.st.requests, r.id).lines.map((l) => l.description)]),
  provider('rfq', (q) => newest(q.st.rfqs.filter((r) => inScope(q, r))).map((r) => rfqRef(q, r)), (q, r) => [r.ref, r.title, ...find(q.st.rfqs, r.id).supplierIds.map((s) => supplierName(q, s))]),
  provider('purchase_order', (q) => newest(q.st.orders.filter((o) => inScope(q, o))).map((o) => poRef(q, o)), (q, r) => [r.ref, r.title, ...find(q.st.orders, r.id).lines.map((l) => l.description)]),
  provider('goods_receipt', (q) => newest(q.st.receipts.filter((x) => inScope(q, x))).map((x) => receiptRef(q, x)), (q, r) => [r.ref, r.title, q.st.orders.find((o) => o.id === find(q.st.receipts, r.id).poId)?.ref]),
  provider('match_exception', (q) => newest(q.st.exceptions.filter((x) => exceptionOpen(q, x))).map((x) => exceptionRef(q, x)), (_q, r) => [r.ref, r.title]),
];

// ---- tasks (HOME-002 / HOME-004): approvals for the checker (never the maker), receipts to record --------

type Scope = 'mine' | 'team';
interface ProcurementTaskProvider {
  kind: TaskKind;
  module: ModuleKey;
  available: (ctx: HandlerContext) => boolean;
  collect: (ctx: HandlerContext, scope: Scope) => TaskItem[];
}
type UrgencyOf = (today: string, due: string | undefined) => TaskUrgency;

/**
 * Procurement work as tasks, for the people who may do it (the permission over the record's project, as the
 * endpoint asks). "Mine" is work the reader may do: never their own request, order, amendment or exception
 * (maker ≠ checker by principal, as the endpoints refuse it). The team queue lists the same work for every
 * holder in scope, with `mine: false` on one's own. `urgencyOf` is E.13's (passed in).
 */
export function procurementTaskProviders(urgencyOf: UrgencyOf): readonly ProcurementTaskProvider[] {
  const me = (ctx: HandlerContext) => ctx.persona?.principalId ?? '';
  const both = (ctx: HandlerContext) => ({ op: qxOf(ctx, 'operational'), r: qxOf(ctx) });
  return [
    {
      kind: 'pr_approval',
      module: 'procurement',
      available: (ctx) => can(ctx, 'purchase_request.approve', 'operational') && reads(ctx),
      collect: (ctx, scope) => {
        const { op, r } = both(ctx);
        if (!op || !r) return [];
        return op.st.requests.flatMap((x): TaskItem[] => {
          if (x.state !== 'submitted' || !inScope(op, x, PR_APPROVE) || !ctx.allowsProject(x.projectId)) return [];
          const mine = !ownPr(op, x);
          if (scope === 'mine' && !mine) return [];
          const record = resolveIn(r, 'purchase_request', x.id);
          if (!record) return [];
          return [{ id: `pr_approval:${x.id}`, kind: 'pr_approval', module: 'procurement', urgency: urgencyOf(ctx.at, x.neededBy), due: x.neededBy, record, actionHref: record.href, owner: { name: x.submittedByName ?? x.createdByName, mine } }];
        });
      },
    },
    {
      kind: 'po_approval',
      module: 'procurement',
      available: (ctx) => can(ctx, 'purchase_order.approve', 'operational') && reads(ctx),
      collect: (ctx, scope) => {
        const { op, r } = both(ctx);
        if (!op || !r) return [];
        return op.st.orders.flatMap((o): TaskItem[] => {
          if (!inScope(op, o, PO_APPROVE) || !ctx.allowsProject(o.projectId)) return [];
          const pending = pendingAmendment(o);
          const waiting = o.state === 'submitted' || !!pending;
          if (!waiting) return [];
          const mine = o.state === 'submitted' ? !ownPo(op, o) : pending!.preparedBy !== me(ctx);
          if (scope === 'mine' && !mine) return [];
          const record = resolveIn(r, 'purchase_order', o.id);
          if (!record) return [];
          return [{ id: `po_approval:${o.id}${pending ? `:a${pending.n}` : ''}`, kind: 'po_approval', module: 'procurement', urgency: urgencyOf(ctx.at, o.deliverBy), due: o.deliverBy, record, actionHref: record.href, owner: { name: pending ? pending.preparedByName : (o.submittedByName ?? o.createdByName), mine }, ...(pending ? { detail: { version: String(pending.n) } } : {}) }];
        });
      },
    },
    {
      kind: 'match_exception_approval',
      module: 'procurement',
      available: (ctx) => can(ctx, 'match_exception.approve', 'operational') && can(ctx, 'supplier.view', READ) && reads(ctx),
      collect: (ctx, scope) => {
        const { op, r } = both(ctx);
        if (!op || !r) return [];
        return op.st.exceptions.flatMap((e): TaskItem[] => {
          if (e.state !== 'pending' || !inScope(op, e, MTE_APPROVE) || !billSeen(r, e.billId) || !ctx.allowsProject(e.projectId)) return [];
          const mine = e.raisedBy !== me(ctx);
          if (scope === 'mine' && !mine) return [];
          const record = resolveIn(r, 'match_exception', e.id);
          if (!record) return [];
          return [{ id: `match_exception_approval:${e.id}`, kind: 'match_exception_approval', module: 'procurement', urgency: 'soon', record, actionHref: record.href, owner: { name: e.raisedByName, mine } }];
        });
      },
    },
    {
      kind: 'goods_receipt_due',
      module: 'procurement',
      available: (ctx) => can(ctx, 'goods_receipt.record', 'operational') && reads(ctx),
      collect: (ctx) => {
        const { op, r } = both(ctx);
        if (!op || !r) return [];
        return op.st.orders.flatMap((o): TaskItem[] => {
          if (!toReceive(op, o) || !inScope(op, o, RECEIVE) || !ctx.allowsProject(o.projectId)) return [];
          const record = resolveIn(r, 'purchase_order', o.id);
          if (!record) return [];
          return [{ id: `goods_receipt_due:${o.id}`, kind: 'goods_receipt_due', module: 'procurement', urgency: urgencyOf(ctx.at, o.deliverBy), due: o.deliverBy, record, actionHref: `/backoffice/proc/goods-service-receipt?order=${o.id}`, owner: null }];
        });
      },
    },
  ];
}

// ---- activity (HOME-005): each record's own history, projected by the reader's scope ------------------

interface ProcurementActivitySource {
  group: ActivityGroup;
  available: (ctx: HandlerContext) => boolean;
  collect: (ctx: HandlerContext, from: string) => ActivityItem[];
}

/**
 * Each event is listed once, on the record it is about: a request's, an RFQ's, an order's (projected: an event
 * about a bill the reader may not see keeps only its action and time) and a receipt's. A match exception's
 * events are already on its order. An entry exists only for a record the reader may open now and carries only
 * that record's values; never a note.
 */
export const PROCUREMENT_ACTIVITY_SOURCE: ProcurementActivitySource = {
  group: 'procurement',
  available: (ctx) => reads(ctx) && !!developerState(ctx),
  collect: (ctx, from) => {
    const q = qxOf(ctx);
    if (!q) return [];
    const me = ctx.persona?.principalId;
    const entries = (kind: Kind, id: string, events: ReadonlyArray<StoredEvent | (Omit<StoredEvent, 'by'> & { by?: string })>): ActivityItem[] => {
      const record = resolveIn(q, kind, id);
      if (!record || (record.project && !ctx.allowsProject(record.project.id))) return [];
      return events.flatMap((e, i): ActivityItem[] =>
        e.at.slice(0, 10) >= from ? [{ id: `proc:${id}:${i}`, at: e.at, actorName: e.byName ?? '', mine: !!me && e.by === me, group: 'procurement', messageKey: `procurement:history.${e.action}`, params: { ...((e.values as Record<string, string> | undefined) ?? {}) }, record }] : [],
      );
    };
    return [
      ...q.st.requests.flatMap((r) => entries('purchase_request', r.id, r.history)),
      ...q.st.rfqs.flatMap((r) => entries('rfq', r.id, r.history)),
      ...q.st.orders.flatMap((o) => entries('purchase_order', o.id, projectOrderHistory(q, o.history))),
      ...q.st.receipts.flatMap((r) => entries('goods_receipt', r.id, r.history)),
    ];
  },
};
