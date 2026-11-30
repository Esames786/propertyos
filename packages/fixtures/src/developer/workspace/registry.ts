import { DOCUMENT_LINK_TYPES, type RecordRef, type RelatedResponse, type UnifiedSearchGroup, type UnifiedSearchResponse, type WorkspaceRecordType } from '@repo/contracts';
import type { HandlerContext } from '../../handler-types';
import { DOCUMENT_PROVIDERS } from '../documents/providers';
import { canAttachTo, canViewDocuments, current, docHref, summaryOf, visibleDocs } from '../documents/views';
import { CRM_RECORD_PROVIDERS } from '../crm/records';
import { INVENTORY_RECORD_PROVIDERS } from '../inventory/records';
import { LEDGER_RECORD_PROVIDERS } from '../ledger/records';
// ---- Gate E.8 (integration candidate) ----
import { PAYABLES_RECORD_PROVIDERS } from '../payables/records';
// ---- end Gate E.8 ----
// ---- Gate E.9 (candidate) ----
import { PROCUREMENT_RECORD_PROVIDERS } from '../procurement/records';
// ---- end Gate E.9 ----
// ---- Gate E.10 (candidate) ----
import { CONSTRUCTION_RECORD_PROVIDERS } from '../construction/records';
// ---- end Gate E.10 ----
// ---- Gate E.4 (candidate) ----
import { SELLING_RECORD_PROVIDERS } from '../selling/records';
// ---- end Gate E.4 ----
import { CORE_PROVIDERS, otherSearch, resolveWith, type RecordProvider } from './records';
import { isFavourite } from './store';

/**
 * Gate E.13 record registry: every kind of record the workspace can find, keep and relate.
 * Wave 1 integration (Issue #25): E.1's opportunities and site visits, E.2's storage and E.7's ledger accounts
 * and journals are registered here, each answering through its own area's scope. Projects and units keep the
 * shell's rule (GET /access/record) and now open E.2's live PRJ-002 and INV-002 screens. No two providers own
 * the same id prefix (registry.integration.test.ts), so order never decides anything.
 */
// Gate E.8 (integration candidate): PAYABLES_RECORD_PROVIDERS (supplier, bill, payment instruction, expense, budget) before CORE_PROVIDERS.
// Gate E.10 (candidate): CONSTRUCTION_RECORD_PROVIDERS (milestone, certification, construction update) after E.8's (and E.9's).
// Gate E.4 (candidate): SELLING_RECORD_PROVIDERS (reservation) after E.8's (and E.9's and E.10's), before CORE_PROVIDERS.
export const PROVIDERS: readonly RecordProvider[] = [...DOCUMENT_PROVIDERS, ...CRM_RECORD_PROVIDERS, ...INVENTORY_RECORD_PROVIDERS, ...LEDGER_RECORD_PROVIDERS, ...PAYABLES_RECORD_PROVIDERS, ...PROCUREMENT_RECORD_PROVIDERS /* Gate E.9 (candidate) */, /* Gate E.10 (candidate) */ ...CONSTRUCTION_RECORD_PROVIDERS, /* Gate E.4 (candidate) */ ...SELLING_RECORD_PROVIDERS, ...CORE_PROVIDERS];

export const resolveRecord = (ctx: HandlerContext, id: string): RecordRef | null => resolveWith(PROVIDERS, ctx, id);

// Gate E.8 (integration candidate): supplier … budget, after the ledger's kinds.
// Gate E.10 (candidate): milestone, certification, construction_update, after E.8's kinds (and E.9's).
// Gate E.4 (candidate): reservation, after the CRM's opportunity and visit.
const TYPE_ORDER: readonly WorkspaceRecordType[] = ['document', 'lead', 'opportunity', 'visit', /* Gate E.4 (candidate) */ 'reservation', 'party', 'unit', 'project', 'storage', 'invoice', 'account', 'journal', 'supplier', 'supplier_bill', 'supplier_payment', 'expense', 'budget', 'purchase_request', 'rfq', 'purchase_order', 'goods_receipt', 'match_exception' /* Gate E.9 (candidate) */, /* Gate E.10 (candidate) */ 'milestone', 'certification', 'construction_update', 'lease', 'template', 'request', 'maintenance', 'pass', 'vehicle', 'notice', 'tenant'];
const byTypeOrder = (a: WorkspaceRecordType, b: WorkspaceRecordType) => TYPE_ORDER.indexOf(a) - TYPE_ORDER.indexOf(b);

export const PAGE_SIZE = 20;
const GROUP_SIZE = 5;

/** GLOBAL-002: every kind the reader may search, grouped; one kind at a time is paged. No hidden counts. */
export function unifiedSearch(ctx: HandlerContext, rawQuery: string, rawType: string, rawPage: number): UnifiedSearchResponse {
  const query = rawQuery.trim().slice(0, 80);
  const searchable = PROVIDERS.filter((p) => p.search && p.searchable?.(ctx));
  const types = new Set<WorkspaceRecordType>(searchable.map((p) => p.type));
  const type = (TYPE_ORDER as readonly string[]).includes(rawType) ? (rawType as WorkspaceRecordType) : 'all';
  const page = Number.isInteger(rawPage) && rawPage > 0 && rawPage < 50 ? rawPage : 1;
  if (query.length < 2) return { query, types: [...types].sort(byTypeOrder), type, page, groups: [], tooShort: true };

  const others = otherSearch(ctx, query);
  others.forEach((r) => types.add(r.type));
  const want = type === 'all' ? GROUP_SIZE + 1 : page * PAGE_SIZE + 1;
  const hits = new Map<WorkspaceRecordType, RecordRef[]>();
  const add = (r: RecordRef) => {
    const list = hits.get(r.type) ?? [];
    if (!list.some((x) => x.id === r.id)) list.push(r);
    hits.set(r.type, list);
  };
  for (const p of searchable) if (type === 'all' || p.type === type) p.search!(ctx, query, want).forEach(add);
  for (const r of others) if (type === 'all' || r.type === type) add(r);

  const groups: UnifiedSearchGroup[] = [...hits.entries()]
    .sort(([a], [b]) => byTypeOrder(a, b))
    .map(([t, list]) =>
      type === 'all'
        ? { type: t, items: list.slice(0, GROUP_SIZE), more: list.length > GROUP_SIZE }
        : { type: t, items: list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), more: list.length > page * PAGE_SIZE },
    )
    .filter((g) => g.items.length > 0);
  return { query, types: [...types].sort(byTypeOrder), type, page, groups, tooShort: false };
}

/** The record's related records, its documents (with `document.view`) and what the reader may do. */
export function relatedOf(ctx: HandlerContext, id: string): RelatedResponse | null {
  const record = resolveRecord(ctx, id);
  if (!record) return null;
  const provider = PROVIDERS.find((p) => p.owns(id));
  const documents = canViewDocuments(ctx)
    ? visibleDocs(ctx, { context: false })
        .filter((x) => x.doc.recordId === id)
        .map((x) => {
          const s = summaryOf(ctx, x);
          return { id: s.id, ref: s.ref, title: s.title, kind: s.kind, version: current(x.doc).n, expiry: s.expiry, href: docHref(s.id) };
        })
    : null;
  return {
    record,
    groups: provider?.related?.(ctx, id) ?? [],
    documents,
    canAttach: (DOCUMENT_LINK_TYPES as readonly string[]).includes(record.type) && canAttachTo(ctx, record),
    favourite: isFavourite(ctx, id),
  };
}
