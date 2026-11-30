import { mkdirSync } from 'node:fs';
import type { Browser, Page } from '@playwright/test';
import { brokenReferences, layoutProblems } from '../support/layout';
import { BO, expect, seed, test, type Locale, type PersonaId } from '../support/fixtures';

/**
 * Gate E.4 (candidate) evidence → docs/status/gate-e4-holds/screenshots: the hold list (CRM-015), the hold unit
 * drawer (CRM-016), the reservation list (CRM-017) and the reservation workspace (CRM-018) in English and Urdu at
 * 1440 px, at 390 px, at 320 px with 200 % text (viewport shots, `…-200pct-320-xx`, never an element crop), and in
 * dark mode; the narrow reader's view (no lead), the supervisor's override with a reason, and the token-proof form.
 * Every state is made in the session through the prototype's own API by the person allowed to (never seeded):
 * Hamza gives two leads to Areeba; Areeba holds four units (one expired, one reserved, one reserved with a proof);
 * Bilal holds one for his own lead; Danish cancels one of Areeba's holds with a reason.
 */
const DIR = 'docs/status/gate-e4-holds/screenshots';
const LK = 'tnt_larkspur';
const T0 = new Date('2026-10-26T15:10:00+05:00').getTime();
const PRINCIPAL: Record<string, string> = { lsp_sales_executive: 'usr_lsp_0050', lsp_sales_supervisor: 'usr_lsp_0051', lsp_sales_manager: 'usr_lsp_0004', sales: 'usr_lsp_0002' };
const lang = (l: Locale) => (l === 'ur-PK' ? 'ur' : 'en');
const onboarding = (persona: string) =>
  JSON.stringify({ profile: { tenantId: LK, personaId: persona, app: 'backoffice', welcomeDecision: 'declined', autoOffer: false, seenModules: ['lab'], updatedAt: '2026-10-26T00:00:00Z' }, progress: {} });

async function shot(page: Page, name: string) {
  mkdirSync(DIR, { recursive: true });
  await page.waitForTimeout(300);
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
  await page.goto(`${BO}/backoffice/global/my-access`);
  await page.locator('main h1').first().waitFor();
}

const call = <T,>(page: Page, method: 'GET' | 'POST', path: string, body: Record<string, unknown> = {}, query?: Record<string, string>) =>
  page.evaluate(async ({ method, path, body, query }) => (await window.__prototype!.transport.request({ method, path, ...(method === 'POST' ? { body } : {}), ...(query ? { query } : {}) })) as T, { method, path, body, query });

const SLIP = (() => {
  const text = 'DEMO TRANSFER SLIP (fictional)\nThis is not a bank document.\n';
  return { fileName: 'Demo transfer slip (fictional).txt', mimeType: 'text/plain', sizeBytes: Buffer.byteLength(text), content: `data:text/plain;base64,${Buffer.from(text).toString('base64')}` };
})();

interface World {
  reserved: string;
  withProof: string;
  activeUnit: string;
  bilalUnit: string;
}

/** The states the screens show, made by the people allowed to, in this browser session. */
async function prepare(page: Page): Promise<World> {
  await become(page, 'lsp_sales_manager');
  type Row = { id: string; status: string; projectId: string; owner: { principalId: string } };
  const isOpen = (l: Row) => ['new', 'assigned', 'contacted', 'qualified'].includes(l.status);
  const leads = await call<{ items: Row[] }>(page, 'GET', '/crm/assignments', {}, { project: 'prj_heights', owner: 'usr_lsp_0001' });
  const bilals = await call<{ items: Row[] }>(page, 'GET', '/crm/assignments', {}, { project: 'prj_heights', owner: 'usr_lsp_0002' });
  const open = leads.items.filter(isOpen);
  const mine = open.slice(0, 2).map((l) => l.id);
  await call(page, 'POST', '/leads/assign', { leadIds: mine, assigneeId: 'usr_lsp_0050', reason: 'Areeba takes the Tower A enquiries' });
  await become(page, 'lsp_sales_executive');
  const units = await call<Array<{ id: string; ref: string }>>(page, 'GET', '/holds/unit-options', {}, { project: 'prj_heights' });
  const [u1, u2, u3, u4, u5] = units;
  // An expired hold: placed 50 hours before the demo's moment.
  await page.clock.setFixedTime(new Date(T0 - 50 * 3_600_000));
  await call(page, 'POST', `/inventory/units/${u5!.id}/hold`, { leadId: mine[1] });
  await page.clock.setFixedTime(new Date(T0 - 3 * 3_600_000));
  await call(page, 'POST', `/inventory/units/${u1!.id}/hold`, { leadId: mine[0] });
  await call(page, 'POST', `/inventory/units/${u2!.id}/hold`, { leadId: mine[1] });
  await page.clock.setFixedTime(new Date(T0 - 2 * 3_600_000));
  await call(page, 'POST', `/inventory/units/${u3!.id}/hold`, { leadId: mine[0] });
  await call(page, 'POST', `/inventory/units/${u4!.id}/hold`, { leadId: mine[1] });
  await page.clock.setFixedTime(new Date(T0 - 60 * 60_000));
  const reserve = async (unitId: string) => call<{ id: string }>(page, 'POST', `/holds/units/${unitId}/reserve`, { holdId: (await call<{ current: { holdId: string } }>(page, 'GET', `/holds/units/${unitId}`)).current.holdId });
  const withProof = (await reserve(u2!.id)).id;
  const reserved = (await reserve(u3!.id)).id;
  await call(page, 'POST', `/reservations/${withProof}/token-proof`, { amount: '250000', paidOn: '2026-10-26', payerRef: 'HBL TT 4471', ...SLIP });
  await page.clock.setFixedTime(new Date(T0 - 30 * 60_000));
  await become(page, 'lsp_sales_supervisor');
  await call(page, 'POST', `/holds/units/${u4!.id}/override-release`, { reason: 'Customer withdrew in writing; unit back on the launch list' });
  await become(page, 'sales');
  const bilalLead = bilals.items.find(isOpen)!;
  const bilalUnit = units[6]!.id;
  await call(page, 'POST', `/inventory/units/${bilalUnit}/hold`, { leadId: bilalLead.id });
  await page.clock.setFixedTime(new Date(T0));
  return { reserved, withProof, activeUnit: u1!.id, bilalUnit };
}

async function session(browser: Browser, opts: { locale: Locale; width: number; textScale2?: boolean; dark?: boolean }) {
  const ctx = await browser.newContext({ viewport: { width: opts.width, height: opts.width <= 390 ? 700 : 900 }, reducedMotion: 'reduce', colorScheme: opts.dark ? 'dark' : 'light' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(T0));
  await seed(page, { persona: 'lsp_sales_executive' as PersonaId, locale: opts.locale });
  if (opts.textScale2) for (const principal of Object.values(PRINCIPAL)) await page.addInitScript(({ key }) => localStorage.setItem(key, JSON.stringify({ version: 2, textScale: 2, chosenAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' })), { key: `pref:display:v1:backoffice:${LK}:${principal}` });
  await page.goto(`${BO}/backoffice/global/my-access`);
  const world = await prepare(page);
  return { page, world, close: () => ctx.close() };
}

async function open(page: Page, persona: string, path: string, ready: string) {
  await become(page, persona);
  await page.goto(`${BO}${path}`);
  await expect(page.getByTestId(ready).first()).toBeVisible();
}

for (const locale of ['en-PK', 'ur-PK'] as const) {
  test(`E.4 screens at 1440 px (${lang(locale)})`, async ({ browser }) => {
    test.setTimeout(240_000);
    const { page, world, close } = await session(browser, { locale, width: 1440 });
    const l = lang(locale);
    await open(page, 'lsp_sales_executive', '/backoffice/crm/hold-list?state=all', 'hold-list');
    await shot(page, `e4h-01-hold-list-1440-${l}`);
    await open(page, 'lsp_sales_executive', `/backoffice/crm/hold-list?record=${world.activeUnit}`, 'hold-drawer-body');
    await shot(page, `e4h-02-hold-drawer-active-1440-${l}`);
    await open(page, 'sales', `/backoffice/crm/hold-list?record=${world.activeUnit}`, 'hold-drawer-body');
    await shot(page, `e4h-03-hold-drawer-narrow-reader-1440-${l}`);
    await open(page, 'lsp_sales_supervisor', `/backoffice/crm/hold-list?record=${world.activeUnit}`, 'hold-drawer-body');
    await page.getByTestId('hold-override').click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await shot(page, `e4h-04-override-dialog-1440-${l}`);
    await page.keyboard.press('Escape');
    await open(page, 'lsp_sales_executive', '/backoffice/crm/hold-unit-drawer', 'hold-drawer-choose');
    await shot(page, `e4h-05-hold-unit-drawer-choose-1440-${l}`);
    await open(page, 'lsp_sales_executive', '/backoffice/crm/reservation-list?state=all', 'reservation-list');
    await shot(page, `e4h-06-reservation-list-1440-${l}`);
    await open(page, 'lsp_sales_executive', `/backoffice/crm/reservation-workspace?record=${world.reserved}`, 'rsv-workspace');
    await shot(page, `e4h-07-reservation-reserved-1440-${l}`);
    await page.getByTestId('rsv-token-proof').click();
    await expect(page.getByTestId('rsv-proof-drawer')).toBeVisible();
    await shot(page, `e4h-08-token-proof-form-1440-${l}`);
    await page.keyboard.press('Escape');
    await open(page, 'lsp_sales_executive', `/backoffice/crm/reservation-workspace?record=${world.withProof}`, 'rsv-workspace');
    await shot(page, `e4h-09-reservation-proof-received-1440-${l}`);
    await page.getByTestId('rsv-related').scrollIntoViewIfNeeded();
    await shot(page, `e4h-10-reservation-history-related-1440-${l}`);
    await close();
  });

  test(`E.4 screens at 320 px with 200 % text (${lang(locale)}): viewport shots, nothing clipped or broken`, async ({ browser }) => {
    test.setTimeout(240_000);
    const { page, world, close } = await session(browser, { locale, width: 320, textScale2: true });
    const l = lang(locale);
    const check = async (label: string, scope: Parameters<typeof layoutProblems>[0] = page) => {
      expect(await layoutProblems(scope), label).toEqual([]);
      expect(await brokenReferences(scope), `${label} references`).toEqual([]);
    };
    await open(page, 'lsp_sales_executive', '/backoffice/crm/hold-list?state=all', 'hold-list');
    await check('hold list');
    await shot(page, `e4h-11-hold-list-200pct-320-${l}`);
    await page.getByTestId('hold-row').first().scrollIntoViewIfNeeded();
    await shot(page, `e4h-11b-hold-list-rows-200pct-320-${l}`);
    await open(page, 'lsp_sales_executive', `/backoffice/crm/hold-list?record=${world.activeUnit}`, 'hold-drawer-body');
    await check('hold drawer', page.getByTestId('hold-drawer'));
    await shot(page, `e4h-12-hold-drawer-200pct-320-${l}`);
    await page.getByTestId('hold-actions').scrollIntoViewIfNeeded();
    await shot(page, `e4h-12b-hold-drawer-actions-200pct-320-${l}`);
    await open(page, 'lsp_sales_executive', '/backoffice/crm/reservation-list?state=all', 'reservation-list');
    await check('reservation list');
    await page.getByTestId('rsv-rows').scrollIntoViewIfNeeded();
    await shot(page, `e4h-13-reservation-list-200pct-320-${l}`);
    await open(page, 'lsp_sales_executive', `/backoffice/crm/reservation-workspace?record=${world.withProof}`, 'rsv-workspace');
    await check('reservation workspace');
    await shot(page, `e4h-14-reservation-workspace-200pct-320-${l}`);
    await page.getByTestId('rsv-proof').scrollIntoViewIfNeeded();
    await shot(page, `e4h-14b-reservation-proof-200pct-320-${l}`);
    await close();
  });
}

test('E.4 at 390 px and in dark mode', async ({ browser }) => {
  test.setTimeout(240_000);
  const phone = await session(browser, { locale: 'en-PK', width: 390 });
  await open(phone.page, 'lsp_sales_executive', '/backoffice/crm/hold-list', 'hold-list');
  await shot(phone.page, 'e4h-15-hold-list-390-en');
  await phone.close();
  for (const locale of ['en-PK', 'ur-PK'] as const) {
    const dark = await session(browser, { locale, width: 1440, dark: true });
    await open(dark.page, 'lsp_sales_executive', '/backoffice/crm/hold-list?state=all', 'hold-list');
    await shot(dark.page, `e4h-16-hold-list-dark-1440-${lang(locale)}`);
    await open(dark.page, 'lsp_sales_executive', `/backoffice/crm/reservation-workspace?record=${dark.world.withProof}`, 'rsv-workspace');
    await shot(dark.page, `e4h-17-reservation-workspace-dark-1440-${lang(locale)}`);
    await dark.close();
  }
});
