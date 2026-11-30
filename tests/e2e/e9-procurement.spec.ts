import type { Page, TestInfo } from '@playwright/test';
import { scanA11y } from '../support/axe';
import { BO, expect, seed, test, type Locale, type PersonaId } from '../support/fixtures';
import { brokenReferences, focusWalk, layoutProblems, orphanSeparators, splitCurrencies } from '../support/layout';
import { VIEWPORTS } from '../support/viewports';

/**
 * Gate E.9 (candidate): procurement in the office app, with Larkspur's fictional people: Sidra Farooq
 * (procurement officer: the maker), Taimur Rafiq (procurement approver: the checker), Yasir Nawaz (storekeeper,
 * Larkspur Heights only), Sobia Hanif (invoice matcher), and E.8's Faiza Noor (bills) and Zubair Ansari (bill
 * approval). The server's rules are tested in procurement.api.test.ts; these tests check the screens carry them.
 * The demo's business date is Monday 26 October 2026.
 */
const LK = 'tnt_larkspur';
const PHONE = { width: 320, height: 700 };
const OFFICE_HEADER = '[data-testid="app-header"]';
const OFFICE_BAR = '[data-testid="bottom-nav"]';
const STAFF: Record<string, string> = { lsp_procurement_officer: 'usr_lsp_0040', lsp_procurement_approver: 'usr_lsp_0041', lsp_storekeeper: 'usr_lsp_0042', lsp_invoice_matcher: 'usr_lsp_0043', lsp_accounts: 'usr_lsp_0006', lsp_finance_controller: 'usr_lsp_0007', lsp_project_manager: 'usr_lsp_0005', manager: 'usr_lsp_0001' };
const OFFICE_DISPLAY = (principal: string) => `pref:display:v1:backoffice:${LK}:${principal}`;
const as = (id: string) => id as PersonaId;
const lang = (locale: Locale) => (locale === 'ur-PK' ? 'ur' : 'en');

const onboarding = (persona: string) =>
  JSON.stringify({ profile: { tenantId: LK, personaId: persona, app: 'backoffice', welcomeDecision: 'declined', autoOffer: false, seenModules: ['lab'], updatedAt: '2026-10-26T00:00:00Z' }, progress: {} });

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

async function office(page: Page, persona: string, path: string, ready: string) {
  await become(page, persona);
  await page.goto(`${BO}${path}`);
  await expect(page.getByTestId(ready).first()).toBeVisible();
}

async function start(page: Page, persona = 'lsp_procurement_officer', locale: Locale = 'en-PK') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2026-10-26T15:10:00+05:00'));
  await seed(page, { persona: as(persona), locale });
}

async function axe(page: Page, testInfo: TestInfo, label: string) {
  const { violations } = await scanA11y(page, testInfo, label);
  expect(violations, label).toEqual([]);
}

const overflowOf = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const recordOf = (page: Page) => new URL(page.url()).searchParams.get('record')!;
const scale200 = async (page: Page) => {
  for (const principal of Object.values(STAFF)) await page.addInitScript(({ key }) => localStorage.setItem(key, JSON.stringify({ version: 2, textScale: 2, chosenAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' })), { key: OFFICE_DISPLAY(principal) });
};

async function pick(page: Page, testId: string, text: string, option: RegExp) {
  const input = page.getByTestId(testId).locator('input');
  await input.click();
  await input.fill(text);
  await page.getByRole('option', { name: option }).first().click();
}

/** A request through the app's own mock transport, as the person signed in (to prepare state; never to test a rule). */
async function api<T = unknown>(page: Page, persona: string, method: 'GET' | 'POST', path: string, body: Record<string, unknown> = {}): Promise<T> {
  await become(page, persona);
  await page.goto(`${BO}/backoffice/global/my-access`);
  await page.locator('main h1').first().waitFor();
  return page.evaluate(async ({ method, path, body }) => window.__prototype!.transport.request({ method, path, ...(method === 'POST' ? { body } : {}) }), { method, path, body }) as Promise<T>;
}

const QUOTE = { name: 'Demo quotation (fictional).pdf', kind: 'other', size: 1000, sample: true };
const NOTE = { name: 'Demo delivery note (fictional).pdf', kind: 'receipt', size: 1000, sample: true };
const INVOICE = { name: 'Demo invoice (fictional).pdf', kind: 'invoice', size: 1000, sample: true };
type Rfq = { id: string; lines: Array<{ id: string }>; quotes: Array<{ id: string; supplier: { id: string } }> };
type Po = { id: string; ref: string; lines: Array<{ id: string }> };

/** The procurement chain up to an issued order with a part receipt, made through the API by the people whose work it is. */
async function issuedOrder(page: Page, opts: { receipt?: boolean } = {}) {
  await api(page, 'lsp_procurement_approver', 'POST', '/purchase-requests/prq_lsp_0001/approve');
  const rfq = await api<Rfq>(page, 'lsp_procurement_officer', 'POST', '/rfqs', { prId: 'prq_lsp_0001', supplierIds: ['sup_lsp_ravi', 'sup_lsp_margalla'], responseDue: '2026-11-02' });
  const quote = (supplierId: string, prices: string[], no: string) => page.evaluate(async ({ id, body }) => window.__prototype!.transport.request({ method: 'POST', path: `/rfqs/${id}/quotes`, body }), { id: rfq.id, body: { supplierId, supplierQuoteNo: no, quotedOn: '2026-10-25', validUntil: '2026-11-30', deliveryDays: 10, lines: rfq.lines.map((l, i) => ({ rfqLineId: l.id, unitPrice: prices[i] })), evidence: QUOTE } }) as Promise<Rfq>;
  await quote('sup_lsp_ravi', ['1235.00', '268000.00'], 'RCT-Q-118');
  const quoted = await quote('sup_lsp_margalla', ['1250.00', '262500.00'], 'MSW-Q-2207');
  const ravi = quoted.quotes.find((q) => q.supplier.id === 'sup_lsp_ravi')!;
  await page.evaluate(async ({ id, quoteId }) => window.__prototype!.transport.request({ method: 'POST', path: `/rfqs/${id}/select`, body: { quoteId, reason: 'Ravi delivers both items from one depot, a week earlier.' } }), { id: rfq.id, quoteId: ravi.id });
  const po = (await page.evaluate(async ({ id }) => window.__prototype!.transport.request({ method: 'POST', path: '/purchase-orders', body: { rfqId: id, deliverBy: '2026-11-20' } }), { id: rfq.id })) as Po;
  await page.evaluate(async ({ id }) => window.__prototype!.transport.request({ method: 'POST', path: `/purchase-orders/${id}/submit`, body: {} }), { id: po.id });
  await api(page, 'lsp_procurement_approver', 'POST', `/purchase-orders/${po.id}/approve`);
  await api(page, 'lsp_procurement_officer', 'POST', `/purchase-orders/${po.id}/issue`);
  if (opts.receipt !== false) await api(page, 'lsp_storekeeper', 'POST', `/purchase-orders/${po.id}/receipts`, { receivedOn: '2026-10-26', lines: [{ poLineId: po.lines[0]!.id, quantity: '1500' }, { poLineId: po.lines[1]!.id, quantity: '10' }], evidence: NOTE });
  return { rfq, po };
}

test.describe('Gate E.9 — R3: request → RFQ → quotes → selection with a reason → order → receipt → bill matched three ways', () => {
  test('the chain through the screens, each step by its own person; the lowest quote is only marked; an over-receipt is refused at its line; a difference holds the bill until a second person approves the exception', async ({ page, consoleErrors }, testInfo) => {
    test.setTimeout(420_000);
    await start(page, 'lsp_procurement_approver');
    // Taimur approves Sidra's request (he never raised it).
    await page.goto(`${BO}/backoffice/proc/purchase-request-workspace?record=prq_lsp_0001`);
    await expect(page.getByTestId('proc-request-workspace')).toHaveAttribute('data-state', 'submitted');
    await page.getByTestId('proc-request-approve').click();
    await expect(page.getByTestId('proc-request-workspace')).toHaveAttribute('data-state', 'approved');
    await axe(page, testInfo, 'e9-request-approved');

    // Sidra raises the RFQ to two suppliers of the same legal entity (E.8's list).
    await office(page, 'lsp_procurement_officer', '/backoffice/proc/purchase-request-workspace?record=prq_lsp_0001', 'proc-request-workspace');
    await page.getByTestId('proc-request-raise-rfq').click();
    await expect(page.getByTestId('proc-rfq-drawer')).toBeVisible();
    await page.getByTestId('proc-rfq-save').click();
    await expect(page.getByTestId('proc-rfq-suppliers').getByText('Invite at least one supplier.')).toBeVisible();
    await page.getByTestId('proc-rfq-supplier-sup_lsp_ravi').click();
    await page.getByTestId('proc-rfq-supplier-sup_lsp_margalla').click();
    await page.getByTestId('proc-rfq-due').fill('2026-11-02');
    await axe(page, testInfo, 'e9-rfq-drawer');
    await page.getByTestId('proc-rfq-save').click();
    await expect(page.getByTestId('proc-comparison')).toHaveAttribute('data-state', 'open');
    const rfqId = recordOf(page);

    // Two quotes recorded from the suppliers' documents.
    for (const [supplier, no, prices] of [
      ['Ravi', 'RCT-Q-118', ['1235', '268000']],
      ['Margalla', 'MSW-Q-2207', ['1250', '262500']],
    ] as const) {
      await page.getByTestId('proc-record-quote').click();
      await expect(page.getByTestId('proc-quote-drawer')).toBeVisible();
      await pick(page, 'proc-quote-supplier', supplier, new RegExp(supplier));
      await page.getByTestId('proc-quote-no').fill(no);
      await page.getByTestId('proc-quote-valid').fill('2026-11-30');
      await page.getByTestId('proc-quote-days').fill('10');
      await page.getByTestId('proc-quote-price-0').fill(prices[0]);
      await page.getByTestId('proc-quote-price-1').fill(prices[1]);
      await page.getByTestId('proc-quote-evidence-sample').click();
      await page.getByTestId('proc-quote-save').click();
      await expect(page.getByTestId('proc-quote-drawer')).toHaveCount(0);
    }
    // The table (wide) marks the lowest total; nothing is selected for her.
    await expect(page.getByTestId('proc-compare-table')).toBeVisible();
    await expect(page.locator('[data-testid="proc-compare-total"]')).toHaveCount(2);
    await expect(page.locator('[data-testid="proc-quote"][data-lowest="true"]')).toContainText('Margalla');
    await expect(page.getByTestId('proc-select').locator('input[type="radio"]:checked')).toHaveCount(0);
    await axe(page, testInfo, 'e9-comparison');
    // A selection needs a quote and a reason.
    await page.getByTestId('proc-select-save').click();
    await expect(page.getByTestId('proc-select').getByText('Choose the quote to select. Nothing is chosen for you.')).toBeVisible();
    await page.getByTestId('proc-select-quote').getByText('Ravi Cement Traders (Demo)').click();
    await page.getByTestId('proc-select-reason').fill('Ravi delivers both items from one depot, a week earlier.');
    await page.getByTestId('proc-select-save').click();
    await expect(page.getByTestId('proc-selection')).toHaveAttribute('data-lowest', 'false');

    // The draft order, submitted by Sidra, approved by Taimur, issued by Sidra.
    await page.getByTestId('proc-create-po').click();
    await page.getByTestId('proc-po-deliver').fill('2026-11-20');
    await page.getByTestId('proc-po-save').click();
    await expect(page.getByTestId('proc-order-workspace')).toHaveAttribute('data-state', 'draft');
    const poId = recordOf(page);
    await page.getByTestId('proc-order-submit').click();
    await expect(page.getByTestId('proc-order-workspace')).toHaveAttribute('data-state', 'submitted');
    await expect(page.getByTestId('proc-order-approve')).toHaveCount(0);
    await expect(page.getByTestId('proc-blocked')).toHaveAttribute('data-reason', 'no_permission');
    await office(page, 'lsp_procurement_approver', `/backoffice/proc/purchase-order-workspace?record=${poId}`, 'proc-order-workspace');
    await page.getByTestId('proc-order-approve').click();
    await expect(page.getByTestId('proc-order-workspace')).toHaveAttribute('data-state', 'approved');
    await expect(page.getByTestId('po-state')).toContainText('Approved — committed, not an expense');
    await expect(page.getByTestId('proc-order-immutable')).toBeVisible();
    await office(page, 'lsp_procurement_officer', `/backoffice/proc/purchase-order-workspace?record=${poId}`, 'proc-order-workspace');
    await expect(page.getByTestId('proc-order-edit')).toHaveCount(0);
    await page.getByTestId('proc-order-issue').click();
    await expect(page.getByTestId('proc-order-workspace')).toHaveAttribute('data-state', 'issued');
    await axe(page, testInfo, 'e9-order-issued');

    // Yasir receives part of it; one thousandth over what remains is refused at its line, nothing is recorded.
    await office(page, 'lsp_storekeeper', `/backoffice/proc/goods-service-receipt?order=${poId}`, 'proc-receipt-form');
    await page.getByTestId('proc-receipt-qty-0').fill('2400.001');
    await page.getByTestId('proc-receipt-on').fill('2026-10-26');
    await page.getByTestId('proc-receipt-evidence-sample').click();
    await page.getByTestId('proc-receipt-save').click();
    await expect(page.getByTestId('proc-receipt-error-0')).toContainText('Only 2400.000 remain to receive on this line.');
    await axe(page, testInfo, 'e9-receipt-over');
    await page.getByTestId('proc-receipt-qty-0').fill('1500');
    await page.getByTestId('proc-receipt-qty-1').fill('10');
    await page.getByTestId('proc-receipt-save').click();
    await expect(page.getByTestId('proc-order-workspace')).toBeVisible();
    await expect(page.getByTestId('receipt-state')).toHaveAttribute('data-state', 'partial');

    // Faiza records the supplier's bill in payables (E.8); it charges more for the steel than the order's price.
    const bill = await api<{ id: string }>(page, 'lsp_accounts', 'POST', '/supplier-bills', { legalEntityId: 'le_larkspur', supplierId: 'sup_lsp_ravi', kind: 'standard', supplierInvoiceNo: 'RCT-INV-4699', invoiceDate: '2026-10-26', dueDate: '2026-11-25', lines: [{ description: 'Cement and steel, Tower C slab 6', category: 'materials', costCentreId: 'cc_heights', amount: '4552500' }], evidence: INVOICE });
    await api(page, 'lsp_accounts', 'POST', `/supplier-bills/${bill.id}/submit`);
    // Sobia matches it: a difference, so an exception is needed.
    await office(page, 'lsp_invoice_matcher', `/backoffice/proc/purchase-order-workspace?record=${poId}&tab=match`, 'proc-order-workspace');
    await page.getByTestId('proc-order-match').click();
    await expect(page.getByTestId('proc-match-drawer')).toBeVisible();
    await pick(page, 'proc-match-bill-select', 'RCT-INV-4699', /RCT-INV-4699/);
    await page.getByTestId('proc-match-qty-0').fill('1500');
    await page.getByTestId('proc-match-amount-0').fill('1852500');
    await page.getByTestId('proc-match-qty-1').fill('10');
    await page.getByTestId('proc-match-amount-1').fill('2700000');
    await expect(page.getByTestId('proc-match-allocated')).toContainText('4,552,500');
    await axe(page, testInfo, 'e9-match-drawer');
    await page.getByTestId('proc-match-save').click();
    const match = page.locator('[data-testid="proc-match"][data-n="1"]');
    await expect(match).toHaveAttribute('data-status', 'exception_required');
    await expect(match.locator('[data-testid="proc-match-line"][data-issues="price_differs"]')).toBeVisible();
    await expect(match.getByTestId('proc-match-hold')).toBeVisible();
    await match.getByTestId('proc-match-raise').click();
    await page.getByRole('alertdialog').locator('textarea').fill('Supplier invoiced the November steel price; agreed with the site by phone.');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Raise an exception' }).click();
    await expect(match).toHaveAttribute('data-status', 'exception_pending');
    await expect(match.getByTestId('proc-exception-approve')).toHaveCount(0);

    // Zubair cannot approve the bill yet; he is told why in words.
    await office(page, 'lsp_finance_controller', `/backoffice/sup/supplier-bill-workspace?record=${bill.id}`, 'pay-bill-workspace');
    await expect(page.getByTestId('pay-bill-procurement-hold')).toBeVisible();
    await expect(page.getByTestId('pay-bill-approve')).toHaveCount(0);
    await axe(page, testInfo, 'e9-bill-held');

    // Taimur approves the exception; then Zubair approves the bill: an obligation, nothing paid or posted.
    await office(page, 'lsp_procurement_approver', `/backoffice/proc/purchase-order-workspace?record=${poId}&tab=match`, 'proc-order-workspace');
    await page.locator('[data-testid="proc-match"][data-n="1"]').getByTestId('proc-exception-approve').click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Approve the exception' }).click();
    await expect(page.locator('[data-testid="proc-match"][data-n="1"]')).toHaveAttribute('data-status', 'exception_approved');
    await office(page, 'lsp_finance_controller', `/backoffice/sup/supplier-bill-workspace?record=${bill.id}`, 'pay-bill-workspace');
    await expect(page.getByTestId('pay-bill-procurement-hold')).toHaveCount(0);
    await page.getByTestId('pay-bill-approve').click();
    await expect(page.getByTestId('pay-bill-workspace')).toHaveAttribute('data-state', 'approved');
    await expect(page.getByTestId('settlement-state').first()).toContainText('Not settled — no evidence');
    // The order's commitment falls by the approved bill; the rest stays "Committed — not an expense".
    await office(page, 'lsp_procurement_officer', `/backoffice/proc/purchase-order-workspace?record=${poId}&tab=budget`, 'proc-order-workspace');
    await expect(page.getByTestId('proc-order-budget')).toContainText('3,369,500');
    expect(rfqId.startsWith('rfq_')).toBe(true);
    expect(consoleErrors).toEqual([]);
  });

  test('a double press of "Save as draft" makes one request (one key per logical create)', async ({ page, consoleErrors }) => {
    await start(page);
    await page.goto(`${BO}/backoffice/proc/purchase-request-list?drawer=new`);
    await expect(page.getByTestId('proc-request-drawer')).toBeVisible();
    // No project chosen: said at the field before anything is sent (a project the reader cannot use is a 404 on the server).
    await page.getByTestId('proc-request-save').click();
    await expect(page.getByTestId('proc-request-drawer').getByText('Choose a project from your list.')).toBeVisible();
    await pick(page, 'proc-request-project-select', 'Gardens', /Larkspur Gardens/);
    await page.getByTestId('proc-request-title').fill('Double press check, Block D');
    await page.getByTestId('proc-request-needed').fill('2026-12-01');
    await page.getByTestId('proc-request-justification').fill('Checking one key per create.');
    await page.getByTestId('proc-line-0-description').fill('Kerb stones');
    await page.getByTestId('proc-line-0-category').locator('button').first().click();
    await page.getByRole('option', { name: /^Materials$/ }).click();
    await page.getByTestId('proc-line-0-uom').locator('button').first().click();
    await page.getByRole('option', { name: /^Pieces$/ }).click();
    await page.getByTestId('proc-line-0-quantity').fill('600');
    await page.getByTestId('proc-line-0-price').fill('350');
    await expect(page.getByTestId('proc-request-form-total')).toContainText('210,000');
    await page.getByTestId('proc-request-save').dblclick();
    await expect(page.getByTestId('proc-request-workspace')).toHaveAttribute('data-state', 'draft');
    await page.goto(`${BO}/backoffice/proc/purchase-request-list?q=Double%20press`);
    await expect(page.getByTestId('proc-request')).toHaveCount(1);
    expect(consoleErrors).toEqual([]);
  });
});

test('a double press of "Record the receipt" records one receipt, not two deliveries', async ({ page, consoleErrors }) => {
  test.setTimeout(240_000);
  await start(page);
  const { po } = await issuedOrder(page, { receipt: false });
  await office(page, 'lsp_storekeeper', `/backoffice/proc/goods-service-receipt?order=${po.id}`, 'proc-receipt-form');
  await page.getByTestId('proc-receipt-qty-0').fill('600');
  await page.getByTestId('proc-receipt-on').fill('2026-10-26');
  await page.getByTestId('proc-receipt-evidence-sample').click();
  await page.getByTestId('proc-receipt-save').dblclick();
  await expect(page.getByTestId('proc-order-workspace')).toBeVisible();
  await page.goto(`${BO}/backoffice/proc/goods-service-receipt`);
  await expect(page.getByTestId('proc-receipt-list')).toBeVisible();
  await expect(page.getByTestId('proc-receipt')).toHaveCount(1);
  expect(consoleErrors).toEqual([]);
});

test.describe('Gate E.9 — maker ≠ checker, scope and no oracle on screen; figures open their records', () => {
  test('the Heights storekeeper sees Heights only; a hidden record and an invented one look the same; a wrong kind of id too', async ({ page, consoleErrors }) => {
    await start(page, 'lsp_storekeeper');
    await page.goto(`${BO}/backoffice/proc/purchase-request-list`);
    await expect(page.getByTestId('proc-request-list')).toBeVisible();
    const projects = await page.getByTestId('proc-request').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('data-project')))]);
    expect(projects).toEqual(['prj_heights']);
    await expect(page.getByTestId('proc-new-request')).toHaveCount(0);
    await page.goto(`${BO}/backoffice/proc/purchase-request-workspace?record=prq_lsp_0002`);
    await expect(page.getByTestId('state-not-found')).toBeVisible();
    const hidden = await page.locator('main').innerText();
    await page.goto(`${BO}/backoffice/proc/purchase-request-workspace?record=prq_never_issued_e9`);
    await expect(page.getByTestId('state-not-found')).toBeVisible();
    expect(await page.locator('main').innerText()).toBe(hidden);
    await page.goto(`${BO}/backoffice/proc/purchase-request-workspace?record=pco_n0001`);
    await expect(page.getByTestId('state-not-found')).toBeVisible();
    await page.goto(`${BO}/backoffice/proc/purchase-order-workspace`);
    await expect(page.getByTestId('proc-choose-record')).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test('a person without procurement gets the access outcome in words; another developer without the module too; Nadia and Mehwish read without acting', async ({ page, consoleErrors }) => {
    await start(page, 'lsp_budget_holder');
    await page.goto(`${BO}/backoffice/proc/procurement-overview`);
    await expect(page.getByTestId('access-outcome')).toBeVisible();
    await expect(page.getByTestId('proc-overview')).toHaveCount(0);
    await office(page, 'lsp_project_manager', '/backoffice/proc/purchase-request-workspace?record=prq_lsp_0001', 'proc-request-workspace');
    await expect(page.getByTestId('proc-request-approve')).toHaveCount(0);
    await expect(page.getByTestId('proc-blocked')).toHaveAttribute('data-reason', 'no_permission');
    // Supplier 360's purchase orders tab now shows procurement for a reader who may see it.
    await page.goto(`${BO}/backoffice/sup/supplier-360-workspace?record=sup_lsp_ravi&tab=orders`);
    await expect(page.getByTestId('proc-supplier-panel')).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test('every overview figure opens exactly its records; the approver’s own work leads to his tasks', async ({ page, consoleErrors }, testInfo) => {
    await start(page, 'lsp_procurement_approver');
    await page.goto(`${BO}/backoffice/proc/procurement-overview`);
    await expect(page.getByTestId('proc-overview')).toBeVisible();
    await axe(page, testInfo, 'e9-overview');
    const tile = page.getByTestId('proc-kpi-pr-submitted');
    const label = (await tile.getAttribute('aria-label')) ?? (await tile.innerText());
    await tile.click();
    await expect(page).toHaveURL(/purchase-request-list\?.*state=submitted/);
    await expect(page.getByTestId('proc-request-list')).toBeVisible();
    const states = await page.getByTestId('proc-request').evaluateAll((els) => els.map((e) => e.getAttribute('data-state')));
    expect(states.every((s) => s === 'submitted')).toBe(true);
    expect(label).toContain(String(states.length));
    await page.goBack();
    await page.getByTestId('proc-mine-requests').click();
    await expect(page).toHaveURL(/my-tasks\?kind=pr_approval/);
    await expect(page.locator('[data-testid="task-row"][data-kind="pr_approval"]')).toHaveCount(2);
    expect(consoleErrors).toEqual([]);
  });

  test('budget vs actual shows nothing of orders to a budget reader without procurement; E.8’s copy says so in words', async ({ page, consoleErrors }) => {
    await start(page, 'lsp_finance_controller');
    await api(page, 'lsp_finance_controller', 'POST', '/budgets/bud_lsp_heights_fy27/versions/1/approve');
    await issuedOrder(page, { receipt: false });
    await office(page, 'lsp_finance_controller', '/backoffice/exp/budget-vs-actual', 'pay-bva');
    await expect(page.getByTestId('proc-bva-committed')).toHaveCount(0);
    await expect(page.getByTestId('pay-bva-posting')).toContainText('shown only to people who may also see purchasing');
    expect(consoleErrors).toEqual([]);
  });
});

test.describe('Gate E.9 — test-only principals (Playwright build only): one person holding both sides; commitments in budget vs actual', () => {
  test('a person holding both sides of the order pair is told in words that they may not approve their own order', async ({ page, consoleErrors }) => {
    test.setTimeout(240_000);
    await start(page);
    const maker = 'res_e9qa_both_hats';
    const pr = await api<{ id: string }>(page, maker, 'POST', '/purchase-requests', { projectId: 'prj_heights', title: 'Safety helmets for Tower C', neededBy: '2026-11-15', justification: 'New crew starts in November (demo).', lines: [{ description: 'Safety helmets', category: 'site_running', uom: 'piece', quantity: '40', estimatedUnitPrice: '950' }] });
    await page.evaluate(async ({ id }) => window.__prototype!.transport.request({ method: 'POST', path: `/purchase-requests/${id}/submit`, body: {} }), { id: pr.id });
    await page.goto(`${BO}/backoffice/proc/purchase-request-workspace?record=${pr.id}`);
    await expect(page.getByTestId('proc-blocked')).toHaveAttribute('data-reason', 'own_request');
    await expect(page.getByTestId('proc-request-approve')).toHaveCount(0);
    await api(page, 'lsp_procurement_approver', 'POST', `/purchase-requests/${pr.id}/approve`);
    const rfq = await api<Rfq>(page, maker, 'POST', '/rfqs', { prId: pr.id, supplierIds: ['sup_lsp_ravi'], responseDue: '2026-11-02' });
    const quoted = (await page.evaluate(async ({ id, body }) => window.__prototype!.transport.request({ method: 'POST', path: `/rfqs/${id}/quotes`, body }), { id: rfq.id, body: { supplierId: 'sup_lsp_ravi', supplierQuoteNo: 'RCT-Q-201', quotedOn: '2026-10-25', validUntil: '2026-11-30', deliveryDays: 5, lines: rfq.lines.map((l) => ({ rfqLineId: l.id, unitPrice: '900' })), evidence: QUOTE } })) as Rfq;
    await page.evaluate(async ({ id, quoteId }) => window.__prototype!.transport.request({ method: 'POST', path: `/rfqs/${id}/select`, body: { quoteId, reason: 'The only quote, within the estimate.' } }), { id: rfq.id, quoteId: quoted.quotes[0]!.id });
    const po = (await page.evaluate(async ({ id }) => window.__prototype!.transport.request({ method: 'POST', path: '/purchase-orders', body: { rfqId: id, deliverBy: '2026-11-10' } }), { id: rfq.id })) as Po;
    await page.evaluate(async ({ id }) => window.__prototype!.transport.request({ method: 'POST', path: `/purchase-orders/${id}/submit`, body: {} }), { id: po.id });
    await page.goto(`${BO}/backoffice/proc/purchase-order-workspace?record=${po.id}`);
    await expect(page.getByTestId('proc-order-workspace')).toHaveAttribute('data-state', 'submitted');
    await expect(page.getByTestId('proc-blocked')).toHaveAttribute('data-reason', 'own_order');
    await expect(page.getByTestId('proc-order-approve')).toHaveCount(0);
    expect(consoleErrors).toEqual([]);
  });

  test('a reader of budgets and orders sees "Committed — not an expense" under budget vs actual; Zubair (no procurement) does not', async ({ page, consoleErrors }, testInfo) => {
    test.setTimeout(240_000);
    await start(page);
    await api(page, 'lsp_finance_controller', 'POST', '/budgets/bud_lsp_heights_fy27/versions/1/approve');
    await issuedOrder(page, { receipt: false });
    await office(page, 'res_e9qa_budget_controller', '/backoffice/exp/budget-vs-actual', 'pay-bva');
    const committed = page.locator('[data-testid="proc-bva-committed"][data-cc="cc_heights"]');
    await expect(committed).toBeVisible();
    await expect(committed.getByTestId('proc-bva-committed-total')).toContainText('7,922,000');
    await expect(committed).toContainText('Committed — not an expense');
    await axe(page, testInfo, 'e9-bva-committed');
    await office(page, 'lsp_finance_controller', '/backoffice/exp/budget-vs-actual', 'pay-bva');
    await expect(page.getByTestId('proc-bva-committed')).toHaveCount(0);
    expect(consoleErrors).toEqual([]);
  });
});

test.describe('Gate E.9 — amendments, the tour, E.13 connections', () => {
  test('an issued order is amended, not edited; Taimur approves the amendment someone else made', async ({ page, consoleErrors }, testInfo) => {
    test.setTimeout(240_000);
    await start(page);
    const { po } = await issuedOrder(page);
    await office(page, 'lsp_procurement_officer', `/backoffice/proc/purchase-order-workspace?record=${po.id}`, 'proc-order-workspace');
    await page.getByTestId('proc-order-amend').click();
    await expect(page.getByTestId('proc-amend-drawer')).toBeVisible();
    await page.getByTestId('proc-amend-qty-0').fill('1000');
    await page.getByTestId('proc-amend-reason').fill('Less cement needed');
    await page.getByTestId('proc-amend-save').click();
    await expect(page.getByTestId('proc-amend-line-0').getByText('Not below 1500.000 (already received or billed).')).toBeVisible();
    await page.getByTestId('proc-amend-qty-0').fill('2600');
    await page.getByTestId('proc-amend-reason').fill('Slab 6 redesign adds 200 bags');
    await page.getByTestId('proc-amend-save').click();
    await expect(page.getByTestId('proc-order-pending')).toBeVisible();
    await expect(page.getByTestId('proc-amendment-approve')).toHaveCount(0);
    await office(page, 'lsp_procurement_approver', `/backoffice/proc/purchase-order-workspace?record=${po.id}`, 'proc-order-workspace');
    await axe(page, testInfo, 'e9-amendment-pending');
    await page.getByTestId('proc-amendment-approve').click();
    await expect(page.getByTestId('proc-order-pending')).toHaveCount(0);
    await page.goto(`${BO}/backoffice/proc/purchase-order-workspace?record=${po.id}&tab=amendments`);
    await expect(page.locator('[data-testid="proc-amendment"][data-n="2"]')).toHaveAttribute('data-state', 'approved');
    expect(consoleErrors).toEqual([]);
  });

  test('the procurement tour starts from the overview, walks its steps and is replayable from the library', async ({ page, consoleErrors }) => {
    await start(page);
    await page.goto(`${BO}/backoffice/proc/procurement-overview`);
    await page.getByTestId('proc-tour-start').click();
    const card = page.getByTestId('tour-card');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Procurement in one place');
    for (let i = 0; i < 6; i++) {
      const next = card.getByRole('button', { name: /Next|Finish|Done/ });
      if (!(await next.count())) break;
      await next.first().click();
    }
    await page.goto(`${BO}/backoffice/help/tours`);
    await expect(page.getByText('Procurement').first()).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test('records reach E.13: search, favourite, related records and the approver’s tasks', async ({ page, consoleErrors }, testInfo) => {
    await start(page, 'lsp_procurement_approver');
    await page.goto(`${BO}/backoffice/global/unified-search-results?q=Street%20lighting`);
    const hit = page.locator('[data-testid="hub-search-group"][data-type="purchase_request"] a').first();
    await expect(hit).toBeVisible();
    await axe(page, testInfo, 'e9-search');
    await hit.click();
    await expect(page).toHaveURL(/purchase-request-workspace\?record=prq_lsp_0002/);
    await page.getByTestId('proc-favourite').click();
    await expect(page.getByTestId('proc-favourite')).toHaveAttribute('data-on', 'true');
    await page.goto(`${BO}/backoffice/global/favorites`);
    await expect(page.locator('[data-testid="favourite-row"][data-record="prq_lsp_0002"]')).toBeVisible();
    await page.goto(`${BO}/backoffice/home/my-tasks?kind=pr_approval`);
    await expect(page.locator('[data-testid="task-row"][data-record="prq_lsp_0002"]')).toHaveAttribute('data-mine', 'true');
    expect(consoleErrors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// Both languages, 1440 and 390 px, 320 px at 200 %, dark mode, the keyboard
// ---------------------------------------------------------------------------------------------

const SCREENS = (po: string, rfq: string): Array<[string, string, string, string]> => [
  ['overview', 'lsp_procurement_officer', '/backoffice/proc/procurement-overview', 'proc-overview'],
  ['requests', 'lsp_procurement_officer', '/backoffice/proc/purchase-request-list', 'proc-request-list'],
  ['request', 'lsp_procurement_approver', '/backoffice/proc/purchase-request-workspace?record=prq_lsp_0002', 'proc-request-workspace'],
  ['rfqs', 'lsp_procurement_officer', '/backoffice/proc/rfq-list', 'proc-rfq-list'],
  ['comparison', 'lsp_procurement_officer', `/backoffice/proc/supplier-quotation-comparison?record=${rfq}`, 'proc-comparison'],
  ['orders', 'lsp_procurement_officer', '/backoffice/proc/purchase-orders-list', 'proc-order-list'],
  ['order', 'lsp_procurement_officer', `/backoffice/proc/purchase-order-workspace?record=${po}`, 'proc-order-workspace'],
  ['receipts', 'lsp_storekeeper', '/backoffice/proc/goods-service-receipt', 'proc-receipts'],
  ['receipt-form', 'lsp_storekeeper', `/backoffice/proc/goods-service-receipt?order=${po}`, 'proc-receipt-form'],
];

for (const locale of ['en-PK', 'ur-PK'] as const) {
  test(`E.9 screens in ${lang(locale)}: axe at 1440 and 390 px, no sideways scroll`, async ({ page, consoleErrors }, testInfo) => {
    test.setTimeout(420_000);
    await start(page, 'lsp_procurement_officer', locale);
    const { po, rfq } = await issuedOrder(page);
    for (const [name, persona, path, ready] of SCREENS(po.id, rfq.id)) {
      await become(page, persona);
      for (const [vp, size] of [['1440', VIEWPORTS.desktop], ['390', VIEWPORTS.phone]] as const) {
        await page.setViewportSize(size);
        await page.goto(`${BO}${path}`);
        await expect(page.getByTestId(ready).first()).toBeVisible();
        if (locale === 'ur-PK') await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
        await axe(page, testInfo, `e9-${name}-${vp}-${locale}`);
        expect(await overflowOf(page), `${name} ${vp} ${locale}`).toBeLessThanOrEqual(0);
      }
    }
    expect(consoleErrors).toEqual([]);
  });

  test(`320 × 700, ${lang(locale)}, text 200 %: every E.9 screen reflows (lists instead of tables), references unbroken`, async ({ page, consoleErrors }) => {
    test.setTimeout(420_000);
    await page.setViewportSize(PHONE);
    await start(page, 'lsp_procurement_officer', locale);
    await scale200(page);
    const { po, rfq } = await issuedOrder(page);
    const found: Record<string, unknown> = {};
    for (const [name, persona, path, ready] of SCREENS(po.id, rfq.id)) {
      await become(page, persona);
      await page.goto(`${BO}${path}`);
      await expect(page.getByTestId(ready).first()).toBeVisible();
      const problems = await layoutProblems(page);
      const overflow = await overflowOf(page);
      const refs = await brokenReferences(page);
      // Wave 3 integration (Issue #35 §6, N1 and N2): no currency split from its amount, no separator alone on a line.
      const currencies = await splitCurrencies(page);
      const separators = await orphanSeparators(page);
      if (problems.length || overflow > 0 || refs.length || currencies.length || separators.length) found[name] = { problems, overflow, refs, currencies, separators };
    }
    expect(found, `${lang(locale)} 200 %`).toEqual({});
    // The comparison is a list here, not a table.
    await office(page, 'lsp_procurement_officer', `/backoffice/proc/supplier-quotation-comparison?record=${rfq.id}`, 'proc-comparison');
    await expect(page.getByTestId('proc-compare-table-wrap')).toBeHidden();
    await expect(page.getByTestId('proc-compare-list')).toBeVisible();
    // Drawers too.
    await office(page, 'lsp_invoice_matcher', `/backoffice/proc/purchase-order-workspace?record=${po.id}`, 'proc-order-workspace');
    await page.getByTestId('proc-order-match').click();
    await expect(page.getByTestId('proc-match-drawer')).toBeVisible();
    expect(await layoutProblems(page.getByTestId('proc-match-drawer')), `match drawer ${lang(locale)}`).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test(`dark mode (${lang(locale)}, 390 px): the main E.9 screens pass axe with nothing clipped`, async ({ page, consoleErrors }, testInfo) => {
    test.setTimeout(300_000);
    await page.setViewportSize(VIEWPORTS.phone);
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date('2026-10-26T15:10:00+05:00'));
    await seed(page, { persona: as('lsp_procurement_officer'), locale });
    const { po, rfq } = await issuedOrder(page);
    for (const [name, persona, path, ready] of SCREENS(po.id, rfq.id).filter(([n]) => ['overview', 'comparison', 'order', 'receipt-form'].includes(n))) {
      await become(page, persona);
      await page.goto(`${BO}${path}`);
      await expect(page.getByTestId(ready).first()).toBeVisible();
      await axe(page, testInfo, `e9-${name}-390-dark-${locale}`);
      expect(await layoutProblems(page), `${name} dark ${lang(locale)}`).toEqual([]);
    }
    expect(consoleErrors).toEqual([]);
  });
}

test('320 × 700, 200 %: the keyboard reaches every control of the order workspace, the comparison and the receipt form without the header or bar covering it', async ({ page, consoleErrors }) => {
  test.setTimeout(240_000);
  await page.setViewportSize(PHONE);
  await start(page);
  await scale200(page);
  const { po, rfq } = await issuedOrder(page);
  for (const [persona, path, ready] of [
    ['lsp_procurement_officer', `/backoffice/proc/purchase-order-workspace?record=${po.id}`, 'proc-order-workspace'],
    ['lsp_procurement_officer', `/backoffice/proc/supplier-quotation-comparison?record=${rfq.id}`, 'proc-comparison'],
    ['lsp_storekeeper', `/backoffice/proc/goods-service-receipt?order=${po.id}`, 'proc-receipt-form'],
    ['lsp_procurement_approver', '/backoffice/proc/procurement-overview', 'proc-overview'],
  ] as const) {
    await become(page, persona);
    await page.goto(`${BO}${path}`);
    await expect(page.getByTestId(ready).first()).toBeVisible();
    const stops = await focusWalk(page, { header: OFFICE_HEADER, bar: OFFICE_BAR, max: 80 });
    expect(stops.length, `${path}: controls reached`).toBeGreaterThan(2);
    expect(stops.filter((s) => s.issue), path).toEqual([]);
  }
  expect(consoleErrors).toEqual([]);
});
