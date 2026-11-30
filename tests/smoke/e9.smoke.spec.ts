import type { Page } from '@playwright/test';
import { BO, expect, seed, test, type PersonaId } from '../support/fixtures';

/**
 * Gate E.9 (candidate) Firefox and WebKit smoke: the procurement screens open for their people, the order's
 * maker cannot approve it, an over-receipt is refused at its line, the comparison marks the lowest total without
 * choosing it, Urdu is right-to-left, and a hidden record looks like an invented one.
 */
const LK = 'tnt_larkspur';
const onboarding = (persona: string) =>
  JSON.stringify({ profile: { tenantId: LK, personaId: persona, app: 'backoffice', welcomeDecision: 'declined', autoOffer: false, seenModules: ['lab'], updatedAt: '2026-10-26T00:00:00Z' }, progress: {} });

async function become(page: Page, persona: string) {
  if (!page.url().startsWith(BO)) await page.goto(`${BO}/backoffice/global/my-access`);
  await page.evaluate(({ persona, value, tenant }) => {
    localStorage.setItem('demo:session:backoffice', JSON.stringify({ personaId: persona, projectId: 'all' }));
    localStorage.setItem(`onboarding:v1:${tenant}:${persona}:backoffice`, value);
  }, { persona, value: onboarding(persona), tenant: LK });
}

async function api<T = unknown>(page: Page, persona: string, path: string, body: Record<string, unknown> = {}): Promise<T> {
  await become(page, persona);
  await page.goto(`${BO}/backoffice/global/my-access`);
  await page.locator('main h1').first().waitFor();
  return page.evaluate(async ({ path, body }) => window.__prototype!.transport.request({ method: 'POST', path, body }), { path, body }) as Promise<T>;
}

type Rfq = { id: string; lines: Array<{ id: string }>; quotes: Array<{ id: string; supplier: { id: string } }> };

/** An approved request, an RFQ with two quotes; optionally the order submitted by its maker. */
async function chain(page: Page, untilPo: boolean) {
  await api(page, 'lsp_procurement_approver', '/purchase-requests/prq_lsp_0001/approve');
  const rfq = await api<Rfq>(page, 'lsp_procurement_officer', '/rfqs', { prId: 'prq_lsp_0001', supplierIds: ['sup_lsp_ravi', 'sup_lsp_margalla'], responseDue: '2026-11-02' });
  const q = (supplierId: string, prices: string[]) => page.evaluate(async ({ id, body }) => window.__prototype!.transport.request({ method: 'POST', path: `/rfqs/${id}/quotes`, body }), { id: rfq.id, body: { supplierId, supplierQuoteNo: `Q-${supplierId.slice(-3)}`, quotedOn: '2026-10-25', validUntil: '2026-11-30', deliveryDays: 10, lines: rfq.lines.map((l, i) => ({ rfqLineId: l.id, unitPrice: prices[i] })), evidence: { name: 'Demo quotation (fictional).pdf', kind: 'other', size: 1000, sample: true } } }) as Promise<Rfq>;
  await q('sup_lsp_ravi', ['1235.00', '268000.00']);
  const quoted = await q('sup_lsp_margalla', ['1250.00', '262500.00']);
  if (!untilPo) return { rfq: quoted, po: null };
  const ravi = quoted.quotes.find((x) => x.supplier.id === 'sup_lsp_ravi')!;
  await page.evaluate(async ({ id, quoteId }) => window.__prototype!.transport.request({ method: 'POST', path: `/rfqs/${id}/select`, body: { quoteId, reason: 'One depot for both items, a week earlier.' } }), { id: rfq.id, quoteId: ravi.id });
  const po = (await page.evaluate(async ({ id }) => window.__prototype!.transport.request({ method: 'POST', path: '/purchase-orders', body: { rfqId: id, deliverBy: '2026-11-20' } }), { id: rfq.id })) as { id: string; lines: Array<{ id: string }> };
  await page.evaluate(async ({ id }) => window.__prototype!.transport.request({ method: 'POST', path: `/purchase-orders/${id}/submit`, body: {} }), { id: po.id });
  return { rfq: quoted, po };
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-26T15:10:00+05:00'));
});

test('the overview opens for the approver, with his own work counted', async ({ page }) => {
  await seed(page, { persona: 'lsp_procurement_approver' as PersonaId });
  await page.goto(`${BO}/backoffice/proc/procurement-overview`);
  await expect(page.getByTestId('proc-overview')).toBeVisible();
  await expect(page.getByTestId('proc-mine-requests')).toContainText('2');
});

test('the comparison marks the lowest total and selects nothing', async ({ page }) => {
  await seed(page, { persona: 'lsp_procurement_officer' as PersonaId });
  const { rfq } = await chain(page, false);
  await become(page, 'lsp_procurement_officer');
  await page.goto(`${BO}/backoffice/proc/supplier-quotation-comparison?record=${rfq.id}`);
  await expect(page.getByTestId('proc-comparison')).toBeVisible();
  await expect(page.locator('[data-testid="proc-quote"][data-lowest="true"]')).toContainText('Margalla');
  await expect(page.getByTestId('proc-select').locator('input[type="radio"]:checked')).toHaveCount(0);
});

test('the order’s maker cannot approve it; the approver can', async ({ page }) => {
  await seed(page, { persona: 'lsp_procurement_officer' as PersonaId });
  const { po } = await chain(page, true);
  await become(page, 'lsp_procurement_officer');
  await page.goto(`${BO}/backoffice/proc/purchase-order-workspace?record=${po!.id}`);
  await expect(page.getByTestId('proc-order-workspace')).toHaveAttribute('data-state', 'submitted');
  await expect(page.getByTestId('proc-order-approve')).toHaveCount(0);
  await become(page, 'lsp_procurement_approver');
  await page.goto(`${BO}/backoffice/proc/purchase-order-workspace?record=${po!.id}`);
  await page.getByTestId('proc-order-approve').click();
  await expect(page.getByTestId('proc-order-workspace')).toHaveAttribute('data-state', 'approved');
});

test('an over-receipt is refused at its line', async ({ page }) => {
  await seed(page, { persona: 'lsp_procurement_officer' as PersonaId });
  const { po } = await chain(page, true);
  await api(page, 'lsp_procurement_approver', `/purchase-orders/${po!.id}/approve`);
  await api(page, 'lsp_procurement_officer', `/purchase-orders/${po!.id}/issue`);
  await become(page, 'lsp_storekeeper');
  await page.goto(`${BO}/backoffice/proc/goods-service-receipt?order=${po!.id}`);
  await expect(page.getByTestId('proc-receipt-form')).toBeVisible();
  await page.getByTestId('proc-receipt-qty-1').fill('18.501');
  await page.getByTestId('proc-receipt-on').fill('2026-10-26');
  await page.getByTestId('proc-receipt-evidence-sample').click();
  await page.getByTestId('proc-receipt-save').click();
  await expect(page.getByTestId('proc-receipt-error-1')).toContainText('18.500');
});

test('Urdu is right-to-left; a hidden request and an invented one look the same', async ({ page }) => {
  await seed(page, { persona: 'lsp_storekeeper' as PersonaId, locale: 'ur-PK' });
  await page.goto(`${BO}/backoffice/proc/purchase-request-list`);
  await expect(page.getByTestId('proc-request-list')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.goto(`${BO}/backoffice/proc/purchase-request-workspace?record=prq_lsp_0002`);
  await expect(page.getByTestId('state-not-found')).toBeVisible();
  const hidden = await page.locator('main').innerText();
  await page.goto(`${BO}/backoffice/proc/purchase-request-workspace?record=prq_never_issued_e9`);
  await expect(page.getByTestId('state-not-found')).toBeVisible();
  expect(await page.locator('main').innerText()).toBe(hidden);
});
