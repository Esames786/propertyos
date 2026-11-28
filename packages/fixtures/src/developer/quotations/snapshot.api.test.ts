import { describe, expect, it } from 'vitest';
import type { QuotationWorksheet, UnitPricePickerItem } from '@repo/contracts';
import { DemoStore } from '../../demo-store';
import { MockTransport } from '../../mock-transport';
import { quotationWorksheet } from './snapshot';
import { InvalidPlanError } from '../pricing/calculator';

const money = { amount: '1000.01', currency: 'PKR' as const };
const unit: UnitPricePickerItem = { id: 'unt_test_quote', ref: 'LH-001', projectId: 'prj_heights', projectName: 'Heights', currentListedPrice: money };
const plan = [{ kind: 'down_payment', shareBps: 2000 }, { kind: 'instalments', shareBps: 8000, count: 3 }];

function world() {
  const data = new Map<string, string>();
  const demo = new DemoStore({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) });
  const auth = { personaId: 'manager', projectId: 'all' };
  const api = new MockTransport({ demo, getContext: () => ({ ...auth }), getMode: () => 'fast' });
  return { api, as(id: string, projectId = 'all') { auth.personaId = id; auth.projectId = projectId; return api; } };
}
const preview = (api: MockTransport, opportunityId: string, unitId: string, allocations: unknown = plan) =>
  api.request<QuotationWorksheet>({ method: 'POST', path: '/quotations/preview', body: { opportunityId, unitId, allocations } });
async function denied(p: Promise<unknown>) {
  try { await p; } catch (e) {
    const issue = (e as Error & { problem: { status: number; code: string; changed: boolean; correlationId?: string } }).problem;
    const { correlationId: _id, ...safe } = issue;
    return safe;
  }
  throw Error('Expected rejection');
}

describe('E.4 pure quotation worksheet is non-effective and exact', () => {
  it('reconciles exact PKR instalments and preserves zero lines', () => {
    const result = quotationWorksheet({ id: 'led_1', ref: 'LD-1' }, { id: 'opp_1', ref: 'OP-1' }, unit, plan);
    expect(result).toMatchObject({
      status: 'illustrative_draft', priceSource: 'fictional_seed',
      approvedPlanVersionId: null, approvedPriceVersionId: null,
      canSend: false, canAccept: false, canReserve: false, postingAllowed: false, previewOnly: true,
      totalAllocated: money,
    });
    expect(result.lines.map((r) => r.amount.amount)).toEqual(['200.00', '266.67', '266.67', '266.67']);
    const zero = quotationWorksheet({ id: 'led_1', ref: 'LD-1' }, { id: 'opp_1', ref: 'OP-1' }, unit, [
      { kind: 'down_payment', shareBps: 0 }, { kind: 'instalments', shareBps: 10000, count: 2 },
    ]);
    expect(zero.lines[0]?.amount.amount).toBe('0.00');
    expect(zero.totalAllocated.amount).toBe(money.amount);
  });
  it('never mutates caller input and returns independent snapshots', () => {
    const before = JSON.stringify({ unit, plan });
    const first = quotationWorksheet({ id: 'led_1', ref: 'LD-1' }, { id: 'opp_1', ref: 'OP-1' }, unit, plan);
    const second = quotationWorksheet({ id: 'led_1', ref: 'LD-1' }, { id: 'opp_1', ref: 'OP-1' }, unit, plan);
    first.unit.projectName = 'ALTERED';
    first.lines[0]!.amount.amount = '987.00';
    first.allocations[0]!.shareBps = 1;
    expect(second.unit.projectName).toBe('Heights');
    expect(second.allocations[0]!.shareBps).toBe(2000);
    expect(second.lines[0]!.amount.amount).toBe('200.00');
    expect(JSON.stringify({ unit, plan })).toBe(before);
  });
  it('rejects malformed rules, over-100-percent schedules, USD and negative prices', () => {
    for (const invalid of [
      [], null,
      [{ kind: 'down_payment', shareBps: 9999 }],
      [{ kind: 'down_payment', shareBps: 10001 }],
      [{ kind: 'instalments', shareBps: 10000, count: 0 }],
      [{ kind: 'balloon', shareBps: 10000, extra: 'approved' }],
    ]) expect(() => quotationWorksheet({ id: 'led_1', ref: 'LD-1' }, { id: 'opp_1', ref: 'OP-1' }, unit, invalid)).toThrow(InvalidPlanError);
    expect(() => quotationWorksheet({ id: 'led_1', ref: 'LD-1' }, { id: 'opp_1', ref: 'OP-1' }, { ...unit, currentListedPrice: { ...money, currency: 'USD' as 'PKR' } }, plan)).toThrow(InvalidPlanError);
    expect(() => quotationWorksheet({ id: 'led_1', ref: 'LD-1' }, { id: 'opp_1', ref: 'OP-1' }, { ...unit, currentListedPrice: { ...money, amount: '-1.00' } }, plan)).toThrow(InvalidPlanError);
  });
});

describe('E.4 quotation preview follows E.1 lead and E.2 unit permissions', () => {

  it('allows a direct preview before visiting opportunities list in this fresh demo session', async () => {
    const baseline = world();
    const opportunities = await baseline.api.request<{ items: Array<{ id: string; projectId: string }> }>({ method: 'GET', path: '/opportunities' });
    const units = await baseline.api.request<{ items: UnitPricePickerItem[] }>({ method: 'GET', path: '/pricing/units' });
    const opp = opportunities.items.find((o) => units.items.some((u) => u.projectId === o.projectId))!;
    const selectedUnit = units.items.find((u) => u.projectId === opp.projectId)!;
    const fresh = world(); // No preceding /opportunities request in this session.
    const result = await preview(fresh.api, opp.id, selectedUnit.id);
    expect(result).toMatchObject({ opportunity: { id: opp.id }, unit: { id: selectedUnit.id }, canSend: false, postingAllowed: false });
  });

  it('returns a non-posting worksheet for a visible lead, opportunity and project unit', async () => {
    const w = world();
    const opportunities = await w.api.request<{ items: Array<{ id: string; leadId: string; projectId: string }> }>({ method: 'GET', path: '/opportunities' });
    const units = await w.api.request<{ items: UnitPricePickerItem[] }>({ method: 'GET', path: '/pricing/units' });
    const opp = opportunities.items.find((o) => units.items.some((u) => u.projectId === o.projectId));
    expect(opp).toBeDefined();
    const selectedUnit = units.items.find((u) => u.projectId === opp!.projectId)!;
    const response = await preview(w.api, opp!.id, selectedUnit.id);
    expect(response).toMatchObject({ lead: { id: opp!.leadId }, opportunity: { id: opp!.id }, unit: { id: selectedUnit.id }, previewOnly: true, postingAllowed: false, canReserve: false });
    expect(response.totalAllocated).toEqual(selectedUnit.currentListedPrice);
    expect((await preview(w.api, opp!.id, selectedUnit.id))).toEqual(response);
  });
  it('hidden/missing opportunity and cross-project/missing unit deny alike', async () => {
    const w = world();
    const opportunities = await w.api.request<{ items: Array<{ id: string; leadId: string; projectId: string }> }>({ method: 'GET', path: '/opportunities' });
    const units = await w.api.request<{ items: UnitPricePickerItem[] }>({ method: 'GET', path: '/pricing/units' });
    const opp = opportunities.items[0]!;
    const sameProject = units.items.find((u) => u.projectId === opp.projectId)!;
    const otherProject = units.items.find((u) => u.projectId !== opp.projectId);
    if (otherProject) {
      expect(await denied(preview(w.api, opp.id, otherProject.id))).toEqual(await denied(preview(w.api, opp.id, 'unt_not_issued')));
    }
    const nonExisting = await denied(preview(w.api, 'opp_never_issued', sameProject.id));
    expect(nonExisting).toMatchObject({ status: 404, code: 'not_found', changed: false });
    const scoped = w.as('sales');
    await scoped.request({ method: 'GET', path: '/opportunities' });
    const hidden = opportunities.items.find((o) => o.projectId !== 'prj_heights');
    if (hidden) expect(await denied(preview(scoped, hidden.id, sameProject.id))).toEqual(await denied(preview(scoped, 'opp_never_issued', sameProject.id)));
  });
  it('ungranted lead readers cannot call the quotation-preview endpoint', async () => {
    const w = world();
    w.as('lsp_ledger_clerk');
    expect(await denied(preview(w.api, 'opp_never_issued', 'unt_never_issued'))).toMatchObject({ status: 403, changed: false });
  });
});
