import { mkdirSync } from 'node:fs';
import type { Browser, Page } from '@playwright/test';
import { brokenReferences, layoutProblems } from '../support/layout';
import { BO, expect, seed, test, type Locale, type PersonaId } from '../support/fixtures';

/**
 * Gate E.9 (candidate) evidence → docs/status/gate-e9/screenshots: the eight procurement screens in English
 * and Urdu at 1440 px, the busiest at 320 px with 200 % text as VIEWPORT shots (the visible screen, scrolled to
 * each part; never an element crop taller or narrower than the screen), dark mode, the E.8 connections (Supplier
 * 360's orders tab, the bill held by its match, budget vs actual with commitments) and the boundaries.
 * Every approval, receipt and match is made in the session by the person whose work it is, never seeded.
 * Run against production builds: `E2E_PORT_OFFSET=3800 npx playwright test --project=evidence tests/evidence/gatee9.evidence.spec.ts`.
 */
const DIR = 'docs/status/gate-e9/screenshots';
const LK = 'tnt_larkspur';
const PRINCIPAL: Record<string, string> = { lsp_procurement_officer: 'usr_lsp_0040', lsp_procurement_approver: 'usr_lsp_0041', lsp_storekeeper: 'usr_lsp_0042', lsp_invoice_matcher: 'usr_lsp_0043', lsp_accounts: 'usr_lsp_0006', lsp_finance_controller: 'usr_lsp_0007', manager: 'usr_lsp_0001', lsp_project_manager: 'usr_lsp_0005' };
const lang = (l: Locale) => (l === 'ur-PK' ? 'ur' : 'en');
const onboarding = (persona: string) =>
  JSON.stringify({ profile: { tenantId: LK, personaId: persona, app: 'backoffice', welcomeDecision: 'declined', autoOffer: false, seenModules: ['lab'], updatedAt: '2026-10-26T00:00:00Z' }, progress: {} });

/** The visible screen only (viewport), after layout settles. */
async function shot(page: Page, name: string) {
  mkdirSync(DIR, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${DIR}/${name}.png` });
}

async function become(page: Page, persona: string) {
  if (!page.url().startsWith(BO)) await page.goto(`${BO}/backoffice/global/my-access`);
  await page.evaluate(
    ({ persona, value, tenant }) => {
      localStorage.setItem('demo:session:backoffice', JSON.stringify({ personaId: persona, projectId: 'all' }));
      localStorage.setItem(`onboarding:v1:${tenant}:${persona}:backoffice`, value);
    },
    { persona, value: onboarding(persona), tenant: LK },
  );
}

async function api<T = unknown>(page: Page, persona: string, method: 'GET' | 'POST', path: string, body: Record<string, unknown> = {}): Promise<T> {
  await become(page, persona);
  await page.goto(`${BO}/backoffice/global/my-access`);
  await page.locator('main h1').first().waitFor();
  return page.evaluate(async ({ method, path, body }) => window.__prototype!.transport.request({ method, path, ...(method === 'POST' ? { body } : {}) }), { method, path, body }) as Promise<T>;
}

const QUOTE = { name: 'Demo quotation (fictional).pdf', kind: 'other', size: 1000, sample: true };
const NOTE = { name: 'Demo delivery note (fictional).pdf', kind: 'receipt', size: 1000, sample: true };
type Rfq = { id: string; lines: Array<{ id: string }>; quotes: Array<{ id: string; supplier: { id: string } }> };
type Po = { id: string; lines: Array<{ id: string }> };

/**
 * The procurement chain made in the session, each step by its own person: the Tower C request approved, an RFQ
 * with three quotes, Ravi selected (not the lowest) with a reason, the order approved and issued, a part receipt,
 * a bill matched with a price difference and an exception awaiting a second person; the Gardens request approved
 * and sourced to an open RFQ; the Heights budget approved.
 */
async function chain(page: Page) {
  await api(page, 'lsp_procurement_approver', 'POST', '/purchase-requests/prq_lsp_0001/approve');
  await api(page, 'lsp_procurement_approver', 'POST', '/purchase-requests/prq_lsp_0002/approve');
  const rfq = await api<Rfq>(page, 'lsp_procurement_officer', 'POST', '/rfqs', { prId: 'prq_lsp_0001', supplierIds: ['sup_lsp_ravi', 'sup_lsp_margalla', 'sup_lsp_indus'], responseDue: '2026-11-02' });
  const quote = (supplierId: string, prices: string[], no: string, days: number) => page.evaluate(async ({ id, body }) => window.__prototype!.transport.request({ method: 'POST', path: `/rfqs/${id}/quotes`, body }), { id: rfq.id, body: { supplierId, supplierQuoteNo: no, quotedOn: '2026-10-25', validUntil: '2026-11-30', deliveryDays: days, lines: rfq.lines.map((l, i) => ({ rfqLineId: l.id, unitPrice: prices[i] })), evidence: QUOTE } }) as Promise<Rfq>;
  await quote('sup_lsp_ravi', ['1235.00', '268000.00'], 'RCT-Q-118', 7);
  await quote('sup_lsp_margalla', ['1250.00', '262500.00'], 'MSW-Q-2207', 14);
  const quoted = await quote('sup_lsp_indus', ['1290.00', '271000.00'], 'IEC-Q-61', 21);
  const ravi = quoted.quotes.find((q) => q.supplier.id === 'sup_lsp_ravi')!;
  await page.evaluate(async ({ id, quoteId }) => window.__prototype!.transport.request({ method: 'POST', path: `/rfqs/${id}/select`, body: { quoteId, reason: 'Ravi delivers both items from one depot, a week before Margalla.' } }), { id: rfq.id, quoteId: ravi.id });
  const po = (await page.evaluate(async ({ id }) => window.__prototype!.transport.request({ method: 'POST', path: '/purchase-orders', body: { rfqId: id, deliverBy: '2026-11-20', terms: 'Deliver to the Tower C gate, 08:00–16:00 (demo).' } }), { id: rfq.id })) as Po;
  await page.evaluate(async ({ id }) => window.__prototype!.transport.request({ method: 'POST', path: `/purchase-orders/${id}/submit`, body: {} }), { id: po.id });
  await api(page, 'lsp_procurement_approver', 'POST', `/purchase-orders/${po.id}/approve`);
  await api(page, 'lsp_procurement_officer', 'POST', `/purchase-orders/${po.id}/issue`);
  await api(page, 'lsp_storekeeper', 'POST', `/purchase-orders/${po.id}/receipts`, { receivedOn: '2026-10-26', lines: [{ poLineId: po.lines[0]!.id, quantity: '1500' }, { poLineId: po.lines[1]!.id, quantity: '10' }], evidence: NOTE, note: 'Tower C gate, morning delivery.' });
  const bill = await api<{ id: string }>(page, 'lsp_accounts', 'POST', '/supplier-bills', { legalEntityId: 'le_larkspur', supplierId: 'sup_lsp_ravi', kind: 'standard', supplierInvoiceNo: 'RCT-INV-4699', invoiceDate: '2026-10-26', dueDate: '2026-11-25', lines: [{ description: 'Cement and steel, Tower C slab 6', category: 'materials', costCentreId: 'cc_heights', amount: '4552500' }], evidence: { name: 'Demo invoice RCT-INV-4699 (fictional).pdf', kind: 'invoice', size: 1000, sample: true } });
  await api(page, 'lsp_accounts', 'POST', `/supplier-bills/${bill.id}/submit`);
  await api(page, 'lsp_invoice_matcher', 'POST', `/purchase-orders/${po.id}/matches`, { billId: bill.id, lines: [{ poLineId: po.lines[0]!.id, quantity: '1500', amount: '1852500' }, { poLineId: po.lines[1]!.id, quantity: '10', amount: '2700000' }] });
  await api(page, 'lsp_invoice_matcher', 'POST', `/purchase-orders/${po.id}/matches/1/exception`, { reason: 'Supplier invoiced the November steel price; agreed with the site by phone.' });
  const rfq2 = await api<Rfq>(page, 'lsp_procurement_officer', 'POST', '/rfqs', { prId: 'prq_lsp_0002', supplierIds: ['sup_lsp_indus', 'sup_lsp_ravi'], responseDue: '2026-11-06' });
  await api(page, 'lsp_finance_controller', 'POST', '/budgets/bud_lsp_heights_fy27/versions/1/approve');
  return { rfq, po, bill, rfq2 };
}

async function session(browser: Browser, opts: { locale: Locale; width: number; height?: number; textScale2?: boolean; dark?: boolean }) {
  const ctx = await browser.newContext({ viewport: { width: opts.width, height: opts.height ?? (opts.width === 320 ? 700 : 900) }, reducedMotion: 'reduce', colorScheme: opts.dark ? 'dark' : 'light' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-10-26T15:10:00+05:00'));
  await seed(page, { persona: 'lsp_procurement_officer' as PersonaId, locale: opts.locale });
  if (opts.textScale2) for (const p of Object.values(PRINCIPAL)) await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ version: 2, textScale: 2, chosenAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' })), `pref:display:v1:backoffice:${LK}:${p}`);
  const made = await chain(page);
  return { page, made, close: () => ctx.close() };
}

async function open(page: Page, persona: string, path: string, ready: string) {
  await become(page, persona);
  await page.goto(`${BO}${path}`);
  await expect(page.getByTestId(ready).first()).toBeVisible();
}

type Made = Awaited<ReturnType<typeof chain>>;
const SCREENS = (m: Made): Array<[string, string, string, string]> => [
  ['01-overview', 'lsp_procurement_approver', '/backoffice/proc/procurement-overview', 'proc-overview'],
  ['02-requests', 'lsp_procurement_officer', '/backoffice/proc/purchase-request-list', 'proc-request-list'],
  ['03-request', 'lsp_procurement_officer', '/backoffice/proc/purchase-request-workspace?record=prq_lsp_0001', 'proc-request-workspace'],
  ['04-rfqs', 'lsp_procurement_officer', '/backoffice/proc/rfq-list', 'proc-rfq-list'],
  ['05-comparison', 'lsp_procurement_officer', `/backoffice/proc/supplier-quotation-comparison?record=${m.rfq.id}`, 'proc-comparison'],
  ['06-orders', 'lsp_procurement_officer', '/backoffice/proc/purchase-orders-list', 'proc-order-list'],
  ['07-order', 'lsp_procurement_approver', `/backoffice/proc/purchase-order-workspace?record=${m.po.id}`, 'proc-order-workspace'],
  ['08-receipts', 'lsp_storekeeper', '/backoffice/proc/goods-service-receipt', 'proc-receipts'],
];

for (const locale of ['en-PK', 'ur-PK'] as Locale[]) {
  test(`the eight E.9 screens and the connections at 1440 px (${lang(locale)})`, async ({ browser }) => {
    test.setTimeout(420_000);
    const l = lang(locale);
    const { page, made, close } = await session(browser, { locale, width: 1440 });
    for (const [name, persona, path, ready] of SCREENS(made)) {
      await open(page, persona, path, ready);
      await shot(page, `e9-${name}-1440-${l}`);
    }
    await open(page, 'lsp_procurement_officer', `/backoffice/proc/supplier-quotation-comparison?record=${made.rfq.id}`, 'proc-compare-table');
    await page.getByTestId('proc-compare-table').evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => window.scrollBy(0, -96));
    await shot(page, `e9-05c-comparison-table-1440-${l}`);
    await open(page, 'lsp_procurement_approver', `/backoffice/proc/purchase-order-workspace?record=${made.po.id}&tab=match`, 'proc-matches');
    await shot(page, `e9-07b-order-match-1440-${l}`);
    await page.getByTestId('proc-match-lines').first().evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => window.scrollBy(0, -96));
    await shot(page, `e9-07d-order-match-lines-1440-${l}`);
    await open(page, 'lsp_procurement_officer', `/backoffice/proc/purchase-order-workspace?record=${made.po.id}&tab=budget`, 'proc-order-budget');
    await shot(page, `e9-07c-order-budget-1440-${l}`);
    await open(page, 'lsp_storekeeper', `/backoffice/proc/goods-service-receipt?order=${made.po.id}`, 'proc-receipt-form');
    await shot(page, `e9-08b-receipt-form-1440-${l}`);
    await open(page, 'lsp_procurement_officer', `/backoffice/proc/supplier-quotation-comparison?record=${made.rfq2.id}`, 'proc-comparison');
    await shot(page, `e9-05b-comparison-open-1440-${l}`);
    // E.8 connections.
    await open(page, 'manager', '/backoffice/sup/supplier-360-workspace?record=sup_lsp_ravi&tab=orders', 'proc-supplier-panel');
    await shot(page, `e9-20-supplier-360-orders-1440-${l}`);
    await open(page, 'lsp_finance_controller', `/backoffice/sup/supplier-bill-workspace?record=${made.bill.id}`, 'pay-bill-procurement-hold');
    await shot(page, `e9-21-bill-held-1440-${l}`);
    await open(page, 'manager', `/backoffice/sup/supplier-bill-workspace?record=${made.bill.id}`, 'proc-bill-match');
    await page.getByTestId('proc-bill-match').scrollIntoViewIfNeeded();
    await shot(page, `e9-22-bill-match-panel-1440-${l}`);
    await open(page, 'lsp_procurement_approver', '/backoffice/home/my-tasks', 'my-tasks');
    await shot(page, `e9-23-approver-tasks-1440-${l}`);
    await open(page, 'lsp_procurement_officer', '/backoffice/global/unified-search-results?q=Tower%20C', 'unified-search');
    await shot(page, `e9-24-search-1440-${l}`);
    await close();
  });

  test(`320 px with 200 % text (${lang(locale)}): viewport shots, nothing clipped, references whole`, async ({ browser }) => {
    test.setTimeout(420_000);
    const l = lang(locale);
    const { page, made, close } = await session(browser, { locale, width: 320, textScale2: true });
    const phone: Array<[string, string, string, string, string[]]> = [
      ['e9-01-overview', 'lsp_procurement_approver', '/backoffice/proc/procurement-overview', 'proc-overview', ['proc-kpis', 'proc-committed']],
      ['e9-02-requests', 'lsp_procurement_officer', '/backoffice/proc/purchase-request-list', 'proc-request-list', ['proc-request-list']],
      ['e9-03-request', 'lsp_procurement_officer', '/backoffice/proc/purchase-request-workspace?record=prq_lsp_0001', 'proc-request-workspace', ['proc-request-lines']],
      ['e9-05-comparison', 'lsp_procurement_officer', `/backoffice/proc/supplier-quotation-comparison?record=${made.rfq.id}`, 'proc-comparison', ['proc-compare-list', 'proc-selection']],
      ['e9-06-orders', 'lsp_procurement_officer', '/backoffice/proc/purchase-orders-list', 'proc-order-list', ['proc-commitments', 'proc-order-list']],
      ['e9-07-order', 'lsp_procurement_approver', `/backoffice/proc/purchase-order-workspace?record=${made.po.id}`, 'proc-order-workspace', ['proc-order-lines']],
      ['e9-07b-order-match', 'lsp_procurement_approver', `/backoffice/proc/purchase-order-workspace?record=${made.po.id}&tab=match`, 'proc-matches', ['proc-matches', 'proc-exception']],
      ['e9-08-receipt-form', 'lsp_storekeeper', `/backoffice/proc/goods-service-receipt?order=${made.po.id}`, 'proc-receipt-form', ['proc-receipt-line-0']],
    ];
    for (const [name, persona, path, ready, parts] of phone) {
      await open(page, persona, path, ready);
      expect(await layoutProblems(page), `${name} ${l}`).toEqual([]);
      expect(await brokenReferences(page), `${name} ${l}`).toEqual([]);
      await page.evaluate(() => window.scrollTo(0, 0));
      await shot(page, `${name}-200pct-320-${l}`);
      for (const p of parts) {
        const el = page.getByTestId(p).first();
        if (!(await el.count())) continue;
        await el.evaluate((e) => e.scrollIntoView({ block: 'start' }));
        await page.evaluate(() => window.scrollBy(0, -80));
        await shot(page, `${name}-${p.replace(/^proc-/, '')}-200pct-320-${l}`);
      }
    }
    await close();
  });
}

test('dark mode, 1440 px (en): overview, comparison, order and its match', async ({ browser }) => {
  test.setTimeout(300_000);
  const { page, made, close } = await session(browser, { locale: 'en-PK', width: 1440, dark: true });
  for (const [name, persona, path, ready] of [...SCREENS(made).filter(([n]) => ['01-overview', '05-comparison', '07-order'].includes(n)), ['07b-order-match', 'lsp_procurement_approver', `/backoffice/proc/purchase-order-workspace?record=${made.po.id}&tab=match`, 'proc-matches'] as [string, string, string, string]]) {
    await open(page, persona, path, ready);
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('dark') || document.documentElement.getAttribute('data-theme') === 'dark')).toBe(true);
    await shot(page, `e9-${name}-dark-1440-en`);
  }
  await close();
});

test('the boundaries, 1440 px (en): no approval of one’s own order; a hidden request; budget vs actual with commitments (test-only reader) and without', async ({ browser }) => {
  test.setTimeout(300_000);
  const { page, made, close } = await session(browser, { locale: 'en-PK', width: 1440 });
  // The matcher cannot approve the exception she raised (she holds no approval permission either).
  await open(page, 'lsp_invoice_matcher', `/backoffice/proc/purchase-order-workspace?record=${made.po.id}&tab=match`, 'proc-matches');
  await expect(page.getByTestId('proc-exception-approve')).toHaveCount(0);
  await shot(page, 'e9-40-matcher-own-exception-1440-en');
  await open(page, 'lsp_storekeeper', '/backoffice/proc/purchase-request-workspace?record=prq_lsp_0002', 'state-not-found');
  await shot(page, 'e9-41-hidden-request-1440-en');
  await open(page, 'lsp_budget_holder', '/backoffice/proc/procurement-overview', 'access-outcome');
  await shot(page, 'e9-42-no-procurement-access-1440-en');
  await open(page, 'lsp_finance_controller', '/backoffice/exp/budget-vs-actual', 'pay-bva');
  await shot(page, 'e9-43-bva-without-commitments-1440-en');
  // A test-only reader of budgets and orders (Playwright's build only): commitments under each budget.
  await open(page, 'res_e9qa_budget_controller', '/backoffice/exp/budget-vs-actual', 'proc-bva-committed');
  await page.getByTestId('proc-bva-committed').first().scrollIntoViewIfNeeded();
  await shot(page, 'e9-44-bva-with-commitments-1440-en');
  await close();
});
