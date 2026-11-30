import { mkdirSync, writeFileSync } from 'node:fs';
import type { Browser, Page } from '@playwright/test';
import { BO, CU, expect, seed, test, type Locale, type PersonaId } from '../support/fixtures';
import { brokenReferences, layoutProblems, orphanSeparators, ringOverlaps, splitCurrencies } from '../support/layout';

/**
 * Wave 3 combined integration evidence → docs/status/integration-e-wave3/screenshots (`b9fdffa` + E.9 `922c1df` +
 * E.10 `a1062e5` + E.4 holds `61aded5`), viewport shots at 320 px with 200 % text, English and Urdu:
 * - N1 (E.9): an order's lines, each unit price whole with its currency ("× Rs 1,235.00" never split after "Rs");
 * - N2 (E.9): the selected quote, no "·" alone on a line;
 * - F-E10-07 (E.10): the certified-progress ring with its caption under it, never on the arc (CON-001, PRJ-008);
 * - PORTAL-012 (the buyer portal's construction page) at 320 px, as it is: F-E10-01 is tracked apart and NOT fixed
 *   here. Its layout findings are written to `portal-012-320-<lang>.json` as data, not asserted (the
 *   PORTAL_012_320_CLIPPING.md record), so this capture neither hides nor "passes" them.
 * Every fixed screen is checked (the new Wave 3 checks, references, layout) before it is captured.
 */
const DIR = 'docs/status/integration-e-wave3/screenshots';
const DOCS = 'docs/status/integration-e-wave3';
const LK = 'tnt_larkspur';
const PRINCIPAL: Record<string, string> = {
  lsp_procurement_officer: 'usr_lsp_0040',
  lsp_procurement_approver: 'usr_lsp_0041',
  lsp_storekeeper: 'usr_lsp_0042',
  lsp_certifying_engineer: 'usr_lsp_0031',
  lsp_project_manager: 'usr_lsp_0005',
};
const lang = (l: Locale) => (l === 'ur-PK' ? 'ur' : 'en');
const onboarding = (persona: string) =>
  JSON.stringify({ profile: { tenantId: LK, personaId: persona, app: 'backoffice', welcomeDecision: 'declined', autoOffer: false, seenModules: ['lab'], updatedAt: '2026-10-26T00:00:00Z' }, progress: {} });
const QUOTE = { name: 'Demo quotation (fictional).pdf', kind: 'other', size: 1000, sample: true };
const NOTE = { name: 'Demo delivery note (fictional).pdf', kind: 'receipt', size: 1000, sample: true };
type Rfq = { id: string; lines: Array<{ id: string }>; quotes: Array<{ id: string; supplier: { id: string } }> };
type Po = { id: string; lines: Array<{ id: string }> };

async function shot(page: Page, name: string) {
  mkdirSync(DIR, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${DIR}/${name}.png` });
}

/** The office app at 320 × 700 with 200 % text for every person used here. */
async function phone(browser: Browser, locale: Locale, persona: string) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 700 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-10-26T15:10:00+05:00'));
  await seed(page, { persona: persona as PersonaId, locale });
  for (const p of Object.values(PRINCIPAL)) await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ version: 2, textScale: 2, chosenAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' })), `pref:display:v1:backoffice:${LK}:${p}`);
  return { page, close: () => ctx.close() };
}

async function become(page: Page, persona: string) {
  if (!page.url().startsWith(BO)) await page.goto(`${BO}/backoffice/global/my-access`);
  await page.evaluate(
    ({ persona, record }) => {
      localStorage.setItem('demo:session:backoffice', JSON.stringify({ personaId: persona, projectId: 'all' }));
      localStorage.setItem(`onboarding:v1:tnt_larkspur:${persona}:backoffice`, record);
    },
    { persona, record: onboarding(persona) },
  );
}

async function api<T = unknown>(page: Page, persona: string, method: 'GET' | 'POST', path: string, body: Record<string, unknown> = {}): Promise<T> {
  await become(page, persona);
  await page.goto(`${BO}/backoffice/global/my-access`);
  await page.locator('main h1').first().waitFor();
  return page.evaluate(async ({ method, path, body }) => window.__prototype!.transport.request({ method, path, ...(method === 'POST' ? { body } : {}) }), { method, path, body }) as Promise<T>;
}

/** E.9's R3 chain through the mock API (as E.9's own e2e set-up): an issued order with a part receipt. */
async function issuedOrder(page: Page) {
  await api(page, 'lsp_procurement_approver', 'POST', '/purchase-requests/prq_lsp_0001/approve');
  const rfq = await api<Rfq>(page, 'lsp_procurement_officer', 'POST', '/rfqs', { prId: 'prq_lsp_0001', supplierIds: ['sup_lsp_ravi', 'sup_lsp_margalla'], responseDue: '2026-11-02' });
  const quote = (supplierId: string, prices: string[], no: string) =>
    page.evaluate(async ({ id, body }) => window.__prototype!.transport.request({ method: 'POST', path: `/rfqs/${id}/quotes`, body }), {
      id: rfq.id,
      body: { supplierId, supplierQuoteNo: no, quotedOn: '2026-10-25', validUntil: '2026-11-30', deliveryDays: 10, lines: rfq.lines.map((l, i) => ({ rfqLineId: l.id, unitPrice: prices[i] })), evidence: QUOTE },
    }) as Promise<Rfq>;
  await quote('sup_lsp_ravi', ['1235.00', '268000.00'], 'RCT-Q-118');
  const quoted = await quote('sup_lsp_margalla', ['1250.00', '262500.00'], 'MSW-Q-2207');
  const ravi = quoted.quotes.find((q) => q.supplier.id === 'sup_lsp_ravi')!;
  await page.evaluate(async ({ id, quoteId }) => window.__prototype!.transport.request({ method: 'POST', path: `/rfqs/${id}/select`, body: { quoteId, reason: 'Ravi delivers both items from one depot, a week earlier.' } }), { id: rfq.id, quoteId: ravi.id });
  const po = (await page.evaluate(async ({ id }) => window.__prototype!.transport.request({ method: 'POST', path: '/purchase-orders', body: { rfqId: id, deliverBy: '2026-11-20' } }), { id: rfq.id })) as Po;
  await page.evaluate(async ({ id }) => window.__prototype!.transport.request({ method: 'POST', path: `/purchase-orders/${id}/submit`, body: {} }), { id: po.id });
  await api(page, 'lsp_procurement_approver', 'POST', `/purchase-orders/${po.id}/approve`);
  await api(page, 'lsp_procurement_officer', 'POST', `/purchase-orders/${po.id}/issue`);
  await api(page, 'lsp_storekeeper', 'POST', `/purchase-orders/${po.id}/receipts`, { receivedOn: '2026-10-26', lines: [{ poLineId: po.lines[0]!.id, quantity: '1500' }, { poLineId: po.lines[1]!.id, quantity: '10' }], evidence: NOTE });
  return { rfq, po };
}

async function checked(page: Page, label: string) {
  expect(await splitCurrencies(page), `${label}: currencies (N1)`).toEqual([]);
  expect(await orphanSeparators(page), `${label}: separators (N2)`).toEqual([]);
  expect(await ringOverlaps(page), `${label}: rings (F-E10-07)`).toEqual([]);
  expect(await brokenReferences(page), `${label}: references`).toEqual([]);
  expect(await layoutProblems(page), `${label}: layout`).toEqual([]);
}

for (const locale of ['en-PK', 'ur-PK'] as Locale[]) {
  const l = lang(locale);

  test(`N1 and N2 (${l}): E.9's order lines and selected quote at 320 px with 200 % text`, async ({ browser }) => {
    test.setTimeout(240_000);
    const { page, close } = await phone(browser, locale, 'lsp_procurement_officer');
    const { rfq, po } = await issuedOrder(page);
    // N1: the order's lines (the approver, as E.9's own evidence).
    await become(page, 'lsp_procurement_approver');
    await page.goto(`${BO}/backoffice/proc/purchase-order-workspace?record=${po.id}`);
    await expect(page.getByTestId('proc-order-lines')).toBeVisible();
    await checked(page, `order ${l}`);
    await page.getByTestId('proc-order-line').first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => window.scrollBy(0, -90));
    await shot(page, `int-ew3-n1-order-lines-200pct-320-${l}`);
    // N2: the selected quote (the officer).
    await become(page, 'lsp_procurement_officer');
    await page.goto(`${BO}/backoffice/proc/supplier-quotation-comparison?record=${rfq.id}`);
    await expect(page.getByTestId('proc-selection')).toBeVisible();
    await checked(page, `comparison ${l}`);
    await page.getByTestId('proc-selection').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => window.scrollBy(0, -150));
    await shot(page, `int-ew3-n2-selected-quote-200pct-320-${l}`);
    await close();
  });

  test(`F-E10-07 (${l}): the certified-progress ring and its caption at 320 px with 200 % text (CON-001, PRJ-008)`, async ({ browser }) => {
    test.setTimeout(180_000);
    const { page, close } = await phone(browser, locale, 'lsp_certifying_engineer');
    for (const [persona, path, ready, name] of [
      ['lsp_certifying_engineer', '/backoffice/con/construction-dashboard?project=prj_heights', 'con-dashboard', 'con001-dashboard'],
      ['lsp_project_manager', '/backoffice/prj/project-construction-overview?record=prj_heights', 'con-overview', 'prj008-overview'],
    ] as const) {
      await become(page, persona);
      await page.goto(`${BO}${path}`);
      await expect(page.getByTestId(ready)).toBeVisible();
      await expect(page.getByTestId('con-progress-caption')).toBeVisible();
      expect(await ringOverlaps(page), `${name} ${l}: rings`).toEqual([]);
      await page.getByTestId('con-progress').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await page.evaluate(() => window.scrollBy(0, -150));
      await shot(page, `int-ew3-f-e10-07-${name}-ring-200pct-320-${l}`);
    }
    await close();
  });

  test(`PORTAL-012 (${l}) at 320 px, as it is (F-E10-01, tracked apart, not fixed): viewport shots and measured findings`, async ({ browser }) => {
    test.setTimeout(120_000);
    const found: Record<string, unknown> = {};
    for (const scale of [1, 2] as const) {
      const ctx = await browser.newContext({ viewport: { width: 320, height: 700 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      await page.clock.setFixedTime(new Date('2026-10-26T15:10:00+05:00'));
      await seed(page, { persona: 'resident', locale, app: 'customer', textScale: scale });
      await page.goto(`${CU}/customer/portal/construction-updates`);
      await expect(page.getByTestId('portal-construction-page')).toBeVisible();
      const tag = scale === 2 ? '200pct-320' : '320';
      found[tag] = { layoutProblems: await layoutProblems(page), sideways: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) };
      await shot(page, `int-ew3-portal-012-a-${tag}-${l}`);
      // The milestone list, then the updates with their "Milestone: …" chips (where the clipping is).
      await page.locator('#milestones-title').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 90));
      await shot(page, `int-ew3-portal-012-b-${tag}-${l}`);
      await page.getByTestId('construction-updates').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 90));
      await shot(page, `int-ew3-portal-012-c-${tag}-${l}`);
      await ctx.close();
    }
    // Recorded for PORTAL_012_320_CLIPPING.md; deliberately not asserted (the clipping is open and tracked).
    writeFileSync(`${DOCS}/portal-012-320-${l}.json`, `${JSON.stringify(found, null, 2)}\n`);
  });
}
