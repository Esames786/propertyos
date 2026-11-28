import type { Page } from '@playwright/test';
import { BO, expect, seed, test, waitForApp, type PersonaId } from '../support/fixtures';
import { layoutProblems } from '../support/layout';

/**
 * Gate E.4 (candidate) cross-browser smoke (Firefox and WebKit projects): a hold placed for Areeba's own lead shows
 * its countdown on the hold list and its drawer; the reservation made from it reads "Reserved — token not verified"
 * with confirmation disabled; a narrow reader (Bilal) does not see the lead; the hold list at 320 px with 200 % text
 * in Urdu. Set-up goes through the prototype's own API and no searchable picker is typed into here (the known WebKit
 * fill-then-click flake); the full checks run in Chromium (tests/e2e/e4h-holds.spec.ts).
 */
const LK = 'tnt_larkspur';
const onboarding = (persona: string) =>
  JSON.stringify({ profile: { tenantId: LK, personaId: persona, app: 'backoffice', welcomeDecision: 'declined', autoOffer: false, seenModules: ['lab'], updatedAt: '2026-10-26T00:00:00Z' }, progress: {} });

async function at(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2026-10-26T15:10:00+05:00'));
}

async function as(page: Page, persona: string, path: string, ready: string) {
  if (!page.url().startsWith(BO)) await page.goto(`${BO}/backoffice/global/my-access`);
  await page.evaluate(
    ({ persona, value, tenant }) => {
      localStorage.setItem('demo:session:backoffice', JSON.stringify({ personaId: persona, projectId: 'all' }));
      localStorage.setItem(`onboarding:v1:${tenant}:${persona}:backoffice`, value);
    },
    { persona, value: onboarding(persona), tenant: LK },
  );
  await waitForApp(page);
  await page.goto(`${BO}${path}`);
  await expect(page.getByTestId(ready).first()).toBeVisible();
}

const call = <T,>(page: Page, method: 'GET' | 'POST', path: string, body: Record<string, unknown> = {}, query?: Record<string, string>) =>
  page.evaluate(async ({ method, path, body, query }) => (await window.__prototype!.transport.request({ method, path, ...(method === 'POST' ? { body } : {}), ...(query ? { query } : {}) })) as T, { method, path, body, query });

/** Firefox's own cancelled font request (NS_BINDING_ABORTED) is the browser, not the app. */
const appErrors = (errors: string[]) => errors.filter((e) => !(e.includes('downloadable font: download failed') && e.includes('status=2152398850')));

async function heldForAreeba(page: Page) {
  await as(page, 'lsp_sales_manager', '/backoffice/crm/hold-list', 'hold-list');
  const leads = await call<{ items: Array<{ id: string; ref: string; status: string }> }>(page, 'GET', '/crm/assignments', {}, { project: 'prj_heights' });
  const lead = leads.items.find((l) => ['new', 'assigned', 'contacted', 'qualified'].includes(l.status))!;
  await call(page, 'POST', '/leads/assign', { leadIds: [lead.id], assigneeId: 'usr_lsp_0050', reason: 'Areeba takes the Tower A enquiries' });
  await as(page, 'lsp_sales_executive', '/backoffice/crm/hold-list', 'hold-list');
  const unit = (await call<Array<{ id: string; ref: string }>>(page, 'GET', '/holds/unit-options', {}, { project: 'prj_heights' }))[1]!;
  await call(page, 'POST', `/inventory/units/${unit.id}/hold`, { leadId: lead.id });
  return { lead, unit };
}

test('a hold shows its countdown; the reservation made from it is "Reserved — token not verified" and cannot be confirmed', async ({ page, consoleErrors }) => {
  test.setTimeout(120_000);
  await at(page);
  await seed(page, { persona: 'lsp_sales_manager' as PersonaId });
  const { unit } = await heldForAreeba(page);
  await as(page, 'lsp_sales_executive', `/backoffice/crm/hold-list?record=${unit.id}`, 'hold-drawer-body');
  await expect(page.getByTestId('hold-countdown-left')).toHaveText('48 h 0 min left');
  await page.getByTestId('hold-reserve').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Make the reservation' }).click();
  await expect(page.getByTestId('rsv-workspace')).toHaveAttribute('data-state', 'reserved');
  await expect(page.getByTestId('reservation-state').first()).toHaveText('Reserved — token not verified');
  await expect(page.getByTestId('rsv-confirm')).toBeDisabled();
  expect(appErrors(consoleErrors)).toEqual([]);
});

test('Bilal sees the hold and its expiry, never Areeba’s lead', async ({ page, consoleErrors }) => {
  test.setTimeout(120_000);
  await at(page);
  await seed(page, { persona: 'lsp_sales_manager' as PersonaId });
  const { lead, unit } = await heldForAreeba(page);
  await as(page, 'sales', `/backoffice/crm/hold-list?q=${unit.ref}`, 'hold-row');
  await expect(page.getByTestId('hold-row-lead').first()).toHaveText('Lead not shown: it is not assigned to you');
  expect(await page.locator('main').innerText()).not.toContain(lead.ref);
  expect(appErrors(consoleErrors)).toEqual([]);
});

test('Urdu, 320 px, text 200 %: the hold list is not clipped or spilled', async ({ page, consoleErrors }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 700 });
  await at(page);
  await seed(page, { persona: 'sales' as PersonaId, locale: 'ur-PK' });
  await page.addInitScript(() => localStorage.setItem('pref:display:v1:backoffice:tnt_larkspur:usr_lsp_0002', JSON.stringify({ version: 2, textScale: 2, chosenAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' })));
  await as(page, 'sales', '/backoffice/crm/hold-list?state=seed', 'hold-list');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  expect(await layoutProblems(page)).toEqual([]);
  expect(appErrors(consoleErrors)).toEqual([]);
});
