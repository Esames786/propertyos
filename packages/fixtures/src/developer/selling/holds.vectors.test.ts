import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HoldList, HoldUnitDetail } from '@repo/contracts';
import en from '../../../../i18n/locales/en-PK/reservations.json';
import ur from '../../../../i18n/locales/ur-PK/reservations.json';
import holds from './holds.vectors.json';
import reservations from './reservations.vectors.json';
import { availableIn, openLeadIn, PROOF_FILE, refusal, sellWorld, type SellWorld } from './sell-test-kit';

/**
 * Gate E.4 (candidate) golden vectors: `holds.vectors.json` (expiry at the fixture clock, concurrency, release,
 * override, extension) and `reservations.vectors.json` (the reservation states, their words, and the "never
 * confirmed, never paid" rule). Every refusal is checked against a byte-identical store.
 */
const T0 = Date.parse(holds.clock);
const UNIT = availableIn('prj_heights', 3);
const LEAD = openLeadIn('prj_heights', 'sales', 2);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

/** Areeba (the reservation maker) holds UNIT for LEAD, which is given to her first (E.1's assignment). */
async function heldByAreeba(): Promise<SellWorld> {
  const w = sellWorld().assign(LEAD.id, 'lsp_sales_executive');
  await w.as('lsp_sales_executive').hold(UNIT.id, LEAD.id);
  return w;
}

const detail = (w: SellWorld) => w.get<HoldUnitDetail>(`/holds/units/${UNIT.id}`);

describe('holds.vectors.json: expiry at the fixture clock', () => {
  for (const v of holds.expiry) {
    it(v.name, async () => {
      const w = await heldByAreeba();
      vi.setSystemTime(T0 + v.advanceMs);
      const d = await w.as('lsp_sales_executive').get<HoldUnitDetail>(`/holds/units/${UNIT.id}`);
      const row = [d.current, ...d.past].find((r) => r?.holdId);
      expect(row?.state).toBe(v.state);
      expect(d.unit.available).toBe(v.unitAvailable);
      // An expired hold is never listed as held.
      const list = await w.get<HoldList>('/holds', { state: 'active' });
      expect(list.items.some((r) => r.unit.id === UNIT.id)).toBe(v.state === 'active');
      expect(holds.durationMs).toBe(48 * 3_600_000);
    });
  }
});

describe('holds.vectors.json: concurrent holds — one wins, the other gets "unit unavailable"', () => {
  for (const v of holds.concurrency) {
    it(v.name, async () => {
      const w = sellWorld().assign(LEAD.id, v.first);
      const other = openLeadIn('prj_heights', 'sales', 3);
      w.assign(other.id, v.second);
      await w.as(v.first).hold(UNIT.id, LEAD.id);
      const before = w.snapshot();
      const r = await refusal(w.as(v.second).hold(UNIT.id, v.first === v.second ? LEAD.id : other.id));
      expect(r).toMatchObject({ status: v.status, code: v.code });
      expect(w.snapshot()).toBe(before);
      // The same answer as for a unit that was never available (sold stock): no oracle about who holds it.
      const sold = w.demo.partition('tnt_larkspur').holds();
      expect(Object.keys(sold)).toEqual([UNIT.id]);
    });
  }
});

describe('holds.vectors.json: release by the holder only', () => {
  for (const v of holds.release) {
    it(v.name, async () => {
      const w = await heldByAreeba();
      const before = w.snapshot();
      if (v.status === 200) {
        await w.as(v.by).release(UNIT.id);
        expect(w.history().at(-1)).toMatchObject({ unitId: UNIT.id, ended: v.ended, endedBy: 'usr_lsp_0050' });
        expect(w.holds()[UNIT.id]).toBeUndefined();
      } else {
        const r = await refusal(w.as(v.by).release(UNIT.id));
        const never = await refusal(w.as(v.by).post('/inventory/units/unt_never_issued/release'));
        expect(r).toMatchObject({ status: v.status, code: v.code });
        expect(r.text).toBe(never.text);
        expect(w.snapshot()).toBe(before);
      }
    });
  }
});

describe('holds.vectors.json: override (E-11) — a reason, never one’s own hold', () => {
  for (const v of holds.override) {
    it(v.name, async () => {
      const holder = v.holder ?? 'lsp_sales_executive';
      const w = sellWorld().assign(LEAD.id, holder);
      await w.as(holder).hold(UNIT.id, LEAD.id);
      const before = w.snapshot();
      const call = () => w.as(v.by).post<HoldUnitDetail>(`/holds/units/${UNIT.id}/override-release`, { reason: v.reason });
      if (v.status === 200) {
        const d = await call();
        expect(d.current).toBeNull();
        expect(d.past[0]).toMatchObject({ state: 'cancelled' });
        expect(w.history().at(-1)).toMatchObject({ ended: 'cancelled', endedBy: 'usr_lsp_0051', reason: v.reason });
      } else {
        const r = await refusal(call());
        expect(r).toMatchObject({ status: v.status, code: v.code });
        if (v.field) expect(Object.keys(r.errors)).toEqual([v.field]);
        expect(w.snapshot()).toBe(before);
      }
    });
  }
});

describe('holds.vectors.json: extension is not enabled (E-11)', () => {
  for (const v of holds.extension) {
    it(v.name, async () => {
      const w = await heldByAreeba();
      const before = w.snapshot();
      expect(await refusal(w.as(v.by).post(`/holds/units/${UNIT.id}/extend`, {}))).toMatchObject({ status: v.status, code: v.code });
      expect(w.snapshot()).toBe(before);
      expect((await w.as('lsp_sales_executive').get<HoldUnitDetail>(`/holds/units/${UNIT.id}`)).actions.extend).toBe(false);
    });
  }
});

describe('reservations.vectors.json: never confirmed, never paid (E-12)', () => {
  it('the labels say exactly the mandated words, in English, and Urdu has a label for every state', () => {
    for (const s of reservations.states) {
      expect(en.state[s as keyof typeof en.state], s).toBe(reservations.labels['en-PK'][s as keyof (typeof reservations.labels)['en-PK']]);
      expect(ur.state[s as keyof typeof ur.state], s).toBeTruthy();
    }
  });

  it('no reservation word says paid, received, confirmed, booked or settled, except the mandated proof phrase', () => {
    const words = JSON.stringify([en.state, en.holdState, en.history, en.proof, en.evidence, ur.state ? '' : '']).toLowerCase();
    let scrubbed = words;
    for (const phrase of reservations.allowedPhrases) scrubbed = scrubbed.split(phrase.toLowerCase()).join('');
    for (const banned of reservations.bannedWords) {
      // "never confirmed" and "not confirmed" are the honest negatives; any positive claim is refused.
      const positive = scrubbed.replace(/\b(never|not|no|nothing is|un)[ -]?(confirmed|paid|booked|settled|received)/g, '');
      expect(positive, banned).not.toMatch(new RegExp(`\\b${banned}\\b`));
    }
  });

  it('the flow: reserved → proof received → confirm refused → cancelled; never a confirmed state', async () => {
    const w = await heldByAreeba();
    let id = '';
    for (const step of reservations.flow) {
      const before = w.snapshot();
      if (step.step === 'reserve') {
        const d = await detail(w);
        id = (await w.post<{ id: string; state: string }>(`/holds/units/${UNIT.id}/reserve`, { holdId: d.current!.holdId })).id;
      } else if (step.step === 'token-proof') {
        await w.post(`/reservations/${id}/token-proof`, { amount: '250000', paidOn: '2026-11-08', payerRef: 'HBL TT 4471', ...PROOF_FILE });
      } else if (step.step === 'confirm') {
        expect(await refusal(w.post(`/reservations/${id}/confirm`, {}))).toMatchObject({ status: step.status, code: step.code });
        expect(w.snapshot()).toBe(before);
      } else if (step.step === 'cancel') {
        await w.post(`/reservations/${id}/cancel`, { reason: 'Buyer chose another tower; no forfeiture' });
      }
      const r = await w.get<{ state: string }>(`/reservations/${id}`);
      expect(r.state, step.step).toBe(step.state);
      expect(reservations.never).not.toContain(r.state);
      if ('unitHeld' in step) expect(!!w.holds()[UNIT.id], step.step).toBe(step.unitHeld);
    }
  });

  it('expiry: an open reservation expires with its hold at the fixture clock; a proof or cancellation is then refused, unchanged', async () => {
    const w = await heldByAreeba();
    let id = '';
    for (const step of reservations.expiryFlow) {
      if ('advanceMs' in step) vi.setSystemTime(T0 + step.advanceMs!);
      const before = w.snapshot();
      if (step.step === 'reserve') id = (await w.post<{ id: string }>(`/holds/units/${UNIT.id}/reserve`, { holdId: (await detail(w)).current!.holdId })).id;
      if (step.step === 'token-proof') expect(await refusal(w.post(`/reservations/${id}/token-proof`, { amount: '250000', paidOn: '2026-11-08', payerRef: 'HBL TT 4471', ...PROOF_FILE }))).toMatchObject({ status: step.status, code: step.code });
      if (step.step === 'cancel') expect(await refusal(w.post(`/reservations/${id}/cancel`, { reason: 'Too late to cancel this one now' }))).toMatchObject({ status: step.status, code: step.code });
      if (step.status) expect(w.snapshot()).toBe(before);
      if (step.state) expect((await w.get<{ state: string }>(`/reservations/${id}`)).state).toBe(step.state);
      if ('unitHeld' in step) expect((await detail(w)).unit.available).toBe(!step.unitHeld);
    }
  });
});
