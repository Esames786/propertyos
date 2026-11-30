import { PERMISSION_MODULE, PERMISSIONS, type BillProcurement, type BillView, type BudgetVsActual, type BudgetView, type Permission, type PoList, type PoView, type PrList, type PrView, type ProcOverview, type ReceiptsPage, type RecordRef, type RfqOptions, type RfqView, type Supplier360, type SupplierProcurement, type TasksResponse, type UnifiedSearchResponse } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { ALL_PERSONAS, findPersona } from '../../people';
import { compareProjection } from '../../projection.testkit';
import { LARKSPUR_ERP_ROLES } from '../../role-templates';
import { ACCOUNTS_TWO, RIVERSIDE } from '../multientity.fixture';
import { E9_BOTH_HATS, E9_BUDGET_CONTROLLER, E9_GARDENS_OFFICER, E9_HEIGHTS_BUDGET, E9_HEIGHTS_MATCHER, E9_HEIGHTS_READER, E9_NO_SUPPLIER_READER, E9_RIVERSIDE_OFFICER, E9_SECOND_MATCHER, procWorld, refusal, SAMPLE_INVOICE, SAMPLE_NOTE, SAMPLE_QUOTE, type ProcWorld } from './proc-test-kit';
import { seedProcurement } from './state';

/**
 * Gate E.9 (candidate) API tests: plan §4.2–4.8 negatives (transport, scope, state, ids with no oracle,
 * maker ≠ checker, validation, then mutate), bound idempotency, the projection of nested history, the
 * procurement chain end to end and its E.8 connections. Every refusal leaves the whole store byte-identical.
 * The demo's business date is 26 October 2026.
 */
const E9: Permission[] = ['procurement.manage', 'purchase_request.approve', 'purchase_order.approve', 'goods_receipt.record', 'procurement.match', 'match_exception.approve'];
const E8_NEW: Permission[] = ['supplier.manage', 'supplier_bill.approve', 'supplier_payment.approve', 'expense.view', 'expense.approve', 'budget.manage', 'budget.approve'];
const NEW = ['lsp_procurement_officer', 'lsp_procurement_approver', 'lsp_storekeeper', 'lsp_invoice_matcher'];
const OFFICER = 'lsp_procurement_officer';
const APPROVER = 'lsp_procurement_approver';
const STORE = 'lsp_storekeeper';
const MATCHER = 'lsp_invoice_matcher';

async function refusedUnchanged(w: ProcWorld, p: () => Promise<unknown>) {
  const before = w.snapshot();
  const r = await refusal(p());
  expect(w.snapshot()).toBe(before);
  return r;
}

const RAVI = ['1235.00', '268000.00'];
const MARGALLA = ['1250.00', '262500.00'];

async function rfqFor(w: ProcWorld, prId = 'prq_lsp_0001', suppliers = ['sup_lsp_ravi', 'sup_lsp_margalla']) {
  await w.as(APPROVER).post(`/purchase-requests/${prId}/approve`);
  return w.as(OFFICER).post<RfqView>('/rfqs', { prId, supplierIds: suppliers, responseDue: '2026-11-02' });
}
const quoteBody = (rfq: RfqView, supplierId: string, prices: string[], over: Record<string, unknown> = {}) => ({
  supplierId,
  supplierQuoteNo: `Q-${supplierId.slice(-4)}`,
  quotedOn: '2026-10-25',
  validUntil: '2026-11-30',
  deliveryDays: 10,
  lines: rfq.lines.map((l, i) => ({ rfqLineId: l.id, unitPrice: prices[i] })),
  evidence: SAMPLE_QUOTE,
  ...over,
});
async function quotedRfq(w: ProcWorld) {
  const rfq = await rfqFor(w);
  await w.as(OFFICER).post(`/rfqs/${rfq.id}/quotes`, quoteBody(rfq, 'sup_lsp_ravi', RAVI));
  return w.post<RfqView>(`/rfqs/${rfq.id}/quotes`, quoteBody(rfq, 'sup_lsp_margalla', MARGALLA));
}
async function draftPo(w: ProcWorld) {
  const rfq = await quotedRfq(w);
  const ravi = rfq.quotes.find((q) => q.supplier.id === 'sup_lsp_ravi')!;
  await w.as(OFFICER).post(`/rfqs/${rfq.id}/select`, { quoteId: ravi.id, reason: 'Ravi delivers both items from one depot, a week earlier.' });
  return w.post<PoView>('/purchase-orders', { rfqId: rfq.id, deliverBy: '2026-11-20' });
}
async function approvedPo(w: ProcWorld) {
  const po = await draftPo(w);
  await w.as(OFFICER).post(`/purchase-orders/${po.id}/submit`);
  return w.as(APPROVER).post<PoView>(`/purchase-orders/${po.id}/approve`);
}
async function issuedPo(w: ProcWorld) {
  const po = await approvedPo(w);
  return w.as(OFFICER).post<PoView>(`/purchase-orders/${po.id}/issue`);
}
async function received(w: ProcWorld, po: PoView, qty = ['1500', '10'], key?: string) {
  return w.as(STORE).post<PoView>(`/purchase-orders/${po.id}/receipts`, { receivedOn: '2026-10-26', lines: po.lines.map((l, i) => ({ poLineId: l.id, quantity: qty[i] })), evidence: SAMPLE_NOTE }, key);
}
/** An E.8 bill of Ravi on Larkspur Heights, made and submitted by Faiza (the payables maker). */
async function raviBill(w: ProcWorld, amount: string, invoiceNo = `RCT-${Math.random().toString(36).slice(2, 7)}`) {
  const b = await w.as('lsp_accounts').post<BillView>('/supplier-bills', { legalEntityId: 'le_larkspur', supplierId: 'sup_lsp_ravi', kind: 'standard', supplierInvoiceNo: invoiceNo, invoiceDate: '2026-10-26', dueDate: '2026-11-25', lines: [{ description: 'Cement and steel, Tower C slab 6', category: 'materials', costCentreId: 'cc_heights', amount }], evidence: SAMPLE_INVOICE });
  return w.post<BillView>(`/supplier-bills/${b.id}/submit`);
}
const matchBody = (po: PoView, billId: string, lines: Array<[string, string]>) => ({ billId, lines: lines.map(([quantity, amount], i) => ({ poLineId: po.lines[i]!.id, quantity, amount })) });

describe('permissions and personas (E-06, E-07 conservative defaults)', () => {
  it('every E.9 permission is in the catalogue and maps to procurement (none falls back to core)', () => {
    for (const p of E9) {
      expect(PERMISSIONS).toContain(p);
      expect(PERMISSION_MODULE[p], p).toBe('procurement');
    }
  });

  it('no existing person gains an E.9 permission; only the four new fictional people hold them, and none of them holds an E.8 permission', () => {
    for (const p of ALL_PERSONAS) {
      const held = p.permissions.filter((x) => E9.includes(x));
      if (!NEW.includes(p.id)) expect(held, p.id).toEqual([]);
      else expect(p.permissions.filter((x) => E8_NEW.includes(x)), p.id).toEqual([]);
    }
    expect(findPersona(OFFICER)).toMatchObject({ displayName: 'Areeba Farooq', principalId: 'usr_lsp_0040', projectScope: 'all', roleId: 'procurement_officer' });
    expect(findPersona(APPROVER)).toMatchObject({ displayName: 'Danish Rafiq', principalId: 'usr_lsp_0041', projectScope: 'all', roleId: 'procurement_approver' });
    expect(findPersona(STORE)).toMatchObject({ displayName: 'Yasir Nawaz', principalId: 'usr_lsp_0042', projectScope: ['prj_heights'], roleId: 'storekeeper' });
    expect(findPersona(MATCHER)).toMatchObject({ displayName: 'Sobia Hanif', principalId: 'usr_lsp_0043', projectScope: 'all', roleId: 'invoice_matcher' });
    for (const id of NEW) {
      const p = findPersona(id)!;
      expect(p.permissions).toEqual(LARKSPUR_ERP_ROLES.find((r) => r.id === p.roleId)!.permissions);
      expect(ALL_PERSONAS.filter((x) => x.principalId === p.principalId)).toHaveLength(1);
      expect(Number(p.principalId.slice(-4))).toBeGreaterThanOrEqual(40);
      expect(Number(p.principalId.slice(-4))).toBeLessThanOrEqual(49);
    }
  });

  it('every procurement maker-checker pair is split between two people; each side has a Larkspur holder', () => {
    const pairs: Array<[Permission, Permission]> = [['procurement.manage', 'purchase_request.approve'], ['procurement.manage', 'purchase_order.approve'], ['procurement.match', 'match_exception.approve'], ['procurement.manage', 'goods_receipt.record'], ['procurement.manage', 'procurement.match']];
    for (const [maker, checker] of pairs) {
      for (const p of ALL_PERSONAS) expect(p.permissions.includes(maker) && p.permissions.includes(checker), `${maker}/${checker} ${p.id}`).toBe(false);
      expect(ALL_PERSONAS.some((p) => p.tenantId === 'tnt_larkspur' && p.permissions.includes(maker))).toBe(true);
      expect(ALL_PERSONAS.some((p) => p.tenantId === 'tnt_larkspur' && p.permissions.includes(checker))).toBe(true);
    }
  });
});

describe('the seed is bounded and evidence-based; reads store nothing', () => {
  it('four requests (drafts and awaiting approval), nothing approved, ordered, received, matched or billed', () => {
    const st = seedProcurement('tnt_larkspur', { legalEntities: [{ id: 'le_larkspur', code: 'LSP' }], numbering: [] } as never);
    expect(st.requests.map((r) => [r.id, r.state])).toEqual([['prq_lsp_0001', 'submitted'], ['prq_lsp_0002', 'submitted'], ['prq_lsp_0003', 'draft'], ['prq_lsp_0004', 'draft']]);
    expect([st.rfqs, st.orders, st.receipts, st.exceptions]).toEqual([[], [], [], []]);
    expect(seedProcurement('tnt_crescent', null).requests).toEqual([]);
  });

  it('the overview counts real records, and every read leaves the store as it was', async () => {
    const w = procWorld();
    const before = w.snapshot();
    const o = await w.as('manager').get<ProcOverview>('/procurement/overview');
    expect(o.requests).toEqual({ draft: 2, submitted: 2, approvedWithoutRfq: 0 });
    expect(o.committed).toEqual({ amount: '0.00', currency: 'PKR' });
    expect(o.mine).toEqual({ approveRequests: 0, approveOrders: 0, approveExceptions: 0, receive: 0 });
    expect((await w.as(APPROVER).get<ProcOverview>('/procurement/overview')).mine.approveRequests).toBe(2);
    await w.get('/purchase-requests');
    await w.get('/purchase-orders');
    expect(w.snapshot()).toBe(before);
    expect(w.stored()).toBeUndefined();
  });
});

describe('transport and licensing (§4.1, §4.2 step 1)', () => {
  it('another developer without procurement is refused as unlicensed; a person without the permission as missing it; practice mode changes nothing', async () => {
    const w = procWorld();
    expect((await refusedUnchanged(w, () => w.as('cb_manager').get('/purchase-requests'))).code).toBe('module_not_licensed');
    expect((await refusedUnchanged(w, () => w.as('sales').get('/purchase-requests'))).code).toBe('permission_missing');
    expect((await refusedUnchanged(w, () => w.as(STORE).post('/purchase-requests', {}))).code).toBe('permission_missing');
    expect((await refusedUnchanged(w, () => w.as(OFFICER).post('/purchase-requests/prq_lsp_0001/approve'))).code).toBe('permission_missing');
    w.practice(true);
    expect((await refusedUnchanged(w, () => w.as(OFFICER).post('/purchase-requests/prq_lsp_0003/submit'))).code).toBe('training_not_supported');
    w.practice(false);
  });

  it('a suspended organisation reads procurement but changes nothing', async () => {
    const w = procWorld();
    w.access((_p, a) => ({ ...a, tenant: { ...a.tenant, status: 'suspended' } }));
    expect((await w.as(OFFICER).get<PrList>('/purchase-requests')).items.length).toBe(4);
    expect((await refusedUnchanged(w, () => w.post('/purchase-requests/prq_lsp_0003/submit'))).status).toBe(403);
  });

  it('the existing procurement readers (Nadia, Mehwish) read but cannot raise anything', async () => {
    const w = procWorld();
    const list = await w.as('lsp_project_manager').get<PrList>('/purchase-requests');
    expect(list.canCreate).toBe(false);
    expect((await w.get<PrView>('/purchase-requests/prq_lsp_0001')).actions).toEqual({ submit: false, approve: false, reject: false, cancel: false, raiseRfq: false });
    expect((await refusedUnchanged(w, () => w.as('manager').post('/purchase-requests/prq_lsp_0003/cancel'))).code).toBe('permission_missing');
  });
});

describe('purchase requests: requester ≠ approver, validation, bound idempotency', () => {
  const good = { projectId: 'prj_heights', title: 'Scaffolding hire for Tower C', neededBy: '2026-11-15', justification: 'Facade works start in November (demo).', lines: [{ description: 'Scaffolding, steel tube, per day', category: 'site_running', uom: 'day', quantity: '30', estimatedUnitPrice: '4500' }] };

  it('every field problem is reported at once and nothing is stored', async () => {
    const w = procWorld();
    const r = await refusedUnchanged(w, () => w.as(OFFICER).post('/purchase-requests', { projectId: 'prj_heights', title: 'x', neededBy: '2026-10-01', lines: [{ description: 'ab', category: 'nope', uom: 'gallon', quantity: '1.2345', estimatedUnitPrice: '-3' }] }));
    expect(r.code).toBe('validation_failed');
    expect(Object.keys(r.errors).sort()).toEqual(['justification', 'lines.0.category', 'lines.0.description', 'lines.0.estimatedUnitPrice', 'lines.0.quantity', 'lines.0.uom', 'neededBy', 'title']);
    expect(r.errors['lines.0.quantity']![0]!.code).toBe('procurement:errors.quantity');
  });

  it('a hidden project and an invented one answer alike (404); a Gardens-only maker cannot raise for Heights', async () => {
    const w = procWorld();
    const hidden = await refusedUnchanged(w, () => w.as(E9_GARDENS_OFFICER.id).post('/purchase-requests', good));
    const unknown = await refusedUnchanged(w, () => w.as(E9_GARDENS_OFFICER.id).post('/purchase-requests', { ...good, projectId: 'prj_never_issued' }));
    expect(hidden.text).toBe(unknown.text);
    expect(hidden.status).toBe(404);
  });

  it('a create replays only the identical request; reuse is refused; a replay after the scope was lost answers 404', async () => {
    const w = procWorld();
    const a = await w.as(OFFICER).post<PrView>('/purchase-requests', good, 'k-pr-1');
    const b = await w.post<PrView>('/purchase-requests', good, 'k-pr-1');
    expect(b.id).toBe(a.id);
    expect((await w.get<PrList>('/purchase-requests')).items.filter((x) => x.title === good.title)).toHaveLength(1);
    expect((await refusedUnchanged(w, () => w.post('/purchase-requests', { ...good, title: 'Another title for reuse' }, 'k-pr-1'))).code).toBe('idempotency_key_reused');
    expect((await refusedUnchanged(w, () => w.as(E9_BOTH_HATS.id).post('/purchase-requests', good, 'k-pr-1'))).code).toBe('idempotency_key_reused');
    w.access((p, x) => (p.id === OFFICER ? { ...x, scopes: [{ type: 'project', ids: ['prj_gardens'] }] } : x));
    expect((await refusedUnchanged(w, () => w.as(OFFICER).post('/purchase-requests', good, 'k-pr-1'))).status).toBe(404);
    expect(a).toMatchObject({ state: 'draft', estimatedTotal: { amount: '135000.00' }, costCentre: { id: 'cc_heights' }, legalEntityId: 'le_larkspur' });
  });

  it('the requester never approves (even holding both permissions); the approver decides; a rejection needs a reason; a wrong state is 409', async () => {
    const w = procWorld();
    const own = await w.as(E9_BOTH_HATS.id).post<PrView>('/purchase-requests', good);
    await w.post(`/purchase-requests/${own.id}/submit`);
    expect((await w.get<PrView>(`/purchase-requests/${own.id}`)).blocked).toBe('own_request');
    expect((await refusedUnchanged(w, () => w.post(`/purchase-requests/${own.id}/approve`))).code).toBe('separation_of_duties');
    expect((await refusedUnchanged(w, () => w.as(APPROVER).post(`/purchase-requests/${own.id}/reject`, {}))).errors.reason).toBeDefined();
    const ok = await w.as(APPROVER).post<PrView>(`/purchase-requests/${own.id}/approve`);
    expect(ok).toMatchObject({ state: 'approved', decidedByName: 'Danish Rafiq' });
    expect((await refusedUnchanged(w, () => w.post(`/purchase-requests/${own.id}/approve`))).code).toBe('state_conflict');
    // Only the requester submits or cancels their own request.
    expect((await refusedUnchanged(w, () => w.as(E9_BOTH_HATS.id).post('/purchase-requests/prq_lsp_0003/submit'))).code).toBe('not_maker');
  });

  it('out of scope answers exactly like never issued, for reads and writes; the list and counts leave it out', async () => {
    const w = procWorld();
    const hidden = await refusedUnchanged(w, () => w.as(STORE).get('/purchase-requests/prq_lsp_0002'));
    const unknown = await refusedUnchanged(w, () => w.get('/purchase-requests/prq_never_issued_e9'));
    expect(hidden.text).toBe(unknown.text);
    expect((await w.get<PrList>('/purchase-requests')).items.map((x) => x.project.id)).toEqual(['prj_heights', 'prj_heights']);
    const hw = await refusedUnchanged(w, () => w.as(E9_GARDENS_OFFICER.id).post('/purchase-requests/prq_lsp_0001/cancel', { reason: 'Not needed' }));
    const uw = await refusedUnchanged(w, () => w.post('/purchase-requests/prq_never_issued_e9/cancel', { reason: 'Not needed' }));
    expect(hw.text).toBe(uw.text);
    // A project filter naming a hidden project answers like an invented one.
    const pf = await refusedUnchanged(w, () => w.as(STORE).get('/purchase-requests', { project: 'prj_gardens' }));
    const pu = await refusedUnchanged(w, () => w.as(STORE).get('/purchase-requests', { project: 'prj_never' }));
    expect(pf.text).toBe(pu.text);
    // The header project narrows the list (a view), not an id named in a request.
    expect((await w.as(OFFICER, 'prj_gardens').get<PrList>('/purchase-requests')).items.every((x) => x.project.id === 'prj_gardens')).toBe(true);
    expect((await w.as(OFFICER, 'prj_gardens').get<PrView>('/purchase-requests/prq_lsp_0001')).id).toBe('prq_lsp_0001');
  });
});

describe('RFQs: suppliers from E.8’s scoped list, one legal entity only', () => {
  it('the supplier picker lists the request entity’s suppliers; a hidden request and an invented one are the same 404', async () => {
    const w = procWorld();
    await w.as(APPROVER).post('/purchase-requests/prq_lsp_0001/approve');
    const o = await w.as(OFFICER).get<RfqOptions>('/rfqs/options', { pr: 'prq_lsp_0001' });
    expect(o.requests.map((r) => r.id)).toEqual(['prq_lsp_0001']);
    expect(o.suppliers.map((s) => s.id)).toEqual(expect.arrayContaining(['sup_lsp_ravi', 'sup_lsp_margalla']));
    expect(o.suppliers.find((s) => s.id === 'sup_lsp_ravi')!.servesProject).toBe(true);
    const hidden = await refusedUnchanged(w, () => w.as(E9_GARDENS_OFFICER.id).get('/rfqs/options', { pr: 'prq_lsp_0001' }));
    const unknown = await refusedUnchanged(w, () => w.get('/rfqs/options', { pr: 'prq_never_issued_e9' }));
    expect(hidden.text).toBe(unknown.text);
  });

  it('an RFQ needs an approved request; unknown suppliers are a field problem; another entity’s supplier is cross_entity_forbidden', async () => {
    const w = procWorld();
    expect((await refusedUnchanged(w, () => w.as(OFFICER).post('/rfqs', { prId: 'prq_lsp_0001', supplierIds: ['sup_lsp_ravi'], responseDue: '2026-11-02' }))).code).toBe('state_conflict');
    await w.as(APPROVER).post('/purchase-requests/prq_lsp_0001/approve');
    const u = await refusedUnchanged(w, () => w.as(OFFICER).post('/rfqs', { prId: 'prq_lsp_0001', supplierIds: ['sup_never_issued'], responseDue: '2026-11-02' }));
    expect(u.errors.supplierIds![0]!.code).toBe('procurement:errors.unknownSupplier');
    // A supplier of the second legal entity (made in E.8 by its accounts officer).
    const lrd = await w.as(ACCOUNTS_TWO.id).post<Supplier360>('/suppliers', { legalEntityId: 'le_lsp_two_demo', name: 'Riverside Aggregates (Demo)', category: 'materials', contactName: 'Accounts desk', phone: '+92 300 2220001', projectIds: [RIVERSIDE.id] });
    const x = await refusedUnchanged(w, () => w.as(OFFICER).post('/rfqs', { prId: 'prq_lsp_0001', supplierIds: ['sup_lsp_ravi', lrd.supplier.id], responseDue: '2026-11-02' }));
    expect(x.code).toBe('cross_entity_forbidden');
    const rfq = await w.post<RfqView>('/rfqs', { prId: 'prq_lsp_0001', supplierIds: ['sup_lsp_ravi', 'sup_lsp_margalla'], responseDue: '2026-11-02' });
    expect(rfq).toMatchObject({ state: 'open', supplierCount: 2, quoteCount: 0, project: { id: 'prj_heights' } });
    expect(rfq.lines.map((l) => l.quantity)).toEqual(['2400.000', '18.500']);
    expect((await refusedUnchanged(w, () => w.post('/rfqs', { prId: 'prq_lsp_0001', supplierIds: ['sup_lsp_ravi'], responseDue: '2026-11-02' }))).code).toBe('state_conflict');
  });

  it('the second entity’s officer sees only its own records and suppliers', async () => {
    const w = procWorld();
    const list = await w.as(E9_RIVERSIDE_OFFICER.id).get<PrList>('/purchase-requests');
    expect(list.scope.entity.id).toBe('le_lsp_two_demo');
    expect(list.items).toEqual([]);
    const hidden = await refusedUnchanged(w, () => w.get('/purchase-requests/prq_lsp_0001'));
    expect(hidden.status).toBe(404);
  });
});

describe('supplier quotes and the selection: never automatic, always with a reason (E-31)', () => {
  it('only invited suppliers, one price per line, the supplier’s document; one live quote per supplier', async () => {
    const w = procWorld();
    const rfq = await rfqFor(w);
    const bad = await refusedUnchanged(w, () => w.as(OFFICER).post(`/rfqs/${rfq.id}/quotes`, { supplierId: 'sup_lsp_indus', supplierQuoteNo: '', quotedOn: '2026-10-30', validUntil: '2026-10-01', deliveryDays: 0, lines: [] }));
    expect(Object.keys(bad.errors).sort()).toEqual(['deliveryDays', 'evidence', 'lines.0.unitPrice', 'lines.1.unitPrice', 'quotedOn', 'supplierId', 'supplierQuoteNo']);
    expect(bad.errors.supplierId![0]!.code).toBe('procurement:errors.notInvited');
    await w.post(`/rfqs/${rfq.id}/quotes`, quoteBody(rfq, 'sup_lsp_ravi', RAVI));
    expect((await refusedUnchanged(w, () => w.post(`/rfqs/${rfq.id}/quotes`, quoteBody(rfq, 'sup_lsp_ravi', MARGALLA)))).code).toBe('quote_exists');
  });

  it('the lowest total is marked, never chosen; a selection names its quote and a reason of at least ten characters', async () => {
    const w = procWorld();
    const rfq = await quotedRfq(w);
    expect(rfq.selection).toBeUndefined();
    const lowest = rfq.quotes.filter((q) => q.lowest).map((q) => q.supplier.id);
    expect(lowest).toEqual(['sup_lsp_margalla']);
    expect(rfq.quotes.map((q) => [q.supplier.id, q.total.amount])).toEqual(expect.arrayContaining([['sup_lsp_ravi', '7922000.00'], ['sup_lsp_margalla', '7856250.00']]));
    const none = await refusedUnchanged(w, () => w.as(OFFICER).post(`/rfqs/${rfq.id}/select`, { reason: 'Cheapest one, please.' }));
    expect(none.errors.quoteId![0]!.code).toBe('procurement:errors.chooseQuote');
    const short = await refusedUnchanged(w, () => w.post(`/rfqs/${rfq.id}/select`, { quoteId: rfq.quotes[0]!.id, reason: 'ok' }));
    expect(short.errors.reason).toBeDefined();
    const ravi = rfq.quotes.find((q) => q.supplier.id === 'sup_lsp_ravi')!;
    const s = await w.post<RfqView>(`/rfqs/${rfq.id}/select`, { quoteId: ravi.id, reason: 'Ravi delivers both items from one depot, a week earlier.' });
    expect(s.state).toBe('selected');
    expect(s.selection).toMatchObject({ quoteId: ravi.id, selectedIsLowest: false, byName: 'Areeba Farooq', reason: 'Ravi delivers both items from one depot, a week earlier.' });
    expect(s.history.at(-1)!.action).toBe('quote_selected_not_lowest');
  });

  it('a withdrawn or lapsed quote cannot be selected', async () => {
    const w = procWorld();
    const rfq = await rfqFor(w);
    const lapsed = await w.as(OFFICER).post<RfqView>(`/rfqs/${rfq.id}/quotes`, quoteBody(rfq, 'sup_lsp_ravi', RAVI, { quotedOn: '2026-10-10', validUntil: '2026-10-20' }));
    expect(lapsed.quotes[0]!.expired).toBe(true);
    expect(lapsed.actions.select).toBe(false);
    expect((await refusedUnchanged(w, () => w.post(`/rfqs/${rfq.id}/select`, { quoteId: lapsed.quotes[0]!.id, reason: 'Only quote we have so far.' }))).code).toBe('quote_not_selectable');
  });
});

describe('purchase orders: maker ≠ approver; immutable once approved; amendments re-approved', () => {
  it('an order is made from the selected quote’s prices; its maker never approves it, even holding both permissions', async () => {
    const w = procWorld();
    const po = await draftPo(w);
    expect(po).toMatchObject({ state: 'draft', supplier: { id: 'sup_lsp_ravi' }, total: { amount: '7922000.00' }, committed: { amount: '0.00' }, version: 1, costCentre: { id: 'cc_heights' } });
    expect(po.lines.map((l) => [l.quantity, l.unitPrice.amount, l.lineTotal.amount])).toEqual([['2400.000', '1235.00', '2964000.00'], ['18.500', '268000.00', '4958000.00']]);
    expect(po.selection?.selectedIsLowest).toBe(false);
    await w.as(OFFICER).post(`/purchase-orders/${po.id}/submit`);
    w.access((p, a) => (p.id === OFFICER ? { ...a, permissions: [...a.permissions, 'purchase_order.approve'] } : a));
    expect((await refusedUnchanged(w, () => w.as(OFFICER).post(`/purchase-orders/${po.id}/approve`))).code).toBe('separation_of_duties');
    w.access(null);
    const ok = await w.as(APPROVER).post<PoView>(`/purchase-orders/${po.id}/approve`);
    expect(ok).toMatchObject({ state: 'approved', approvedByName: 'Danish Rafiq', committed: { amount: '7922000.00' } });
  });

  it('only a draft is edited; an approved or issued order is immutable (409 po_immutable)', async () => {
    const w = procWorld();
    const po = await draftPo(w);
    const e = await w.as(OFFICER).post<PoView>(`/purchase-orders/${po.id}/edit`, { deliverBy: '2026-11-22', terms: 'Deliver to the Tower C gate (demo).' });
    expect(e).toMatchObject({ deliverBy: '2026-11-22', terms: 'Deliver to the Tower C gate (demo).' });
    await w.post(`/purchase-orders/${po.id}/submit`);
    expect((await refusedUnchanged(w, () => w.post(`/purchase-orders/${po.id}/edit`, { deliverBy: '2026-11-23' }))).code).toBe('po_immutable');
    await w.as(APPROVER).post(`/purchase-orders/${po.id}/approve`);
    expect((await refusedUnchanged(w, () => w.as(OFFICER).post(`/purchase-orders/${po.id}/edit`, { deliverBy: '2026-11-23' }))).code).toBe('po_immutable');
    await w.post(`/purchase-orders/${po.id}/issue`);
    expect((await refusedUnchanged(w, () => w.post(`/purchase-orders/${po.id}/edit`, { deliverBy: '2026-11-23' }))).code).toBe('po_immutable');
  });

  it('an amendment changes nothing until someone other than its maker approves it; it never goes below what was received', async () => {
    const w = procWorld();
    const po = await issuedPo(w);
    await received(w, po, ['1500', '10']);
    const below = await refusedUnchanged(w, () => w.as(OFFICER).post(`/purchase-orders/${po.id}/amendments`, { reason: 'Less cement needed', lines: [{ lineId: po.lines[0]!.id, quantity: '1000', unitPrice: '1235.00' }] }));
    expect(below.errors['lines.0.quantity']![0]).toMatchObject({ code: 'procurement:errors.belowReceived', params: { received: '1500.000' } });
    expect((await refusedUnchanged(w, () => w.post(`/purchase-orders/${po.id}/amendments`, { reason: 'Nothing changes here', lines: [] }))).errors.lines![0]!.code).toBe('procurement:errors.noChange');
    const a = await w.post<PoView>(`/purchase-orders/${po.id}/amendments`, { reason: 'Slab 6 redesign adds 200 bags', lines: [{ lineId: po.lines[0]!.id, quantity: '2600', unitPrice: '1235.00' }] });
    expect(a).toMatchObject({ pendingAmendment: true, version: 1, total: { amount: '7922000.00' } });
    expect(a.amendments[0]).toMatchObject({ n: 2, state: 'submitted', total: { amount: '8169000.00' } });
    expect(a.amendments[0]!.lines.map((l) => l.changed)).toEqual([true, false]);
    // Its own maker never approves it, nor can it be issued or closed meanwhile.
    expect((await refusedUnchanged(w, () => w.post(`/purchase-orders/${po.id}/close`, { reason: 'Done for now' }))).code).toBe('amendment_pending');
    w.access((p, x) => (p.id === OFFICER ? { ...x, permissions: [...x.permissions, 'purchase_order.approve'] } : x));
    expect((await refusedUnchanged(w, () => w.as(OFFICER).post(`/purchase-orders/${po.id}/amendments/2/approve`))).code).toBe('separation_of_duties');
    w.access(null);
    const ok = await w.as(APPROVER).post<PoView>(`/purchase-orders/${po.id}/amendments/2/approve`);
    expect(ok).toMatchObject({ version: 2, pendingAmendment: false, total: { amount: '8169000.00' }, committed: { amount: '8169000.00' } });
    expect(ok.lines[0]).toMatchObject({ quantity: '2600.000', received: '1500.000', remaining: '1100.000' });
  });
});

describe('receipts: never above the order, never on a closed or cancelled order', () => {
  it('a receipt needs its delivery note, a date not after today and not before the order, and lines of the order only', async () => {
    const w = procWorld();
    const po = await issuedPo(w);
    const r = await refusedUnchanged(w, () => w.as(STORE).post(`/purchase-orders/${po.id}/receipts`, { receivedOn: '2026-10-27', lines: [{ poLineId: 'pco_other_l1', quantity: '1' }] }));
    expect(r.code).toBe('validation_failed');
    expect(r.errors.evidence![0]!.code).toBe('procurement:errors.deliveryNoteRequired');
    expect(r.errors.receivedOn![0]!.code).toBe('procurement:errors.futureDate');
    expect(r.errors['lines.0.poLineId']![0]!.code).toBe('procurement:errors.unknownLine');
    const before = await refusedUnchanged(w, () => w.post(`/purchase-orders/${po.id}/receipts`, { receivedOn: '2026-10-01', lines: [{ poLineId: po.lines[0]!.id, quantity: '1' }], evidence: SAMPLE_NOTE }));
    expect(before.errors.receivedOn![0]!.code).toBe('procurement:errors.beforeOrder');
  });

  it('the storekeeper receives part of the order; over-receipt is refused per line and nothing changes', async () => {
    const w = procWorld();
    const po = await issuedPo(w);
    const r = await received(w, po, ['1500', '10']);
    expect(r.receipt).toBe('partial');
    expect(r.lines.map((l) => [l.received, l.remaining])).toEqual([['1500.000', '900.000'], ['10.000', '8.500']]);
    const over = await refusedUnchanged(w, () => received(w, po, ['900.001', '8.5']));
    expect(over.code).toBe('over_receipt');
    expect(over.errors['lines.0.quantity']![0]).toMatchObject({ code: 'procurement:errors.overReceipt', params: { remaining: '900.000' } });
    const full = await received(w, po, ['900', '8.5']);
    expect(full.receipt).toBe('complete');
    expect(full.actions.receive).toBe(false);
    expect((await refusedUnchanged(w, () => received(w, po, ['0.001', '0']))).code).toBe('over_receipt');
  });

  it('a duplicate with the same key records one receipt; two different receipts that together exceed the order: one wins', async () => {
    const w = procWorld();
    const po = await issuedPo(w);
    await received(w, po, ['600', '0'], 'k-grn-1');
    await received(w, po, ['600', '0'], 'k-grn-1');
    expect((await w.as(STORE).get<ReceiptsPage>('/goods-receipts')).receipts).toHaveLength(1);
    const results = await Promise.allSettled([received(w, po, ['1000', '0'], 'k-a'), received(w, po, ['1000', '0'], 'k-b')]);
    expect(results.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    const after = await w.get<PoView>(`/purchase-orders/${po.id}`);
    expect(after.lines[0]).toMatchObject({ received: '1600.000', remaining: '800.000' });
  });

  it('receipts need an issued order: approved, closed and cancelled orders are refused; Gardens is not the Heights storekeeper’s', async () => {
    const w = procWorld();
    const po = await approvedPo(w);
    expect((await refusedUnchanged(w, () => received(w, po))).code).toBe('po_not_receivable');
    await w.as(OFFICER).post(`/purchase-orders/${po.id}/issue`);
    await received(w, po, ['100', '0']);
    expect((await refusedUnchanged(w, () => w.as(OFFICER).post(`/purchase-orders/${po.id}/cancel`, { reason: 'Changed supplier' }))).code).toBe('po_has_receipts');
    await w.as(OFFICER).post(`/purchase-orders/${po.id}/close`, { reason: 'Rest bought elsewhere' });
    expect((await refusedUnchanged(w, () => received(w, po, ['1', '0']))).code).toBe('po_not_receivable');
    expect((await w.get<PoView>(`/purchase-orders/${po.id}`)).committed.amount).toBe('0.00');
    // A Gardens order is not in the Heights storekeeper's scope: exactly like never issued.
    const g = await refusedUnchanged(w, () => w.as(STORE).post('/purchase-orders/pco_never_issued_e9/receipts', { receivedOn: '2026-10-26', lines: [] }));
    expect(g.status).toBe(404);
  });
});

describe('the three-way match: zero tolerance (E-31); the exception by a second person; the bill’s approval held', () => {
  it('a bill that agrees with the order and the receipts is matched, and Zubair may approve it; the commitment falls by the approved bill', async () => {
    const w = procWorld();
    const po = await issuedPo(w);
    await received(w, po, ['1500', '10']);
    const bill = await raviBill(w, '4532500.00');
    const m = await w.as(MATCHER).post<PoView>(`/purchase-orders/${po.id}/matches`, matchBody(po, bill.id, [['1500', '1852500.00'], ['10', '2680000.00']]));
    expect(m.matches[0]).toMatchObject({ status: 'matched', blocksApproval: false, bill: { id: bill.id } });
    const zb = await w.as('lsp_finance_controller').get<BillView>(`/supplier-bills/${bill.id}`);
    expect(zb.procurementHold).toBeUndefined();
    expect(zb.actions.approve).toBe(true);
    await w.post(`/supplier-bills/${bill.id}/approve`);
    expect((await w.as(OFFICER).get<PoView>(`/purchase-orders/${po.id}`)).committed.amount).toBe('3389500.00');
  });

  it('a difference holds the bill: E.8 refuses its approval with nothing changed until a second person approves the exception', async () => {
    const w = procWorld();
    const po = await issuedPo(w);
    await received(w, po, ['1500', '10']);
    const bill = await raviBill(w, '4552500.00');
    const m = await w.as(MATCHER).post<PoView>(`/purchase-orders/${po.id}/matches`, matchBody(po, bill.id, [['1500', '1852500.00'], ['10', '2700000.00']]));
    expect(m.matches[0]).toMatchObject({ status: 'exception_required', blocksApproval: true });
    expect(m.matches[0]!.lines[1]).toMatchObject({ issues: ['price_differs'], variance: { amount: '20000.00' } });
    const held = await w.as('lsp_finance_controller').get<BillView>(`/supplier-bills/${bill.id}`);
    expect(held).toMatchObject({ procurementHold: 'match_exception_required', actions: { approve: false } });
    expect((await refusedUnchanged(w, () => w.post(`/supplier-bills/${bill.id}/approve`))).code).toBe('match_exception_required');
    // The matcher raises it (a reason of ten characters at least); the matcher may not approve it.
    expect((await refusedUnchanged(w, () => w.as(MATCHER).post(`/purchase-orders/${po.id}/matches/1/exception`, { reason: 'Steel' }))).errors.reason).toBeDefined();
    const raised = await w.post<PoView>(`/purchase-orders/${po.id}/matches/1/exception`, { reason: 'Supplier invoiced the November steel price; buyer agreed by phone.' });
    const ex = raised.matches[0]!.exception!;
    expect(ex).toMatchObject({ state: 'pending' });
    expect((await refusedUnchanged(w, () => w.post(`/match-exceptions/${ex.id}/approve`))).code).toBe('permission_missing');
    expect((await refusedUnchanged(w, () => w.as('lsp_finance_controller').post(`/supplier-bills/${bill.id}/approve`))).code).toBe('match_exception_required');
    const ok = await w.as(APPROVER).post<PoView>(`/match-exceptions/${ex.id}/approve`);
    expect(ok.matches[0]).toMatchObject({ status: 'exception_approved', blocksApproval: false });
    const approved = await w.as('lsp_finance_controller').post<BillView>(`/supplier-bills/${bill.id}/approve`);
    expect(approved.state).toBe('approved');
    // Approved is an obligation in E.8: nothing is paid, posted or settled by any of this.
    expect(approved).toMatchObject({ posting: 'planned', settlement: 'not_settled', money: { posted: { amount: '0.00' }, settled: { amount: '0.00' } } });
  });

  it('whoever raised an exception never approves it, even holding both permissions', async () => {
    const w = procWorld();
    const po = await issuedPo(w);
    await received(w, po, ['1500', '10']);
    const bill = await raviBill(w, '4552500.00');
    await w.as(E9_BOTH_HATS.id).post(`/purchase-orders/${po.id}/matches`, matchBody(po, bill.id, [['1500', '1852500.00'], ['10', '2700000.00']]));
    const r = await w.post<PoView>(`/purchase-orders/${po.id}/matches/1/exception`, { reason: 'Price rise agreed with the supplier.' });
    const id = r.matches[0]!.exception!.id;
    expect((await w.get<PoView>(`/purchase-orders/${po.id}`)).matches[0]!.exception!.blocked).toBe('own_exception');
    expect((await refusedUnchanged(w, () => w.post(`/match-exceptions/${id}/approve`))).code).toBe('separation_of_duties');
    expect((await w.as(APPROVER).post<PoView>(`/match-exceptions/${id}/reject`, { reason: 'Not agreed in writing' })).matches[0]!.status).toBe('exception_required');
  });

  it('a bill of another legal entity is never matched: cross_entity_forbidden, nothing changes', async () => {
    const w = procWorld();
    const po = await issuedPo(w);
    await received(w, po, ['1500', '10']);
    // The second entity's accounts officer records a supplier and a bill there (E.8); the matcher sees both entities.
    const lrd = await w.as(ACCOUNTS_TWO.id).post<Supplier360>('/suppliers', { legalEntityId: 'le_lsp_two_demo', name: 'Riverside Cement (Demo)', category: 'materials', contactName: 'Accounts desk', phone: '+92 300 2220002', projectIds: [RIVERSIDE.id] });
    const bill = await w.post<BillView>('/supplier-bills', { legalEntityId: 'le_lsp_two_demo', supplierId: lrd.supplier.id, kind: 'standard', supplierInvoiceNo: 'RVC-1', invoiceDate: '2026-10-26', dueDate: '2026-11-25', lines: [{ description: 'Cement', category: 'materials', costCentreId: 'cc_lrd_hq', amount: '1852500.00' }], evidence: SAMPLE_INVOICE });
    const r = await refusedUnchanged(w, () => w.as(MATCHER).post(`/purchase-orders/${po.id}/matches`, matchBody(po, bill.id, [['1500', '1852500.00']])));
    expect(r.code).toBe('cross_entity_forbidden');
    expect(r.errors.billId![0]!.code).toBe('procurement:errors.crossEntity');
  });

  it('billing more than was received is a difference; the bill must be the same supplier, entity and cost centre and add up exactly', async () => {
    const w = procWorld();
    const po = await issuedPo(w);
    await received(w, po, ['1000', '0']);
    const bill = await raviBill(w, '1852500.00');
    const over = await w.as(MATCHER).post<PoView>(`/purchase-orders/${po.id}/matches`, matchBody(po, bill.id, [['1500', '1852500.00']]));
    expect(over.matches[0]!.lines[0]!.issues).toEqual(['quantity_over_received']);
    // A total that does not add up is a field problem, not a match.
    const b2 = await raviBill(w, '100000.00');
    expect((await refusedUnchanged(w, () => w.as(MATCHER).post(`/purchase-orders/${po.id}/matches`, matchBody(po, b2.id, [['10', '12350.00']])))).errors.lines![0]!.code).toBe('procurement:errors.matchTotal');
    // A bill of another supplier.
    const margalla = await w.as('lsp_accounts').post<BillView>('/supplier-bills', { legalEntityId: 'le_larkspur', supplierId: 'sup_lsp_margalla', kind: 'standard', supplierInvoiceNo: 'MSW-E9-1', invoiceDate: '2026-10-26', dueDate: '2026-11-25', lines: [{ description: 'Steel', category: 'materials', costCentreId: 'cc_heights', amount: '12350.00' }] });
    expect((await refusedUnchanged(w, () => w.as(MATCHER).post(`/purchase-orders/${po.id}/matches`, matchBody(po, margalla.id, [['10', '12350.00']])))).errors.billId![0]!.code).toBe('procurement:errors.supplierDiffers');
    // A hidden or invented bill: the same problem; a bill already matched is refused.
    const u = await refusedUnchanged(w, () => w.as(MATCHER).post(`/purchase-orders/${po.id}/matches`, matchBody(po, 'sbl_never_issued', [['10', '12350.00']])));
    expect(u.errors.billId![0]!.code).toBe('procurement:errors.unknownBill');
    expect((await refusedUnchanged(w, () => w.as(MATCHER).post(`/purchase-orders/${po.id}/matches`, matchBody(po, bill.id, [['1000', '1235000.00'], ['2.5', '617500.00']])))).code).toBe('bill_already_matched');
    // A bill the matcher may not see (a Gardens bill for a Heights-only matcher) answers exactly like an invented one.
    const gardensBill = await w.as('lsp_accounts').post<BillView>('/supplier-bills', { legalEntityId: 'le_larkspur', supplierId: 'sup_lsp_ravi', kind: 'standard', supplierInvoiceNo: 'RCT-E9-HIDDEN', invoiceDate: '2026-10-26', dueDate: '2026-11-25', lines: [{ description: 'Cement for Block C', category: 'materials', costCentreId: 'cc_gardens', amount: '12350.00' }] });
    const hiddenBill = await refusedUnchanged(w, () => w.as(E9_HEIGHTS_MATCHER.id).post(`/purchase-orders/${po.id}/matches`, matchBody(po, gardensBill.id, [['10', '12350.00']])));
    const inventedBill = await refusedUnchanged(w, () => w.as(E9_HEIGHTS_MATCHER.id).post(`/purchase-orders/${po.id}/matches`, matchBody(po, 'sbl_never_issued', [['10', '12350.00']])));
    expect(hiddenBill.text).toBe(inventedBill.text);
    // Every bill line on the order's cost centre.
    const gardens = await w.as('lsp_accounts').post<BillView>('/supplier-bills', { legalEntityId: 'le_larkspur', supplierId: 'sup_lsp_ravi', kind: 'standard', supplierInvoiceNo: 'RCT-E9-G', invoiceDate: '2026-10-26', dueDate: '2026-11-25', lines: [{ description: 'Cement for Block C', category: 'materials', costCentreId: 'cc_gardens', amount: '12350.00' }] });
    expect((await refusedUnchanged(w, () => w.as(MATCHER).post(`/purchase-orders/${po.id}/matches`, matchBody(po, gardens.id, [['10', '12350.00']])))).errors.billId![0]!.code).toBe('procurement:errors.billCostCentre');
  });

  it('the match is bound idempotent; removing it frees the bill; a match is made only on an issued or closed order', async () => {
    const w = procWorld();
    const po = await issuedPo(w);
    await received(w, po, ['1500', '10']);
    const bill = await raviBill(w, '4532500.00');
    const body = matchBody(po, bill.id, [['1500', '1852500.00'], ['10', '2680000.00']]);
    await w.as(MATCHER).post(`/purchase-orders/${po.id}/matches`, body, 'k-m-1');
    const again = await w.post<PoView>(`/purchase-orders/${po.id}/matches`, body, 'k-m-1');
    expect(again.matches).toHaveLength(1);
    expect((await refusedUnchanged(w, () => w.as(E9_SECOND_MATCHER.id).post(`/purchase-orders/${po.id}/matches`, body, 'k-m-1'))).code).toBe('idempotency_key_reused');
    const removed = await w.as(MATCHER).post<PoView>(`/purchase-orders/${po.id}/matches/1/remove`, { reason: 'Bill keyed against the wrong order' });
    expect(removed.matches[0]!.status).toBe('removed');
    expect((await w.as(OFFICER).get<BillProcurement>(`/supplier-bills/${bill.id}/procurement`)).match).toBeNull();
    const draft = await draftPo(procWorld());
    expect(draft.actions.match).toBe(false);
  });
});

describe('commitments in budget vs actual: "Committed — not an expense", for readers who may see orders', () => {
  it('a budget reader with procurement.view sees open commitments by category; E.8’s readers without it see E.8’s answer unchanged', async () => {
    const w = procWorld();
    await w.as('lsp_finance_controller').post<BudgetView>('/budgets/bud_lsp_heights_fy27/versions/1/approve');
    await approvedPo(w);
    const r = await w.as(E9_BUDGET_CONTROLLER.id).get<BudgetVsActual>('/budget-vs-actual');
    expect(r.commitments).toBe('included');
    const heights = r.budgets.find((b) => b.costCentre.id === 'cc_heights')!;
    expect(heights.commitmentsIncluded).toBe(true);
    expect(heights.rows.find((x) => x.category === 'materials')).toMatchObject({ committed: { amount: '7922000.00' }, actualPosted: { amount: '0.00' }, remaining: { amount: '45000000.00' } });
    expect(heights.committedTotal).toEqual({ amount: '7922000.00', currency: 'PKR' });
    // Rehan (no procurement.view): E.8's answer, unchanged.
    const rehan = await w.as('lsp_budget_holder').get<BudgetVsActual>('/budget-vs-actual');
    expect(rehan.commitments).toBe('planned');
    expect(JSON.stringify(rehan)).not.toContain('committed');
    // A Heights-only reader of budgets and orders sees Heights commitments.
    const hb = await w.as(E9_HEIGHTS_BUDGET.id).get<BudgetVsActual>('/budget-vs-actual');
    expect(hb.budgets.map((b) => [b.costCentre.id, b.committedTotal?.amount])).toEqual([['cc_heights', '7922000.00']]);
  });

  it('the order list totals commitments by cost centre; a draft or a closed order commits nothing', async () => {
    const w = procWorld();
    const po = await approvedPo(w);
    const list = await w.as(OFFICER).get<PoList>('/purchase-orders');
    expect(list.commitments).toEqual([{ costCentre: expect.objectContaining({ id: 'cc_heights' }), committed: { amount: '7922000.00', currency: 'PKR' }, orders: 1 }]);
    await w.post(`/purchase-orders/${po.id}/issue`);
    await w.post(`/purchase-orders/${po.id}/close`, { reason: 'Supplier could not deliver' });
    expect((await w.get<PoList>('/purchase-orders')).commitments).toEqual([]);
  });
});

describe('nested-history projection: a narrow reader never sees a bill it may not see (§4.4)', () => {
  it('order history, matches, exceptions, activity and the supplier’s procurement: narrow vs full', async () => {
    const w = procWorld();
    const po = await issuedPo(w);
    await received(w, po, ['1500', '10']);
    const bill = await raviBill(w, '4552500.00', 'RCT-HIDDEN-77');
    await w.as(MATCHER).post(`/purchase-orders/${po.id}/matches`, matchBody(po, bill.id, [['1500', '1852500.00'], ['10', '2700000.00']]));
    await w.post(`/purchase-orders/${po.id}/matches/1/exception`, { reason: 'Steel at the November price, agreed by phone 4552500' });
    const read = async (persona: string) => ({
      po: await w.as(persona).get(`/purchase-orders/${po.id}`),
      match: await w.get(`/purchase-orders/${po.id}/match`),
      overview: await w.get('/procurement/overview'),
      list: await w.get('/purchase-orders'),
      activity: await w.get('/workspace/activity', { range: '30d' }),
    });
    const narrow = await read(E9_NO_SUPPLIER_READER.id);
    const full = await read(APPROVER);
    const report = compareProjection({ narrow, full, hidden: [bill.ref, 'RCT-HIDDEN-77', '4552500.00', 'November price', '2700000.00'] });
    expect(report.leaks).toEqual([]);
    expect(report.unexercised).toEqual([]);
    // The narrow reader still learns that a bill was matched (action and time), with no reference or amount.
    const n = narrow.po as PoView;
    expect(n.history.map((e) => e.action)).toContain('bill_matched_limited');
    expect(n.matches[0]).toMatchObject({ bill: null, lines: [], status: 'exception_pending' });
    expect(n.matches[0]!.exception!.reason).toBeUndefined();
    // Supplier 360's procurement for a Heights-only reader: Heights records only.
    const s = await w.as(E9_HEIGHTS_READER.id).get<SupplierProcurement>('/suppliers/sup_lsp_ravi/procurement');
    expect(s.orders.map((o) => o.id)).toEqual([po.id]);
  });
});

describe('E.13: search, records, related records, tasks for the checker (never the maker), revocation', () => {
  it('search finds the officer’s records; a Heights-only reader never finds Gardens; hidden and unknown resolve alike', async () => {
    const w = procWorld();
    const po = await approvedPo(w);
    const hits = (r: UnifiedSearchResponse) => r.groups.flatMap((g) => g.items);
    const s = await w.as(OFFICER).get<UnifiedSearchResponse>('/workspace/search', { q: 'LSP-' });
    expect(hits(s).map((h) => h.type)).toEqual(expect.arrayContaining(['purchase_request', 'rfq', 'purchase_order']));
    const st = await w.as(STORE).get<UnifiedSearchResponse>('/workspace/search', { q: 'Street lighting' });
    expect(hits(st).filter((h) => h.type === 'purchase_request')).toEqual([]);
    expect((await w.as(OFFICER).get<RecordRef>('/workspace/resolve', { id: po.id })).type).toBe('purchase_order');
    const hidden = await refusal(w.as(STORE).get('/workspace/resolve', { id: 'prq_lsp_0002' }));
    const unknown = await refusal(w.get('/workspace/resolve', { id: 'prq_never_issued_e9' }));
    expect(hidden.text).toBe(unknown.text);
    w.access((p, a) => (p.id === OFFICER ? { ...a, permissions: a.permissions.filter((x) => x !== 'procurement.view') } : a));
    expect((await refusal(w.as(OFFICER).get('/workspace/resolve', { id: po.id }))).status).toBe(404);
  });

  it('the approver’s tasks hold the requests and orders others prepared; the maker’s own are never “mine”', async () => {
    const w = procWorld();
    const t = await w.as(APPROVER).get<TasksResponse>('/workspace/tasks');
    expect(t.items.filter((i) => i.kind === 'pr_approval').map((i) => i.record?.id).sort()).toEqual(['prq_lsp_0001', 'prq_lsp_0002']);
    const own = await w.as(E9_BOTH_HATS.id).post<PrView>('/purchase-requests', { projectId: 'prj_heights', title: 'Own request for the queue', neededBy: '2026-11-15', justification: 'Testing the queue.', lines: [{ description: 'Safety helmets', category: 'site_running', uom: 'piece', quantity: '20', estimatedUnitPrice: '950' }] });
    await w.post(`/purchase-requests/${own.id}/submit`);
    const mine = await w.get<TasksResponse>('/workspace/tasks');
    expect(mine.items.some((i) => i.record?.id === own.id)).toBe(false);
    const po = await approvedPo(w);
    const store = await w.as(STORE).get<TasksResponse>('/workspace/tasks');
    expect(store.items.some((i) => i.kind === 'goods_receipt_due')).toBe(false);
    await w.as(OFFICER).post(`/purchase-orders/${po.id}/issue`);
    expect((await w.as(STORE).get<TasksResponse>('/workspace/tasks')).items.filter((i) => i.kind === 'goods_receipt_due').map((i) => i.record?.id)).toEqual([po.id]);
  });
});

describe('E.8 connections: Supplier 360 and the bill workspace', () => {
  it('Supplier 360 lists the supplier’s RFQs, quotes and orders; the bill’s panel its match, order and receipts', async () => {
    const w = procWorld();
    const po = await issuedPo(w);
    await received(w, po, ['1500', '10']);
    const s = await w.as('manager').get<SupplierProcurement>('/suppliers/sup_lsp_ravi/procurement');
    expect(s.rfqs).toHaveLength(1);
    expect(s.quotes.map((q) => [q.selected, q.total.amount])).toEqual([[true, '7922000.00']]);
    expect(s.orders.map((o) => o.id)).toEqual([po.id]);
    expect(s.committed.amount).toBe('7922000.00');
    const m = await w.as('lsp_project_manager').get<SupplierProcurement>('/suppliers/sup_lsp_margalla/procurement');
    expect(m.orders).toEqual([]);
    expect(m.quotes.map((q) => q.selected)).toEqual([false]);
    const bill = await raviBill(w, '4532500.00');
    await w.as(MATCHER).post(`/purchase-orders/${po.id}/matches`, matchBody(po, bill.id, [['1500', '1852500.00'], ['10', '2680000.00']]));
    const bp = await w.as('manager').get<BillProcurement>(`/supplier-bills/${bill.id}/procurement`);
    expect(bp.match?.status).toBe('matched');
    expect(bp.po?.id).toBe(po.id);
    expect(bp.receipts).toHaveLength(1);
    // Without supplier.view (the storekeeper) the supplier and bill endpoints are not his.
    expect((await refusal(w.as(STORE).get('/suppliers/sup_lsp_ravi/procurement'))).code).toBe('permission_missing');
    // A supplier and a bill that do not exist answer like hidden ones.
    expect((await refusal(w.as('manager').get('/suppliers/sup_never/procurement'))).status).toBe(404);
  });
});

describe('money truth: no posting, payment or settlement anywhere in procurement (E-17, E-18)', () => {
  it('no procurement route posts, pays or settles; no response calls anything paid, posted or settled', async () => {
    const w = procWorld();
    const po = await issuedPo(w);
    for (const route of ['post', 'pay', 'settle']) expect((await refusal(w.as(OFFICER).post(`/purchase-orders/${po.id}/${route}`))).status).toBe(404);
    const text = JSON.stringify([await w.get(`/purchase-orders/${po.id}`), await w.get('/purchase-orders'), await w.get('/procurement/overview')]);
    expect(text).not.toMatch(/"(paid|posted|settled)"/);
  });
});
