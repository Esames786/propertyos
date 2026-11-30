import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActivityResponse, HoldList, HoldUnitDetail, HoldUnitOption, RelatedResponse, ReservationDetail, ReservationList, TasksResponse, UnifiedSearchResponse, UnitInventoryDetail } from '@repo/contracts';
import { DOC_SECTION, type DocumentsState } from '../documents/state';
import { availableIn, BOTH_SIDES, GARDENS_EXEC, LARKSPUR, minus, openLeadIn, PROOF_FILE, projectsOnly, refusal, sellWorld, type SellWorld } from './sell-test-kit';

/**
 * Gate E.4 (candidate) mock API: holds and reservations over the one hold store. Positive journeys use the new
 * fictional people (Areeba Shaikh, reservation maker; Danish Malik, override supervisor); Bilal (sales, Heights),
 * Nadia (manager, no lead.assign) and Hamza (sales manager, lead.assign) are the narrow and full readers.
 * Every negative asserts the identical 404 of an id never issued where an id is out of scope, and a byte-identical
 * store after every refusal (§4.2–4.5).
 */
const T0 = Date.parse('2026-11-08T10:00:00.000Z');
const UNIT = availableIn('prj_heights', 5);
const UNIT2 = availableIn('prj_heights', 6);
const GARDEN_UNIT = availableIn('prj_gardens', 1);
const LEAD = openLeadIn('prj_heights', 'sales', 4);
const BILALS = openLeadIn('prj_heights', 'sales', 5);
const GARDEN_LEAD = openLeadIn('prj_gardens', 'manager', 1);
const REASON = 'Customer withdrew in writing; the unit returns to the launch list';
const PROOF = { amount: '137,531', paidOn: '2026-11-08', payerRef: 'HBL TT 4471', ...PROOF_FILE };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

async function reserved(w: SellWorld = sellWorld()): Promise<{ w: SellWorld; id: string }> {
  w.assign(LEAD.id, 'lsp_sales_executive');
  await w.as('lsp_sales_executive').hold(UNIT.id, LEAD.id);
  const d = await w.get<HoldUnitDetail>(`/holds/units/${UNIT.id}`);
  const r = await w.post<ReservationDetail>(`/holds/units/${UNIT.id}/reserve`, { holdId: d.current!.holdId });
  return { w, id: r.id };
}

const NEVER = async (w: SellWorld, method: 'GET' | 'POST', path: string, body: Record<string, unknown> = {}) => (await refusal(method === 'GET' ? w.get(path) : w.post(path, body))).text;

describe('E.4 positive journey: hold → reservation → token proof → cancellation (Areeba)', () => {
  it('holds through E.2’s canonical endpoint, reserves atomically, records a proof as an E.13 document, never confirms', async () => {
    const w = sellWorld().assign(LEAD.id, 'lsp_sales_executive');
    await w.as('lsp_sales_executive').hold(UNIT.id, LEAD.id);
    const list = await w.get<HoldList>('/holds', { mine: '1' });
    expect(list.items.map((r) => [r.unit.id, r.state, r.mine, r.lead?.id, r.holderName, r.releasable])).toEqual([[UNIT.id, 'active', true, LEAD.id, 'Areeba Shaikh', true]]);
    expect(list.can).toEqual({ hold: true, override: false, reserve: true });
    expect(list.kpis).toMatchObject({ active: 1, mine: 1, converted: 0 });
    const d = await w.get<HoldUnitDetail>(`/holds/units/${UNIT.id}`);
    expect(d.actions).toEqual({ hold: false, release: true, override: false, reserve: true, extend: false });
    expect(d.blocked).toEqual({ override: 'no_permission', extend: 'decision_pending' });
    const holdId = d.current!.holdId!;
    expect(holdId).toMatch(/^hld_/);

    const r = await w.post<ReservationDetail>(`/holds/units/${UNIT.id}/reserve`, { holdId });
    expect(r).toMatchObject({ state: 'reserved', holdId, until: w.holds()[UNIT.id]!.until, quotationId: null, proofReceived: false, mine: true, createdByName: 'Areeba Shaikh' });
    expect(r.ref).toMatch(/^LSP-RSV-2026-0001$/);
    expect(r.actions).toEqual({ tokenProof: true, cancel: true, confirm: false, book: false });
    // The canonical hold is marked converted: it keeps the unit; nobody may release it (E.0's or E.2's release).
    expect(w.holds()[UNIT.id]).toMatchObject({ convertedTo: r.id });
    w.assign(BILALS.id, 'lsp_sales_manager');
    const before = w.snapshot();
    expect((await refusal(w.release(UNIT.id))).status).toBe(404);
    expect((await refusal(w.post(`/units/${UNIT.id}/release`))).status).toBe(404);
    expect(w.snapshot()).toBe(before);
    // Never a second hold or reservation on the unit (E.2 and E.0 hold endpoints).
    expect(await refusal(w.as('lsp_sales_manager').hold(UNIT.id, BILALS.id))).toMatchObject({ status: 409, code: 'unit_unavailable' });
    expect(await refusal(w.as('lsp_sales_manager').post(`/units/${UNIT.id}/hold`, { leadId: BILALS.id }))).toMatchObject({ status: 422 });
    expect(w.snapshot()).toBe(before);
    const e2 = await w.as('lsp_sales_executive').get<UnitInventoryDetail>(`/inventory/units/${UNIT.id}`);
    expect(e2.hold).toMatchObject({ source: 'live' });
    expect(e2.hold && 'releasable' in e2.hold).toBe(false);

    vi.setSystemTime(T0 + 60_000);
    const p = await w.post<ReservationDetail>(`/reservations/${r.id}/token-proof`, PROOF);
    expect(p.state).toBe('proof_received');
    expect(p.proof).toMatchObject({ state: 'awaiting_bank_evidence', amount: { amount: '137531.00', currency: 'PKR' }, paidOn: '2026-11-08', payerRef: 'HBL TT 4471', receivedByMe: true });
    expect(p.proof!.document).toMatchObject({ ref: expect.stringMatching(/^DOC-LSP-/) });
    const docs = w.demo.partition('tnt_larkspur').peekSection<DocumentsState>(DOC_SECTION)!.docs;
    expect(docs.find((x) => x.id === p.proof!.document!.id)).toMatchObject({ recordId: r.id, kind: 'other' });
    // E.13's preview opens the document through the reservation's own rule.
    expect(await w.get(`/documents/${p.proof!.document!.id}`)).toMatchObject({ record: { type: 'reservation', id: r.id } });
    // Confirmation is never available (E-12; E.6 verifies bank evidence).
    const before2 = w.snapshot();
    expect(await refusal(w.post(`/reservations/${r.id}/confirm`))).toMatchObject({ status: 409, code: 'confirmation_not_available' });
    expect(w.snapshot()).toBe(before2);

    const c = await w.post<ReservationDetail>(`/reservations/${r.id}/cancel`, { reason: 'Buyer chose another tower; nothing forfeited' });
    expect(c).toMatchObject({ state: 'cancelled', cancellation: { byMe: true, reason: 'Buyer chose another tower; nothing forfeited' } });
    expect(c.history.map((e) => e.action)).toEqual(['reserved', 'proof_received', 'cancelled']);
    expect(w.holds()[UNIT.id]).toBeUndefined();
    expect(w.history().at(-1)).toMatchObject({ id: holdId, ended: 'converted', convertedTo: r.id });
    const after = await w.get<HoldUnitDetail>(`/holds/units/${UNIT.id}`);
    expect(after.unit.available).toBe(true);
    expect(after.events.map((e) => e.action)).toEqual(['reservation_ended', 'converted', 'placed']);
  });

  it('the unit picker and the lead picker list only what the person may use', async () => {
    const w = sellWorld();
    const bilal = await w.as('sales').get<HoldUnitOption[]>('/holds/unit-options');
    expect(bilal.length).toBeGreaterThan(0);
    expect(bilal.every((o) => o.projectId === 'prj_heights')).toBe(true);
    const all = await w.as('lsp_sales_executive').get<HoldUnitOption[]>('/holds/unit-options', { q: GARDEN_UNIT.ref });
    expect(all.map((o) => o.id)).toEqual([GARDEN_UNIT.id]);
    // Danish holds no unit.hold: the picker is refused by the transport.
    expect((await refusal(w.as('lsp_sales_supervisor').get('/holds/unit-options'))).status).toBe(403);
    // A held unit leaves the picker.
    w.assign(LEAD.id, 'lsp_sales_executive');
    await w.as('lsp_sales_executive').hold(UNIT.id, LEAD.id);
    expect((await w.get<HoldUnitOption[]>('/holds/unit-options', { q: UNIT.ref })).map((o) => o.id)).toEqual([]);
  });
});

describe('E.4 the one hold store keeps its history (ids, lapsed holds, release)', () => {
  it('a hold keeps its id from placement to the history; a lapsed hold replaced by a new one is kept as expired; ids never repeat', async () => {
    const w = sellWorld().assign(LEAD.id, 'lsp_sales_executive');
    await w.as('lsp_sales_executive').hold(UNIT.id, LEAD.id);
    const first = (await w.get<HoldUnitDetail>(`/holds/units/${UNIT.id}`)).current!.holdId;
    expect(first).toBe(`hld_${UNIT.id.slice(4)}_1`);
    vi.setSystemTime(T0 + 48 * 3_600_000);
    await w.hold(UNIT.id, LEAD.id);
    expect(w.history().map((h) => [h.id, h.ended, h.endedAt])).toEqual([[first, 'expired', new Date(T0 + 48 * 3_600_000).toISOString()]]);
    const second = (await w.get<HoldUnitDetail>(`/holds/units/${UNIT.id}`)).current!.holdId;
    expect(second).toBe(`hld_${UNIT.id.slice(4)}_2`);
    await w.release(UNIT.id);
    expect(w.history().map((h) => [h.id, h.ended, h.endedBy])).toEqual([
      [first, 'expired', undefined],
      [second, 'released', 'usr_lsp_0050'],
    ]);
    const d = await w.get<HoldUnitDetail>(`/holds/units/${UNIT.id}`);
    expect(d.past.map((r) => [r.holdId, r.state])).toEqual([
      [second, 'released'],
      [first, 'expired'],
    ]);
  });
});

describe('E.4 override release (E-11): Danish, with a reason', () => {
  it('releases a colleague’s active hold with a reason; the holder sees the reason, a colleague does not', async () => {
    const w = sellWorld().assign(LEAD.id, 'lsp_sales_executive');
    await w.as('lsp_sales_executive').hold(UNIT.id, LEAD.id);
    const seen = await w.as('lsp_sales_supervisor').get<HoldUnitDetail>(`/holds/units/${UNIT.id}`);
    // He sees that it is held, until when and by whom (holdViewFor, D-INT-05 unchanged), never the lead.
    expect(seen.current).toMatchObject({ state: 'active', holderName: 'Areeba Shaikh' });
    expect(seen.current!.lead).toBeUndefined();
    expect(seen.actions.override).toBe(true);
    await w.post(`/holds/units/${UNIT.id}/override-release`, { reason: REASON });
    const holder = await w.as('lsp_sales_executive').get<HoldUnitDetail>(`/holds/units/${UNIT.id}`);
    expect(holder.events.find((e) => e.action === 'cancelled')).toMatchObject({ reason: REASON, mine: false });
    // Names stop once the hold ended (no screen names the holder of an ended hold).
    expect(holder.events.find((e) => e.action === 'cancelled')!.actorName).toBeUndefined();
    const nadia = await w.as('manager').get<HoldUnitDetail>(`/holds/units/${UNIT.id}`);
    expect(JSON.stringify(nadia)).not.toContain(REASON);
    expect(JSON.stringify(nadia)).not.toContain(LEAD.ref);
  });

  it('a converted hold is not overridden (its reservation is cancelled on its own record): like no hold', async () => {
    const { w } = await reserved();
    const before = w.snapshot();
    const r = await refusal(w.as('lsp_sales_supervisor').post(`/holds/units/${UNIT.id}/override-release`, { reason: REASON }));
    const none = await refusal(w.post(`/holds/units/${UNIT2.id}/override-release`, { reason: REASON }));
    expect(r.text).toBe(none.text);
    expect(r.status).toBe(404);
    expect(w.snapshot()).toBe(before);
  });
});

describe('E.4 conversion: only the holder, only their own visible open lead, only once', () => {
  it('a non-holder, a hidden lead, a stale hold id and a closed lead are refused; nothing changes', async () => {
    const w = sellWorld().assign(LEAD.id, 'lsp_sales_manager');
    await w.as('lsp_sales_manager').hold(UNIT.id, LEAD.id);
    const holdId = (await w.get<HoldUnitDetail>(`/holds/units/${UNIT.id}`)).current!.holdId;
    const before = w.snapshot();
    // Areeba holds reservation.manage but not this hold: the answer of a unit with no hold.
    const notHers = await refusal(w.as('lsp_sales_executive').post(`/holds/units/${UNIT.id}/reserve`, { holdId }));
    const noHold = await refusal(w.post(`/holds/units/${UNIT2.id}/reserve`, { holdId }));
    expect(notHers.status).toBe(404);
    expect(notHers.text).toBe(noHold.text);
    // Hamza holds no reservation.manage: refused by the transport.
    expect((await refusal(w.as('lsp_sales_manager').post(`/holds/units/${UNIT.id}/reserve`, { holdId }))).status).toBe(403);
    expect(w.snapshot()).toBe(before);

    const v = sellWorld().assign(LEAD.id, 'lsp_sales_executive');
    await v.as('lsp_sales_executive').hold(UNIT.id, LEAD.id);
    const current = (await v.get<HoldUnitDetail>(`/holds/units/${UNIT.id}`)).current!.holdId!;
    const snap = v.snapshot();
    expect(await refusal(v.post(`/holds/units/${UNIT.id}/reserve`, { holdId: `${current}x` }))).toMatchObject({ status: 409, code: 'hold_changed' });
    expect(await refusal(v.post(`/holds/units/${UNIT.id}/reserve`, {}))).toMatchObject({ status: 422 });
    // Reassigned away: the lead is hidden from her now, so the hold is answered like none.
    v.assign(LEAD.id, 'sales');
    const snap2 = v.snapshot();
    expect((await refusal(v.post(`/holds/units/${UNIT.id}/reserve`, { holdId: current }))).text).toBe(noHold.text);
    expect(v.snapshot()).toBe(snap2);
    v.assign(LEAD.id, 'lsp_sales_executive');
    v.demo.partition('tnt_larkspur').patchLead(LEAD.id, { status: 'lost' });
    const snap3 = v.snapshot();
    expect(await refusal(v.post(`/holds/units/${UNIT.id}/reserve`, { holdId: current }))).toMatchObject({ status: 409, code: 'lead_not_open' });
    expect(v.snapshot()).toBe(snap3);
    expect(snap).not.toBe('');
  });

  it('a hold someone else placed for her own lead is not hers to convert: the answer of a unit with no hold', async () => {
    // Hamza (lead.assign) may hold a unit for a lead he sees, including one assigned to Areeba.
    const w = sellWorld().assign(LEAD.id, 'lsp_sales_executive');
    await w.as('lsp_sales_manager').hold(UNIT.id, LEAD.id);
    const holdId = (await w.get<HoldUnitDetail>(`/holds/units/${UNIT.id}`)).current!.holdId;
    const seen = await w.as('lsp_sales_executive').get<HoldUnitDetail>(`/holds/units/${UNIT.id}`);
    expect(seen.current!.lead?.id).toBe(LEAD.id);
    expect(seen.actions.reserve).toBe(false);
    expect(seen.blocked.reserve).toBe('not_holder');
    const before = w.snapshot();
    const r = await refusal(w.post(`/holds/units/${UNIT.id}/reserve`, { holdId }));
    expect(r.text).toBe((await refusal(w.post(`/holds/units/${UNIT2.id}/reserve`, { holdId }))).text);
    expect(r.status).toBe(404);
    expect(w.snapshot()).toBe(before);
  });

  it('cross-project: a Gardens-only maker reaches no Heights unit (the 404 of an id never issued)', async () => {
    const w = sellWorld();
    const a = await NEVER(w.as(GARDENS_EXEC.id), 'POST', `/holds/units/${UNIT.id}/reserve`, { holdId: 'hld_x' });
    const b = await NEVER(w, 'POST', '/holds/units/unt_never_issued/reserve', { holdId: 'hld_x' });
    expect(a).toBe(b);
    expect(await NEVER(w, 'GET', `/holds/units/${UNIT.id}`)).toBe(await NEVER(w, 'GET', '/holds/units/unt_never_issued'));
  });

  it('a test-only person holding both sides still cannot override their own hold (maker ≠ checker by principal)', async () => {
    const w = sellWorld();
    await w.as(BOTH_SIDES.id).hold(UNIT.id, LEAD.id);
    const before = w.snapshot();
    expect(await refusal(w.post(`/holds/units/${UNIT.id}/override-release`, { reason: REASON }))).toMatchObject({ status: 403, code: 'own_hold' });
    expect(w.snapshot()).toBe(before);
  });
});

describe('E.4 privacy: assigned leads, D-INT-05 names, narrow and full readers (§4.4)', () => {
  it('a narrow reader sees held and expiry, never the lead, the customer, the reservation or a reason; the full reader does', async () => {
    const { w, id } = await reserved();
    await w.post(`/reservations/${id}/token-proof`, PROOF);
    const ref = (await w.get<ReservationDetail>(`/reservations/${id}`)).ref;
    const customer = (await w.get<ReservationDetail>(`/reservations/${id}`)).lead.name;
    const secrets = [LEAD.id, LEAD.ref, customer, ref, id, '137531'];
    const narrow = async (persona: string) => {
      w.as(persona);
      return JSON.stringify([
        await w.get('/holds', { state: 'all' }),
        await w.get(`/holds/units/${UNIT.id}`),
        await w.get('/reservations', { state: 'all' }),
        await w.get('/workspace/search', { q: 'LSP-RSV' }),
        await w.get('/workspace/activity', { range: '30d' }),
        await w.get('/workspace/queue'),
      ]);
    };
    for (const persona of ['sales', 'manager', 'lsp_sales_supervisor', 'lsp_records_clerk']) {
      const text = await narrow(persona);
      for (const s of secrets) expect(text, `${persona} ${s}`).not.toContain(s);
      // Held and its expiry stay visible (only the canonical projection's facts).
      const d = await w.get<HoldUnitDetail>(`/holds/units/${UNIT.id}`);
      expect(d.current).toMatchObject({ state: 'converted', until: w.holds()[UNIT.id]!.until });
      expect(await NEVER(w, 'GET', `/reservations/${id}`)).toBe(await NEVER(w, 'GET', '/reservations/rsv_never_issued'));
    }
    const full = await narrow('lsp_sales_manager');
    for (const s of [LEAD.ref, customer, ref]) expect(full, s).toContain(s);
    const hamza = await w.get<ReservationDetail>(`/reservations/${id}`);
    // Names follow holdViewFor (D-INT-05): the converted hold is in force, so its holder is named to this reader.
    expect(hamza.createdByName).toBe('Areeba Shaikh');
    expect(hamza.proof!.document).toMatchObject({ ref: expect.stringMatching(/^DOC-LSP-/) });
    // Nadia, once the lead is hers, sees the reservation but not its document (she holds no document.view, E.13's rule).
    w.assign(LEAD.id, 'manager');
    const nadia = await w.as('manager').get<ReservationDetail>(`/reservations/${id}`);
    expect(nadia.proof).toMatchObject({ state: 'awaiting_bank_evidence', document: null });
  });

  it('staff names on a reservation follow holdViewFor (D-INT-05): named while its hold is in force, "a colleague" once it ended', async () => {
    const { w, id } = await reserved();
    expect((await w.as('lsp_sales_manager').get<ReservationDetail>(`/reservations/${id}`)).createdByName).toBe('Areeba Shaikh');
    await w.as('lsp_sales_executive').post(`/reservations/${id}/cancel`, { reason: 'Buyer chose another tower; nothing forfeited' });
    const after = await w.as('lsp_sales_manager').get<ReservationDetail>(`/reservations/${id}`);
    expect(after.createdByName).toBeUndefined();
    expect(after.cancellation).toMatchObject({ byMe: false, reason: 'Buyer chose another tower; nothing forfeited' });
    expect(after.cancellation!.byName).toBeUndefined();
    expect(after.history.every((e) => e.byName === undefined && !e.mine)).toBe(true);
    expect(JSON.stringify(after)).not.toContain('Areeba Shaikh');
    // She still sees her own actions as hers.
    const hers = await w.as('lsp_sales_executive').get<ReservationDetail>(`/reservations/${id}`);
    expect(hers).toMatchObject({ mine: true, cancellation: { byMe: true } });
  });

  it('reassignment and revocation apply on the very next request', async () => {
    const { w, id } = await reserved();
    w.assign(LEAD.id, 'sales');
    expect((await w.as('sales').get<ReservationDetail>(`/reservations/${id}`)).id).toBe(id);
    expect((await refusal(w.as('lsp_sales_executive').get(`/reservations/${id}`))).status).toBe(404);
    w.assign(LEAD.id, 'lsp_sales_executive');
    w.change('lsp_sales_executive', minus('lead.view'));
    expect((await refusal(w.get(`/reservations/${id}`))).status).toBe(403);
    expect((await refusal(w.get('/holds'))).status).toBe(403);
    w.change('lsp_sales_executive', projectsOnly('prj_gardens'));
    expect(await NEVER(w, 'GET', `/reservations/${id}`)).toBe(await NEVER(w, 'GET', '/reservations/rsv_never_issued'));
    expect((await w.get<ReservationList>('/reservations', { state: 'all' })).items).toEqual([]);
    expect((await w.get<UnifiedSearchResponse>('/workspace/search', { q: 'LSP-RSV' })).groups).toEqual([]);
    w.change('lsp_sales_executive', null);
    expect((await w.get<ReservationList>('/reservations')).items.map((r) => r.id)).toEqual([id]);
  });

  it('no grouping or filtering by another person: "My holds" only, and the list never sorts by holder', async () => {
    const w = sellWorld().assign(LEAD.id, 'lsp_sales_executive');
    await w.as('lsp_sales_executive').hold(UNIT.id, LEAD.id);
    await w.as('sales').hold(UNIT2.id, BILALS.id);
    const bilal = await w.get<HoldList>('/holds');
    expect(bilal.items.map((r) => [r.unit.id, r.mine])).toEqual(expect.arrayContaining([[UNIT.id, false], [UNIT2.id, true]]));
    expect((await w.get<HoldList>('/holds', { mine: '1' })).items.map((r) => r.unit.id)).toEqual([UNIT2.id]);
    // A holder filter does not exist: an unknown parameter changes nothing.
    expect((await w.get<HoldList>('/holds', { holder: 'usr_lsp_0050' })).items.length).toBe(bilal.items.length);
    expect(Object.keys(bilal.filter)).toEqual(['state', 'mine', 'project', 'q']);
  });

  it('the hidden lead is never searchable on the hold list (no oracle through search)', async () => {
    const w = sellWorld().assign(LEAD.id, 'lsp_sales_executive');
    await w.as('lsp_sales_executive').hold(UNIT.id, LEAD.id);
    expect((await w.as('sales').get<HoldList>('/holds', { q: LEAD.ref })).items).toEqual([]);
    expect((await w.as('lsp_sales_executive').get<HoldList>('/holds', { q: LEAD.ref })).items.map((r) => r.unit.id)).toEqual([UNIT.id]);
  });
});

describe('E.4 bound idempotency (E.0 idempotency.ts)', () => {
  it('replays the identical reservation, refuses any other use of the key, and re-checks authority first', async () => {
    const w = sellWorld().assign(LEAD.id, 'lsp_sales_executive');
    await w.as('lsp_sales_executive').hold(UNIT.id, LEAD.id);
    const holdId = (await w.get<HoldUnitDetail>(`/holds/units/${UNIT.id}`)).current!.holdId;
    const a = await w.post<ReservationDetail>(`/holds/units/${UNIT.id}/reserve`, { holdId }, 'rsv-key-1');
    const b = await w.post<ReservationDetail>(`/holds/units/${UNIT.id}/reserve`, { holdId }, 'rsv-key-1');
    expect(b.id).toBe(a.id);
    expect(w.selling()!.reservations).toHaveLength(1);
    const before = w.snapshot();
    expect(await refusal(w.post(`/holds/units/${UNIT.id}/reserve`, { holdId: 'hld_other' }, 'rsv-key-1'))).toMatchObject({ status: 409, code: 'idempotency_key_reused' });
    expect(await refusal(w.post(`/reservations/${a.id}/cancel`, { reason: REASON }, 'rsv-key-1'))).toMatchObject({ status: 409, code: 'idempotency_key_reused' });
    expect(w.snapshot()).toBe(before);
    // Revoked authority before the replay: answered like a unit never issued.
    w.change('lsp_sales_executive', projectsOnly('prj_gardens'));
    expect(await NEVER(w, 'POST', `/holds/units/${UNIT.id}/reserve`, { holdId, idempotencyKey: 'rsv-key-1' })).toBe(await NEVER(w, 'POST', '/holds/units/unt_never_issued/reserve', { holdId }));
    expect(w.snapshot()).toBe(before);
    w.change('lsp_sales_executive', null);
    const p1 = await w.post<ReservationDetail>(`/reservations/${a.id}/token-proof`, PROOF, 'tkp-key');
    const p2 = await w.post<ReservationDetail>(`/reservations/${a.id}/token-proof`, PROOF, 'tkp-key');
    expect(p2.proof!.id).toBe(p1.proof!.id);
    const snap = w.snapshot();
    expect(await refusal(w.post(`/reservations/${a.id}/token-proof`, { ...PROOF, amount: '300000' }, 'tkp-key'))).toMatchObject({ status: 409, code: 'idempotency_key_reused' });
    // Without the key, a second proof is refused by state.
    expect(await refusal(w.post(`/reservations/${a.id}/token-proof`, PROOF))).toMatchObject({ status: 409, code: 'proof_on_file' });
    expect(w.snapshot()).toBe(snap);
    const c1 = await w.post<ReservationDetail>(`/reservations/${a.id}/cancel`, { reason: REASON }, 'cancel-key');
    const c2 = await w.post<ReservationDetail>(`/reservations/${a.id}/cancel`, { reason: REASON }, 'cancel-key');
    expect(c2.state).toBe(c1.state);
    expect(w.history().filter((h) => h.ended === 'converted')).toHaveLength(1);
  });

  it('an override replays once and changes nothing more', async () => {
    const w = sellWorld().assign(LEAD.id, 'lsp_sales_executive');
    await w.as('lsp_sales_executive').hold(UNIT.id, LEAD.id);
    await w.as('lsp_sales_supervisor').post(`/holds/units/${UNIT.id}/override-release`, { reason: REASON }, 'ovr-1');
    const snap = w.snapshot();
    await w.post(`/holds/units/${UNIT.id}/override-release`, { reason: REASON }, 'ovr-1');
    expect(w.snapshot()).toBe(snap);
    expect(w.history().filter((h) => h.ended === 'cancelled')).toHaveLength(1);
  });
});

describe('E.4 validation (all problems at once, nothing stored)', () => {
  it('token proof fields and file', async () => {
    const { w, id } = await reserved();
    const before = w.snapshot();
    const r = await refusal(w.post(`/reservations/${id}/token-proof`, { amount: '-5', paidOn: '2026-12-31', payerRef: '!', ...PROOF_FILE }));
    expect(r.status).toBe(422);
    expect(Object.keys(r.errors).sort()).toEqual(['amount', 'paidOn', 'payerRef']);
    expect(r.errors.paidOn![0]!.code).toBe('reservations:errors.paidOnFuture');
    const above = await refusal(w.post(`/reservations/${id}/token-proof`, { ...PROOF, amount: String(Number(UNIT.price.amount) + 1) }));
    expect(above.errors.amount![0]!.code).toBe('reservations:errors.amountAbovePrice');
    const badFile = await refusal(w.post(`/reservations/${id}/token-proof`, { ...PROOF, mimeType: 'application/zip' }));
    expect(Object.keys(badFile.errors)).toEqual(['file']);
    expect(w.snapshot()).toBe(before);
    expect(LARKSPUR.units.find((u) => u.id === UNIT.id)!.status).toBe('available');
  });

  it('practice mode has no holds or reservations of its own: every change is refused, nothing changes', async () => {
    const { w, id } = await reserved();
    const before = w.snapshot();
    expect(await refusal(w.practice(`/reservations/${id}/cancel`, { reason: REASON }))).toMatchObject({ status: 403, code: 'training_not_supported' });
    expect(await refusal(w.practice(`/holds/units/${UNIT.id}/extend`))).toMatchObject({ status: 403, code: 'training_not_supported' });
    expect(w.snapshot()).toBe(before);
  });
});

describe('E.4 in E.13: search, related records, favourites, recents, tasks and activity through the registry', () => {
  it('a reservation is found, related, kept and listed only for readers who may open it', async () => {
    const { w, id } = await reserved();
    vi.setSystemTime(T0 + 60_000);
    await w.post(`/reservations/${id}/token-proof`, PROOF);
    const ref = (await w.get<ReservationDetail>(`/reservations/${id}`)).ref;
    const hit = await w.get<UnifiedSearchResponse>('/workspace/search', { q: ref });
    expect(hit.groups.find((g) => g.type === 'reservation')!.items.map((i) => i.id)).toEqual([id]);
    const rel = await w.get<RelatedResponse>('/workspace/related', { record: id });
    expect(rel.groups.map((g) => g.type)).toEqual(['unit', 'lead', 'project']);
    expect(rel.documents?.map((d) => d.title)).toEqual([`Token proof (demo) ${ref}`]);
    await w.post('/workspace/favourites', { recordId: id });
    await w.post('/workspace/recents', { recordId: id });
    expect((await w.get<{ items: Array<{ id: string }> }>('/workspace/favourites')).items.map((f) => f.id)).toEqual([id]);
    expect((await w.get<{ items: Array<{ id: string }> }>('/workspace/recents')).items.map((f) => f.id)).toEqual([id]);
    const tasks = await w.get<TasksResponse>('/workspace/tasks');
    expect(tasks.items.filter((t) => t.kind === 'token_proof').map((t) => [t.record?.id, t.owner])).toEqual([[id, { name: 'Areeba Shaikh', mine: true }]]);
    // Hamza (lead.assign) may see it: it is in his team queue, never in his own tasks.
    expect((await w.as('lsp_sales_manager').get<TasksResponse>('/workspace/tasks')).items.filter((t) => t.kind === 'token_proof')).toEqual([]);
    expect((await w.get<TasksResponse>('/workspace/queue')).items.filter((t) => t.kind === 'token_proof').map((t) => [t.record?.id, t.owner?.mine])).toEqual([[id, false]]);
    w.as('lsp_sales_executive');
    const act = await w.get<ActivityResponse>('/workspace/activity', { range: '30d', group: 'reservations' });
    expect(act.items.map((i) => i.messageKey)).toEqual(['reservations:history.proof_received', 'reservations:history.reserved']);
    // Bilal: none of it.
    w.as('sales');
    expect(await NEVER(w, 'GET', `/workspace/related?record=${id}`)).toBeDefined();
    expect((await refusal(w.get('/workspace/resolve', { id }))).status).toBe(404);
    expect((await w.get<TasksResponse>('/workspace/queue')).items.filter((t) => t.kind === 'token_proof')).toEqual([]);
    expect((await w.get<ActivityResponse>('/workspace/activity', { range: '30d' })).items.filter((i) => i.group === 'reservations')).toEqual([]);
    // Her favourite and recent record disappear for her too once the lead is no longer hers (re-checked on display).
    w.assign(LEAD.id, 'sales').as('lsp_sales_executive');
    expect((await w.get<{ items: unknown[] }>('/workspace/favourites')).items).toEqual([]);
    expect((await w.get<{ items: unknown[] }>('/workspace/recents')).items).toEqual([]);
  });

  it('DOC-003’s generic upload still refuses a reservation as the linked record', async () => {
    const { w, id } = await reserved();
    await w.get('/documents'); // E.13 creates its documents section on first use (its own behaviour, before any check)
    const before = w.snapshot();
    const r = await refusal(w.post('/documents', { recordId: id, title: 'Another file', kind: 'other', ...PROOF_FILE }));
    expect(r.status).toBe(422);
    expect(w.snapshot()).toBe(before);
  });
});

describe('E.4 unknown and hidden ids answer alike (§4.3)', () => {
  it('units, reservations: never issued = another project = another organisation', async () => {
    const w = sellWorld();
    w.as('sales');
    const never = await NEVER(w, 'GET', '/holds/units/unt_never_issued');
    expect(await NEVER(w, 'GET', `/holds/units/${GARDEN_UNIT.id}`)).toBe(never);
    expect(await NEVER(w, 'GET', '/reservations/rsv_never_issued')).toBe(await NEVER(w, 'GET', '/reservations/rsv_s1'));
    expect(GARDEN_LEAD.projectId).toBe('prj_gardens');
  });
});
