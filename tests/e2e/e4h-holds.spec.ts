import type { Page, TestInfo } from '@playwright/test';
import { scanA11y } from '../support/axe';
import { BO, expect, seed, test, type Locale, type PersonaId } from '../support/fixtures';
import { brokenReferences, focusWalk, layoutProblems, orphanSeparators, splitCurrencies } from '../support/layout';
import { societyApi } from '../support/society';

/**
 * Gate E.4 (candidate, Wave 3): unit holds and reservations (CRM-015…018) in the office app, with Larkspur's
 * fictional people: Areeba Shaikh (sales executive: holds for her own leads and makes reservations), Danish Malik
 * (sales supervisor: releases a colleague's hold with a reason), Hamza Rashid (sales manager: sees his projects'
 * leads), Bilal Ahmed (salesperson, Larkspur Heights: a narrow reader). The server's rules are tested in
 * selling.api.test.ts and holds.vectors.test.ts; these tests check that the screens carry them. The browser's clock
 * is the hold clock (fixed at Monday 26 October 2026, 15:10 Pakistan time).
 */
const LK = 'tnt_larkspur';
const T0 = new Date('2026-10-26T15:10:00+05:00');
const PHONE = { width: 320, height: 700 };
const OFFICE_HEADER = '[data-testid="app-header"]';
const OFFICE_BAR = '[data-testid="bottom-nav"]';
const STAFF: Record<string, string> = { lsp_sales_executive: 'usr_lsp_0050', lsp_sales_supervisor: 'usr_lsp_0051', lsp_sales_manager: 'usr_lsp_0004', sales: 'usr_lsp_0002', manager: 'usr_lsp_0001' };
const OFFICE_DISPLAY = (principal: string) => `pref:display:v1:backoffice:${LK}:${principal}`;
const as = (id: string) => id as PersonaId;
const HOLDS = '/backoffice/crm/hold-list';
const DRAWER = '/backoffice/crm/hold-unit-drawer';
const RESERVATIONS = '/backoffice/crm/reservation-list';
const lang = (l: Locale) => (l === 'en-PK' ? 'English' : 'Urdu');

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

async function start(page: Page, persona = 'lsp_sales_executive', locale: Locale = 'en-PK', textScale?: number) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(T0);
  await seed(page, { persona: as(persona), locale });
  if (textScale) for (const principal of Object.values(STAFF)) await page.addInitScript(({ key, scale }) => localStorage.setItem(key, JSON.stringify({ version: 2, textScale: scale, chosenAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' })), { key: OFFICE_DISPLAY(principal), scale: textScale });
}

async function api<T>(page: Page, path: string, method: 'GET' | 'POST' = 'GET', body: unknown = {}, query?: Record<string, string>) {
  const r = await societyApi<T>(page, path, method, body, query);
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${r.code}`);
  return r.res;
}

async function axe(page: Page, testInfo: TestInfo, label: string) {
  const { violations } = await scanA11y(page, testInfo, label);
  expect(violations, label).toEqual([]);
}

const toast = (page: Page, text: string | RegExp) => expect(page.getByTestId('toast-success').filter({ hasText: text }).first()).toBeVisible();
const overflowOf = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** A searchable picker: type part of the name, then choose the option. */
async function pick(page: Page, testId: string, text: string, option: RegExp) {
  const input = page.getByTestId(testId).locator('input');
  await input.click();
  await input.fill(text);
  await page.getByRole('option', { name: option }).first().click();
}

interface Opt {
  id: string;
  ref: string;
  name?: string;
}

/** Set-up through the prototype's own API (as the signed-in person): a Heights lead given to Areeba, and a unit she may hold. */
async function areebasLeadAndUnit(page: Page): Promise<{ lead: Opt; unit: Opt }> {
  await become(page, 'lsp_sales_manager');
  await page.goto(`${BO}${HOLDS}`);
  await expect(page.getByTestId('hold-list')).toBeVisible();
  const leads = await api<{ items: Array<{ id: string; ref: string; displayName: string; projectId: string; status: string }> }>(page, '/crm/assignments', 'GET', {}, { project: 'prj_heights' });
  const lead = leads.items.find((l) => ['new', 'assigned', 'contacted', 'qualified'].includes(l.status))!;
  await api(page, '/leads/assign', 'POST', { leadIds: [lead.id], assigneeId: 'usr_lsp_0050', reason: 'Areeba takes the Tower A enquiries' });
  await become(page, 'lsp_sales_executive');
  await page.reload();
  const units = await api<Array<{ id: string; ref: string; projectId: string }>>(page, '/holds/unit-options', 'GET', {}, { project: 'prj_heights' });
  return { lead: { id: lead.id, ref: lead.ref, name: lead.displayName }, unit: units[2]! };
}

/** Areeba holds `unit` for `lead` through E.2's canonical endpoint (set-up only; the screens are tested elsewhere). */
const holdVia = (page: Page, unit: Opt, lead: Opt) => api<{ until: string }>(page, `/inventory/units/${unit.id}/hold`, 'POST', { leadId: lead.id });

test.describe('Gate E.4 — the journey: hold → reservation → token proof → cancellation, never confirmed', () => {
  test('Areeba holds a unit from CRM-016, makes it a reservation, records a token proof and cancels; nothing is ever confirmed, paid or booked', async ({ page, consoleErrors }, testInfo) => {
    test.setTimeout(240_000);
    await start(page, 'lsp_sales_manager');
    const { lead, unit } = await areebasLeadAndUnit(page);

    // CRM-016 at its own address: choose a unit (only units she may hold), then a lead (only her own open leads).
    await page.goto(`${BO}${DRAWER}`);
    const drawer = page.getByTestId('hold-drawer');
    await expect(drawer.getByTestId('hold-drawer-choose')).toBeVisible();
    await pick(page, 'hold-unit-select', unit.ref, new RegExp(unit.ref));
    await expect(page).toHaveURL(new RegExp(`unit=${unit.id}`));
    await expect(drawer.getByTestId('hold-drawer-body')).toHaveAttribute('data-state', 'free');
    // Inline validation: no lead chosen, nothing is sent.
    await drawer.getByTestId('hold-submit').click();
    await expect(drawer.getByText('Choose the lead this unit is held for.')).toBeVisible();
    await pick(page, 'hold-lead-select', lead.name!.slice(0, 4), new RegExp(lead.ref));
    await axe(page, testInfo, 'e4h-drawer-hold-form');
    await drawer.getByTestId('hold-submit').click();
    await toast(page, new RegExp(`${unit.ref} held until`));
    await expect(drawer.getByTestId('hold-drawer-body')).toHaveAttribute('data-state', 'active');
    await expect(drawer.getByTestId('hold-countdown-left')).toHaveText('48 h 0 min left');
    await expect(drawer.getByTestId('hold-holder')).toContainText('You placed this hold');
    await expect(drawer.getByTestId('hold-extend')).toBeDisabled();
    await expect(drawer.getByText(/Not enabled — owner decision E-.?11 pending/)).toBeVisible();
    await axe(page, testInfo, 'e4h-drawer-held');

    // Make it a reservation: confirm what it means, land on CRM-018.
    await drawer.getByTestId('hold-reserve').click();
    await expect(page.getByRole('alertdialog')).toContainText('Reserved — token not verified');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Make the reservation' }).click();
    await expect(page.getByTestId('rsv-workspace')).toHaveAttribute('data-state', 'reserved');
    await toast(page, /Reservation LSP-RSV-2026-0001 made: token not verified/);
    await expect(page.getByTestId('reservation-state').first()).toHaveText('Reserved — token not verified');
    await expect(page.getByTestId('rsv-confirm')).toBeDisabled();
    await expect(page.getByTestId('rsv-book')).toBeDisabled();
    await expect(page.getByText(/staff must first verify bank evidence/)).toBeVisible();
    await expect(page.getByTestId('sell-provisional')).toContainText(/owner decision E-\u2060?12 pending/);
    await expect(page.getByTestId('sell-step-1')).toHaveAttribute('data-current', 'true');
    await expect(page.getByTestId('sell-step-3')).toHaveAttribute('data-available', 'false');
    await expect(page.getByTestId('rsv-quotation')).toContainText('not linked');
    await axe(page, testInfo, 'e4h-workspace-reserved');

    // Token proof: inline validation first, then the proof (a demo slip kept as an E.13 document).
    await page.getByTestId('rsv-token-proof').click();
    const proof = page.getByTestId('rsv-proof-drawer');
    await proof.getByTestId('rsv-proof-save').click();
    await expect(proof.getByText('Enter the declared amount.')).toBeVisible();
    await expect(proof.getByText('Attach the proof document or use the demo slip.')).toBeVisible();
    await proof.getByTestId('rsv-proof-amount-input').fill('250,000');
    await proof.getByTestId('rsv-proof-paid-on').fill('2026-10-26');
    await proof.getByTestId('rsv-proof-payer-ref').fill('HBL TT 4471');
    await proof.getByTestId('rsv-proof-sample').click();
    await expect(proof.getByTestId('rsv-proof-file-status')).toContainText('Demo transfer slip (fictional).txt');
    await axe(page, testInfo, 'e4h-token-proof-form');
    await proof.getByTestId('rsv-proof-save').click();
    await toast(page, 'Token proof recorded: awaiting bank evidence');
    await expect(page.getByTestId('rsv-workspace')).toHaveAttribute('data-state', 'proof_received');
    await expect(page.getByTestId('reservation-state').first()).toHaveText('Proof received — awaiting bank evidence');
    await expect(page.getByTestId('rsv-proof-amount')).toContainText('250,000');
    await expect(page.getByTestId('rsv-proof-document').getByRole('link')).toContainText('DOC-LSP-');
    await expect(page.getByTestId('rsv-not-payment')).toBeVisible();
    // Never a positive claim of payment, confirmation or booking anywhere on the page.
    const text = (await page.locator('main').innerText()).replace(/Proof received — awaiting bank evidence/g, '');
    expect(text).not.toMatch(/\b(Paid|Confirmed|Booked|Settled)\b/);
    expect(text).not.toMatch(/(?<!Proof )\bReceived\b/);
    await axe(page, testInfo, 'e4h-workspace-proof');

    // Connected: E.13 related records and the token-proof task.
    await expect(page.getByTestId('rsv-related')).toContainText(unit.ref);
    const tasks = await api<{ items: Array<{ kind: string; record?: { id: string } }> }>(page, '/workspace/tasks');
    expect(tasks.items.some((t) => t.kind === 'token_proof')).toBe(true);

    // Cancel with a reason: nothing forfeited; the unit is free again; the hold list shows how the hold ended.
    await page.getByTestId('rsv-cancel').click();
    const dialog = page.getByRole('alertdialog');
    await dialog.getByRole('textbox').fill('short');
    await dialog.getByRole('button', { name: 'Cancel with this reason' }).click();
    await expect(dialog).toContainText('Write 10 to 300 characters.');
    await dialog.getByRole('textbox').fill('Buyer chose another tower; nothing forfeited');
    await dialog.getByRole('button', { name: 'Cancel with this reason' }).click();
    await expect(page.getByTestId('rsv-workspace')).toHaveAttribute('data-state', 'cancelled');
    await expect(page.getByTestId('rsv-cancellation')).toContainText('Buyer chose another tower');
    await page.getByTestId('rsv-link-hold').click();
    await expect(page.getByTestId('hold-drawer-body')).toHaveAttribute('data-state', 'free');
    await expect(page.getByTestId('hold-event').first()).toHaveAttribute('data-action', 'reservation_ended');
    expect(consoleErrors).toEqual([]);
  });
});

test.describe('Gate E.4 — privacy, the override and expiry', () => {
  test('Bilal sees the hold and its expiry but not Areeba’s lead; Danish releases it with a reason; Areeba sees the reason', async ({ page, consoleErrors }, testInfo) => {
    test.setTimeout(180_000);
    await start(page, 'lsp_sales_manager');
    const { lead, unit } = await areebasLeadAndUnit(page);
    await holdVia(page, unit, lead);

    await office(page, 'sales', `${HOLDS}?q=${unit.ref}`, 'hold-list');
    const row = page.getByTestId('hold-row').filter({ hasText: unit.ref });
    await expect(row).toHaveAttribute('data-state', 'active');
    await expect(row.getByTestId('hold-row-lead')).toHaveText('Lead not shown: it is not assigned to you');
    await expect(row.getByTestId('hold-row-countdown')).toContainText('48 h 0 min left');
    await expect(page.locator('main')).not.toContainText(lead.ref);
    await expect(page.locator('main')).not.toContainText(lead.name!);
    // Searching by the hidden lead finds nothing (no oracle).
    await page.goto(`${BO}${HOLDS}?q=${lead.ref}`);
    await expect(page.getByTestId('hold-row')).toHaveCount(0);
    await axe(page, testInfo, 'e4h-list-narrow');

    await office(page, 'lsp_sales_supervisor', `${HOLDS}?record=${unit.id}`, 'hold-drawer-body');
    const drawer = page.getByTestId('hold-drawer');
    await expect(drawer.getByTestId('hold-lead')).toHaveText('Lead not shown: it is not assigned to you');
    await drawer.getByTestId('hold-override').click();
    const dialog = page.getByRole('alertdialog');
    await dialog.getByRole('textbox').fill('too short');
    await dialog.getByRole('button', { name: 'Release with this reason' }).click();
    await expect(dialog).toContainText('Write 10 to 300 characters.');
    await dialog.getByRole('textbox').fill('Customer withdrew in writing; unit back on the launch list');
    await dialog.getByRole('button', { name: 'Release with this reason' }).click();
    await toast(page, `Hold on ${unit.ref} cancelled by override`);
    await expect(drawer.getByTestId('hold-drawer-body')).toHaveAttribute('data-state', 'free');
    // The person who gave the reason sees it; a narrow reader (Bilal) does not.
    await expect(drawer.getByTestId('hold-event-reason').first()).toContainText('Customer withdrew in writing');
    await office(page, 'sales', `${HOLDS}?record=${unit.id}`, 'hold-drawer-body');
    await expect(page.getByTestId('hold-event-reason')).toHaveCount(0);
    await expect(page.getByTestId('hold-event').filter({ hasText: 'Cancelled by an override' })).toContainText('A colleague');

    await office(page, 'lsp_sales_executive', `${HOLDS}?record=${unit.id}`, 'hold-drawer-body');
    await expect(page.getByTestId('hold-event-reason').first()).toContainText('Customer withdrew in writing');
    await expect(page.getByTestId('hold-event').filter({ hasText: 'Cancelled by an override' })).toContainText('A colleague');
    expect(consoleErrors).toEqual([]);
  });

  test('expiry at the clock: after 48 hours the hold reads expired, never held, and the unit can be held again', async ({ page, consoleErrors }) => {
    test.setTimeout(120_000);
    await start(page, 'lsp_sales_manager');
    const { lead, unit } = await areebasLeadAndUnit(page);
    await holdVia(page, unit, lead);
    await page.clock.setFixedTime(new Date(T0.getTime() + 48 * 3_600_000));
    await page.goto(`${BO}${HOLDS}?q=${unit.ref}`);
    await expect(page.getByTestId('hold-list')).toBeVisible();
    await expect(page.getByTestId('hold-row')).toHaveCount(0);
    await page.goto(`${BO}${HOLDS}?state=expired&q=${unit.ref}`);
    await expect(page.getByTestId('hold-row').first()).toHaveAttribute('data-state', 'expired');
    await page.goto(`${BO}${HOLDS}?record=${unit.id}`);
    await expect(page.getByTestId('hold-drawer-body')).toHaveAttribute('data-state', 'free');
    await expect(page.getByTestId('hold-form')).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test('every figure opens exactly the holds it counts; the dashboard’s seed-held link lands on that unit’s drawer', async ({ page, consoleErrors }) => {
    await start(page, 'lsp_sales_manager');
    const { lead, unit } = await areebasLeadAndUnit(page);
    await holdVia(page, unit, lead);
    await page.goto(`${BO}${HOLDS}`);
    await expect(page.getByTestId('hold-kpi-active')).toContainText('1');
    await page.getByTestId('hold-kpi-mine').click();
    await expect(page).toHaveURL(/state=active&mine=1/);
    await expect(page.getByTestId('hold-row')).toHaveCount(1);
    await page.getByTestId('hold-kpi-expired').click();
    await expect(page).toHaveURL(/state=expired/);
    await expect(page.getByTestId('hold-list')).toHaveAttribute('data-state', 'expired');
    // A unit held only in the demo seed (the Home dashboard and the Action Centre link here with its id).
    const seed = (await api<{ items: Array<{ unit: { id: string }; state: string }> }>(page, '/holds', 'GET', {}, { state: 'seed' })).items[0]!;
    await page.goto(`${BO}${HOLDS}?record=${seed.unit.id}`);
    await expect(page.getByTestId('hold-current-row')).toHaveAttribute('data-state', 'seed');
    await expect(page.getByTestId('hold-current-row')).toContainText('no hold record or expiry');
    expect(consoleErrors).toEqual([]);
  });
});

test.describe('Gate E.4 — access and editions', () => {
  test('a person without lead.view gets the access outcome; an organisation of another edition gets the register page', async ({ page, consoleErrors }) => {
    await start(page, 'lsp_accounts');
    for (const path of [HOLDS, DRAWER, RESERVATIONS, '/backoffice/crm/reservation-workspace?record=rsv_s1']) {
      await page.goto(`${BO}${path}`);
      await expect(page.getByTestId('hold-list').or(page.getByTestId('reservation-list'))).toHaveCount(0);
      await expect(page.locator('main h1').first()).toBeVisible();
    }
    expect(consoleErrors).toEqual([]);
  });

  test('a reservation id of another kind or never issued answers like not found; the bare address says to choose one', async ({ page, consoleErrors }) => {
    await start(page);
    await page.goto(`${BO}/backoffice/crm/reservation-workspace`);
    await expect(page.getByTestId('rsv-choose')).toBeVisible();
    await page.goto(`${BO}/backoffice/crm/reservation-workspace?record=rsv_never_issued`);
    await expect(page.getByText('Reservation not available')).toBeAttached();
    await page.goto(`${BO}/backoffice/crm/reservation-workspace?record=unt_lh_a_0101`);
    await expect(page.getByTestId('rsv-workspace')).toHaveCount(0);
    expect(consoleErrors).toEqual([]);
  });

  test('the tour starts from the hold list and can be replayed from Help → Tours', async ({ page, consoleErrors }) => {
    await start(page, 'sales');
    await page.goto(`${BO}${HOLDS}`);
    await page.getByTestId('hold-tour').click();
    const card = page.getByTestId('tour-card');
    await expect(card).toHaveAttribute('data-step-id', 'intro');
    await expect(card).toContainText('Holds and reservations');
    await page.keyboard.press('Escape');
    await page.goto(`${BO}/backoffice/help/tours`);
    await expect(page.getByTestId('tour-row-HOLDS-TOUR-001')).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });
});

for (const locale of ['en-PK', 'ur-PK'] as const) {
  test.describe(`Gate E.4 — ${lang(locale)}: 320 px at 200 %, dark mode, the keyboard`, () => {
    test(`320 × 700, ${lang(locale)}, text 200 %: hold list, drawer, reservation list and workspace are not clipped, spilled or broken mid-reference`, async ({ page, consoleErrors }) => {
      test.setTimeout(180_000);
      await start(page, 'lsp_sales_manager', locale, 2);
      const { lead, unit } = await areebasLeadAndUnit(page);
      await holdVia(page, unit, lead);
      const id = (await api<{ id: string }>(page, `/holds/units/${unit.id}/reserve`, 'POST', { holdId: (await api<{ current: { holdId: string } }>(page, `/holds/units/${unit.id}`)).current.holdId })).id;
      await page.setViewportSize(PHONE);
      for (const [name, path, ready] of [
        ['list', HOLDS, 'hold-list'],
        ['drawer', `${HOLDS}?record=${unit.id}`, 'hold-drawer-body'],
        ['reservations', `${RESERVATIONS}?state=all`, 'reservation-list'],
        ['workspace', `/backoffice/crm/reservation-workspace?record=${id}`, 'rsv-workspace'],
      ] as const) {
        await page.goto(`${BO}${path}`);
        await expect(page.getByTestId(ready)).toBeVisible();
        expect(await overflowOf(page), `${name} ${lang(locale)} sideways`).toBeLessThanOrEqual(0);
        const scope = name === 'drawer' ? page.getByTestId('hold-drawer') : page;
        expect(await layoutProblems(scope), `${name} ${lang(locale)}`).toEqual([]);
        expect(await brokenReferences(scope), `${name} ${lang(locale)} references`).toEqual([]);
        // Wave 3 integration (Issue #35 §6, N1 and N2): no currency split from its amount, no separator alone on a line.
        expect(await splitCurrencies(scope), `${name} ${lang(locale)} currencies`).toEqual([]);
        expect(await orphanSeparators(scope), `${name} ${lang(locale)} separators`).toEqual([]);
      }
      if (locale === 'ur-PK') await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      expect(consoleErrors).toEqual([]);
    });

    test(`dark mode (${lang(locale)}, 390 px and 1440 px): the E.4 screens pass axe`, async ({ page, consoleErrors }, testInfo) => {
      test.setTimeout(180_000);
      await start(page, 'lsp_sales_manager', locale);
      const { lead, unit } = await areebasLeadAndUnit(page);
      await holdVia(page, unit, lead);
      const id = (await api<{ id: string }>(page, `/holds/units/${unit.id}/reserve`, 'POST', { holdId: (await api<{ current: { holdId: string } }>(page, `/holds/units/${unit.id}`)).current.holdId })).id;
      await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        for (const [name, path, ready] of [
          ['list', HOLDS, 'hold-list'],
          ['drawer', `${HOLDS}?record=${unit.id}`, 'hold-drawer-body'],
          ['reservations', RESERVATIONS, 'reservation-list'],
          ['workspace', `/backoffice/crm/reservation-workspace?record=${id}`, 'rsv-workspace'],
        ] as const) {
          await page.goto(`${BO}${path}`);
          await expect(page.getByTestId(ready)).toBeVisible();
          await axe(page, testInfo, `e4h-${name}-${width}-dark-${locale}`);
        }
      }
      expect(consoleErrors).toEqual([]);
    });

    test(`light mode (${lang(locale)}, 1440 px and 390 px): the E.4 screens and the drawer pass axe`, async ({ page, consoleErrors }, testInfo) => {
      test.setTimeout(180_000);
      await start(page, 'lsp_sales_manager', locale);
      const { lead, unit } = await areebasLeadAndUnit(page);
      await holdVia(page, unit, lead);
      const id = (await api<{ id: string }>(page, `/holds/units/${unit.id}/reserve`, 'POST', { holdId: (await api<{ current: { holdId: string } }>(page, `/holds/units/${unit.id}`)).current.holdId })).id;
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        for (const [name, path, ready] of [
          ['list', `${HOLDS}?state=all`, 'hold-list'],
          ['drawer', `${HOLDS}?record=${unit.id}`, 'hold-drawer-body'],
          ['unit-drawer', DRAWER, 'hold-drawer-choose'],
          ['reservations', `${RESERVATIONS}?state=all`, 'reservation-list'],
          ['workspace', `/backoffice/crm/reservation-workspace?record=${id}`, 'rsv-workspace'],
        ] as const) {
          await page.goto(`${BO}${path}`);
          await expect(page.getByTestId(ready)).toBeVisible();
          await axe(page, testInfo, `e4h-${name}-${width}-light-${locale}`);
        }
      }
      expect(consoleErrors).toEqual([]);
    });
  });
}

test('320 × 700, 200 %: the keyboard reaches every control of the hold list and the reservation workspace, never under the header or bar', async ({ page, consoleErrors }) => {
  test.setTimeout(180_000);
  await start(page, 'lsp_sales_manager', 'en-PK', 2);
  const { lead, unit } = await areebasLeadAndUnit(page);
  await holdVia(page, unit, lead);
  const id = (await api<{ id: string }>(page, `/holds/units/${unit.id}/reserve`, 'POST', { holdId: (await api<{ current: { holdId: string } }>(page, `/holds/units/${unit.id}`)).current.holdId })).id;
  await page.setViewportSize(PHONE);
  for (const path of [HOLDS, `/backoffice/crm/reservation-workspace?record=${id}`]) {
    await page.goto(`${BO}${path}`);
    await expect(page.locator('main h1').first()).toBeVisible();
    const stops = await focusWalk(page, { header: OFFICE_HEADER, bar: OFFICE_BAR, max: 80 });
    expect(stops.length, path).toBeGreaterThan(5);
    expect(stops.filter((s) => s.issue), path).toEqual([]);
  }
  expect(consoleErrors).toEqual([]);
});
