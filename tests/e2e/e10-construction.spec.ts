import type { Page, TestInfo } from '@playwright/test';
import { scanA11y } from '../support/axe';
import { BO, CU, displayKey, expect, seed, test, type Locale, type PersonaId } from '../support/fixtures';
import { brokenReferences, focusWalk, layoutProblems, orphanSeparators, ringOverlaps, splitCurrencies } from '../support/layout';
import { VIEWPORTS } from '../support/viewports';

/**
 * Gate E.10 (candidate, Wave 3): construction in the office app, with Larkspur's fictional people: Adeel Shafiq
 * (site engineer, Larkspur Heights only: the maker), Rabia Siddiq (certifying engineer: certifies progress and
 * approves plan revisions), Kamil Hashmi (communications reviewer: approves updates for publication). Nadia
 * (manager) and Mehwish (project manager) already held construction.view from their starter sets and read only.
 * The server's rules are tested in construction.api.test.ts; these tests check that the screens carry them.
 * The demo's business date is Monday 26 October 2026.
 */
const LK = 'tnt_larkspur';
const PHONE = { width: 320, height: 700 };
const OFFICE_HEADER = '[data-testid="app-header"]';
const OFFICE_BAR = '[data-testid="bottom-nav"]';
const STAFF: Record<string, string> = { lsp_site_engineer: 'usr_lsp_0030', lsp_certifying_engineer: 'usr_lsp_0031', lsp_comms_reviewer: 'usr_lsp_0032', manager: 'usr_lsp_0001', lsp_project_manager: 'usr_lsp_0005' };
const OFFICE_DISPLAY = (principal: string) => `pref:display:v1:backoffice:${LK}:${principal}`;
const as = (id: string) => id as PersonaId;
const ADEEL = 'lsp_site_engineer';
const RABIA = 'lsp_certifying_engineer';
const KAMIL = 'lsp_comms_reviewer';

const onboarding = (persona: string, tenant = LK) =>
  JSON.stringify({ profile: { tenantId: tenant, personaId: persona, app: 'backoffice', welcomeDecision: 'declined', autoOffer: false, seenModules: ['lab'], updatedAt: '2026-10-26T00:00:00Z' }, progress: {} });

/** Become another person in the office app (the demo session in this tab is kept). */
async function become(page: Page, persona: string, tenant = LK) {
  if (!page.url().startsWith(BO)) await page.goto(`${BO}/backoffice/global/my-access`);
  await page.evaluate(
    ({ persona, value, tenant }) => {
      localStorage.setItem('demo:session:backoffice', JSON.stringify({ personaId: persona, projectId: 'all' }));
      localStorage.setItem(`onboarding:v1:${tenant}:${persona}:backoffice`, value);
    },
    { persona, value: onboarding(persona, tenant), tenant },
  );
}

async function office(page: Page, persona: string, path: string, ready: string) {
  await become(page, persona);
  await page.goto(`${BO}${path}`);
  await expect(page.getByTestId(ready).first()).toBeVisible();
}

async function start(page: Page, persona = ADEEL, locale: Locale = 'en-PK') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2026-10-26T15:10:00+05:00'));
  await seed(page, { persona: as(persona), locale });
}

async function axe(page: Page, testInfo: TestInfo, label: string) {
  const { violations } = await scanA11y(page, testInfo, label);
  expect(violations, label).toEqual([]);
}

/**
 * The buyer frame reproduces PORTAL-012 exactly (the portal's own component). PORTAL-012 itself clips its milestone
 * names and milestone chips, and its title runs off a 320 px screen (measured on the buyer portal: finding
 * F-E10-01, PORTAL-012 is not changed here). The office's own parts of the preview are checked; the frame's
 * copy of the portal is set aside for the check only (it is shown in the screenshots as buyers see it).
 */
async function withoutPortalCopy<T>(page: Page, check: () => Promise<T>): Promise<T> {
  const copy = page.getByTestId('con-buyer-view');
  const present = (await copy.count()) > 0;
  if (present) await copy.evaluate((el) => ((el as HTMLElement).style.display = 'none'));
  try {
    return await check();
  } finally {
    if (present) await copy.evaluate((el) => ((el as HTMLElement).style.display = ''));
  }
}

const overflowOf = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const textScale200 = async (page: Page) => {
  for (const principal of Object.values(STAFF)) await page.addInitScript(({ key }) => localStorage.setItem(key, JSON.stringify({ version: 2, textScale: 2, chosenAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' })), { key: OFFICE_DISPLAY(principal) });
};

/** A searchable picker: type part of the name, then choose the option. */
async function pick(page: Page, testId: string, text: string, option: RegExp) {
  const input = page.getByTestId(testId).locator('input');
  await input.click();
  await input.fill(text);
  await page.getByRole('option', { name: option }).first().click();
}

/** Adeel attaches a demo evidence file to his land report and submits it (the UI path). */
async function adeelSubmitsLand(page: Page) {
  await office(page, ADEEL, '/backoffice/con/milestones?project=prj_heights&record=cmc_lsp_0001', 'con-report-detail');
  const drawer = page.getByTestId('con-report-drawer');
  await expect(drawer.getByTestId('con-report-submit')).toHaveCount(0);
  await expect(drawer).toContainText('Attach an evidence document before submitting.');
  await drawer.getByTestId('con-evidence-title').fill('Evidence — Land registry extract (Demo)');
  await drawer.getByTestId('con-evidence').locator('input[type="file"]').setInputFiles({ name: 'land-registry-extract.txt', mimeType: 'text/plain', buffer: Buffer.from('Demo evidence, fictional.') });
  await expect(drawer.getByTestId('con-evidence-file')).toContainText('land-registry-extract.txt');
  await drawer.getByTestId('con-evidence-upload').click();
  await expect(drawer.getByTestId('con-evidence-select').locator('input')).toHaveValue('Evidence — Land registry extract (Demo)');
  await drawer.getByTestId('con-report-attach').click();
  await expect(drawer.getByTestId('con-report-evidence')).toHaveAttribute('data-attached', 'true');
  await drawer.getByTestId('con-report-submit').click();
  await expect(drawer.getByTestId('con-report-detail')).toHaveAttribute('data-state', 'submitted');
}

test.describe('Gate E.10 — progress certified by a second person with evidence; progress from certified milestones only', () => {
  test('Adeel reports land at 100 % with a demo evidence document; Rabia gets the task and certifies it; progress moves to 10 %', async ({ page, consoleErrors }, testInfo) => {
    test.setTimeout(240_000);
    await start(page);
    await office(page, ADEEL, '/backoffice/con/construction-dashboard', 'con-dashboard');
    await expect(page.getByTestId('con-progress')).toHaveAttribute('data-progress', '0');
    await expect(page.getByTestId('con-policy-publication')).toHaveAttribute('data-enabled', 'false');
    await expect(page.getByTestId('con-policy-instalments')).toHaveAttribute('data-decision', 'E-20');
    await adeelSubmitsLand(page);
    // A submitted figure counts for nothing.
    await office(page, ADEEL, '/backoffice/con/milestones?project=prj_heights', 'con-ms-list');
    await expect(page.getByTestId('con-ms-summary')).toHaveAttribute('data-progress', '0');
    await expect(page.locator('[data-milestone="cms_lh_land"] [data-testid="con-open-report"]')).toHaveAttribute('data-state', 'submitted');
    // The maker has no task for it; the certifying engineer has.
    await office(page, ADEEL, '/backoffice/home/my-tasks', 'my-tasks');
    await expect(page.locator('[data-testid="task-row"][data-kind="certification_review"]')).toHaveCount(0);
    await office(page, RABIA, '/backoffice/home/my-tasks', 'my-tasks');
    const task = page.locator('[data-testid="task-row"][data-kind="certification_review"][data-record="cmc_lsp_0001"]');
    await expect(task).toHaveAttribute('data-mine', 'true');
    await task.getByTestId('task-action').click();
    const drawer = page.getByTestId('con-report-drawer');
    await expect(drawer.getByTestId('con-report-detail')).toHaveAttribute('data-state', 'submitted');
    await expect(drawer.getByTestId('con-no-instalment')).toContainText('creates or changes no instalment, demand, invoice or due date');
    await axe(page, testInfo, 'e10-report-drawer-certifier');
    await drawer.getByTestId('con-report-decision-note').fill('Registry extract checked (demo).');
    await drawer.getByTestId('con-report-certify').click();
    await expect(drawer.getByTestId('con-report-detail')).toHaveAttribute('data-state', 'certified');
    await expect(page.getByText('Progress certified.').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('con-ms-summary')).toHaveAttribute('data-progress', '0.1');
    // Everyone who reads construction sees the certified figure, and who certified it.
    await office(page, 'manager', '/backoffice/con/construction-dashboard?project=prj_heights', 'con-dashboard');
    await expect(page.getByTestId('con-progress')).toHaveAttribute('data-progress', '0.1');
    await expect(page.locator('[data-testid="con-milestone-line"][data-milestone="cms_lh_land"]')).toHaveAttribute('data-certified', '1');
    expect(consoleErrors).toEqual([]);
  });

  test('inline validation: a figure not above the certified one, then a draft that cannot be submitted without evidence', async ({ page, consoleErrors }) => {
    await start(page);
    await office(page, ADEEL, '/backoffice/con/milestones?project=prj_heights', 'con-ms-list');
    await page.locator('[data-milestone="cms_lh_structure"]').getByTestId('con-ms-report').click();
    const drawer = page.getByTestId('con-report-new');
    await drawer.getByTestId('con-report-save').click();
    await expect(drawer).toContainText('Enter a whole percent from 1 to 100.');
    await drawer.getByTestId('con-report-progress').fill('40');
    await drawer.getByTestId('con-report-save').click();
    const detail = page.getByTestId('con-report-detail');
    await expect(detail).toHaveAttribute('data-state', 'draft');
    await expect(page.getByTestId('con-report-submit')).toHaveCount(0);
    expect(consoleErrors).toEqual([]);
  });

  test('the plan: Rabia approves the facade revision Adeel proposed; the maker cannot decide it', async ({ page, consoleErrors }) => {
    await start(page);
    await office(page, ADEEL, '/backoffice/con/milestones?project=prj_heights&tab=plan', 'con-plan');
    await expect(page.getByTestId('con-plan-open')).toBeVisible();
    await expect(page.getByTestId('con-plan-approve')).toHaveCount(0);
    await expect(page.getByTestId('con-plan-withdraw')).toBeVisible();
    await office(page, RABIA, '/backoffice/con/milestones?project=prj_heights&tab=plan', 'con-plan');
    await expect(page.locator('[data-testid="con-plan-open"] [data-changed="true"]')).toHaveCount(1);
    await page.getByTestId('con-plan-approve').click();
    await expect(page.getByTestId('con-plan-open')).toHaveCount(0);
    await expect(page.locator('[data-testid="con-plan-version"][data-n="2"]')).toHaveAttribute('data-state', 'approved');
    await expect(page.locator('[data-testid="con-plan-version"][data-n="1"]')).toHaveAttribute('data-state', 'superseded');
    // A reader sees the versions without their reasons.
    await office(page, 'manager', '/backoffice/con/milestones?project=prj_heights&tab=plan', 'con-plan');
    await expect(page.getByTestId('con-plan-versions')).toContainText('Reason shown to the people who work this project');
    await expect(page.getByTestId('con-plan-versions')).not.toContainText('Facade panel delivery');
    expect(consoleErrors).toEqual([]);
  });
});

test.describe('Gate E.10 — updates: draft → review → approved for publication by someone else; publication withheld (E-21)', () => {
  test('Adeel writes and submits an update; Kamil approves it on the preview; Publish is withheld; withdrawal leaves a tombstone', async ({ page, consoleErrors }, testInfo) => {
    test.setTimeout(240_000);
    await start(page);
    await office(page, ADEEL, '/backoffice/con/new-update?project=prj_heights', 'con-editor-form');
    // Inline validation first: nothing is created.
    await page.getByTestId('con-editor-submit').click();
    await expect(page.getByTestId('con-editor-form')).toContainText('Use 5 to 90 characters.');
    await expect(page.getByTestId('con-editor-form')).toContainText('Use 20 to 600 characters.');
    await pick(page, 'con-editor-milestone', 'Struct', /Structure/);
    await page.getByTestId('con-editor-audience-tower').check();
    await pick(page, 'con-editor-tower', 'A', /Tower A/);
    await page.getByTestId('con-editor-title').fill('Tower A: roof slab poured');
    await page.getByTestId('con-editor-body').fill('The roof slab of Tower A was poured this week and is curing. (Demo update, fictional.)');
    await page.getByTestId('con-editor-image-construction-cranes').click();
    await expect(page.getByTestId('con-editor-alt-construction-cranes')).toHaveValue(/Tower cranes/);
    await page.getByTestId('con-editor-submit').click();
    await expect(page.getByTestId('con-preview')).toHaveAttribute('data-state', 'in_review');
    const url = new URL(page.url());
    const id = url.searchParams.get('record')!;
    expect(id).toMatch(/^cup_/);
    // The author cannot approve; publication is withheld for everyone and says why.
    await expect(page.getByTestId('con-review-approve')).toHaveCount(0);
    await expect(page.getByTestId('con-publish')).toBeDisabled();
    await expect(page.getByTestId('con-publish-withheld')).toContainText(/Not enabled — owner decision E-⁠?21 pending\./);
    // Kamil reviews: the buyer view is the portal's own page; the audience is rules and a count.
    await office(page, KAMIL, `/backoffice/con/customer-publication-preview?record=${id}`, 'con-preview');
    await expect(page.getByTestId('con-buyer-view')).toContainText('Tower A: roof slab poured');
    await expect(page.getByTestId('con-buyer-view')).toContainText('Milestones');
    await expect(page.getByTestId('con-buyer-view')).toContainText('Site updates');
    await expect(page.getByTestId('con-audience-rules').locator('li')).toHaveCount(6);
    await expect(page.getByTestId('con-audience-panel')).toContainText('Only buyers of this tower.');
    await expect(page.getByTestId('con-audience-panel')).not.toContainText('Usman');
    await axe(page, testInfo, 'e10-preview-reviewer');
    await page.getByTestId('con-review-approve').click();
    await expect(page.getByTestId('con-preview')).toHaveAttribute('data-state', 'approved');
    await expect(page.getByTestId('update-state').first()).toContainText('Approved for publication — not published');
    await expect(page.getByTestId('con-publish')).toBeDisabled();
    // It is in the media timeline (approved, not published).
    await office(page, 'manager', '/backoffice/con/media-timeline?project=prj_heights', 'con-media');
    await expect(page.locator('[data-testid="con-media-item"]')).toHaveCount(1);
    await expect(page.getByTestId('con-media-item')).toContainText('not published');
    // Kamil takes it down with a reason: a tombstone; the reader does not see the reason.
    await office(page, KAMIL, `/backoffice/con/customer-publication-preview?record=${id}`, 'con-preview');
    await page.getByTestId('con-review-withdraw').click();
    await expect(page.getByTestId('con-review-note')).toBeVisible();
    // Refused without a note: the field says so and nothing changed.
    await expect(page.getByTestId('con-review-note')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByTestId('con-preview')).toHaveAttribute('data-state', 'approved');
    await page.getByTestId('con-review-note').fill('The slab photo shows the wrong tower (demo).');
    await page.getByTestId('con-review-withdraw').click();
    await expect(page.getByTestId('con-preview')).toHaveAttribute('data-state', 'withdrawn');
    await office(page, 'manager', '/backoffice/con/media-timeline?project=prj_heights', 'con-media');
    await expect(page.getByTestId('con-media-tombstone')).toBeVisible();
    await expect(page.getByTestId('con-media-tombstone-reason')).toHaveCount(0);
    await expect(page.getByTestId('con-media-item')).toHaveCount(0);
    await office(page, KAMIL, '/backoffice/con/media-timeline?project=prj_heights', 'con-media');
    await expect(page.getByTestId('con-media-tombstone-reason')).toContainText('wrong tower');
    expect(consoleErrors).toEqual([]);
  });

  test('the update list shows each state apart; a reader sees approved and withdrawn only; drafts are their author’s', async ({ page, consoleErrors }) => {
    await start(page);
    await office(page, ADEEL, '/backoffice/con/construction-update-list', 'con-updates');
    for (const s of ['draft', 'in_review', 'approved', 'returned', 'withdrawn']) await expect(page.locator(`[data-testid="con-updates-group"][data-state="${s}"]`)).toBeVisible();
    await expect(page.locator('[data-testid="con-updates-group"][data-state="draft"]')).toHaveAttribute('data-count', '1');
    await office(page, KAMIL, '/backoffice/con/construction-update-list?state=in_review', 'con-updates');
    await expect(page.locator('[data-testid="con-updates-group"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="con-update-row"][data-update="cup_lsp_0001"]')).toBeVisible();
    await office(page, KAMIL, '/backoffice/con/construction-update-list', 'con-updates');
    await expect(page.locator('[data-testid="con-updates-group"][data-state="draft"]')).toHaveAttribute('data-count', '0');
    await office(page, 'manager', '/backoffice/con/construction-update-list', 'con-updates');
    await expect(page.locator('[data-testid="con-updates-group"]')).toHaveCount(2);
    await expect(page.getByTestId('con-updates-narrow')).toBeVisible();
    // The management dashboard's site-report link lands on this list for its project.
    await page.goto(`${BO}/backoffice/con/construction-update-list?record=prj_heights`);
    await expect(page.getByTestId('con-updates')).toHaveAttribute('data-project', 'prj_heights');
    // A colleague's draft is the "not found" of an update never issued.
    await office(page, KAMIL, '/backoffice/con/customer-publication-preview?record=cup_lsp_0003', 'state-not-found');
    await office(page, KAMIL, '/backoffice/con/customer-publication-preview?record=cup_never', 'state-not-found');
    expect(consoleErrors).toEqual([]);
  });

  test('nothing reaches the buyer portal: PORTAL-012 is unchanged after an approval in the office', async ({ page, consoleErrors }) => {
    await start(page, KAMIL);
    await office(page, KAMIL, '/backoffice/con/customer-publication-preview?record=cup_lsp_0001', 'con-preview');
    await page.getByTestId('con-review-approve').click();
    await expect(page.getByTestId('con-preview')).toHaveAttribute('data-state', 'approved');
    // The resident's own app (another origin): its session and chosen text size, then PORTAL-012.
    await page.goto(`${CU}/customer/portal`);
    await page.evaluate((display) => {
      localStorage.setItem('demo:session:customer', JSON.stringify({ personaId: 'resident', projectId: 'all' }));
      localStorage.setItem(display, JSON.stringify({ version: 1, textScale: 1, chosenAt: '2026-10-26T00:00:00Z' }));
    }, displayKey('resident'));
    await page.goto(`${CU}/customer/portal/construction-updates`);
    await expect(page.getByTestId('portal-construction-page')).toBeVisible();
    await expect(page.getByTestId('portal-construction-page')).toContainText('64%');
    await expect(page.getByTestId('portal-construction-page')).not.toContainText('12th-floor slab poured');
    expect(consoleErrors).toEqual([]);
  });
});

test.describe('Gate E.10 — scope, roles and access outcomes', () => {
  test('the Heights-only site engineer gets "not found" for Larkspur Gardens; Crescent Bay Plaza is refused like an unknown project', async ({ page, consoleErrors }) => {
    await start(page);
    await office(page, ADEEL, '/backoffice/con/milestones?project=prj_gardens', 'state-not-found');
    await office(page, ADEEL, '/backoffice/con/milestones?project=prj_never', 'state-not-found');
    await office(page, ADEEL, '/backoffice/con/construction-dashboard', 'con-dashboard');
    await expect(page.getByTestId('con-project')).toHaveAttribute('data-project', 'prj_heights');
    // Crescent Bay's manager: Towers only.
    await become(page, 'cb_manager', 'tnt_crescent');
    await page.goto(`${BO}/backoffice/con/construction-dashboard`);
    await expect(page.getByTestId('con-dashboard')).toHaveAttribute('data-project', 'prj_cb_towers');
    await page.goto(`${BO}/backoffice/con/milestones?project=prj_cb_plaza`);
    await expect(page.getByTestId('state-not-found')).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test('PRJ-008: live for Mehwish, "not part of your role" for Hamza, the access outcome for Nadia; Project 360 links to it', async ({ page, consoleErrors }) => {
    await start(page, 'lsp_project_manager');
    await office(page, 'lsp_project_manager', '/backoffice/prj/project-360-workspace?record=prj_heights', 'project-360');
    await page.getByTestId('p360-construction-link').getByRole('link').click();
    await expect(page.getByTestId('con-overview')).toHaveAttribute('data-state', 'live');
    await expect(page.getByTestId('con-overview-links')).toBeVisible();
    await office(page, 'lsp_sales_manager', '/backoffice/prj/project-construction-overview?record=prj_heights', 'con-overview');
    await expect(page.getByTestId('con-overview-outcome')).toHaveAttribute('data-state', 'no_permission');
    await office(page, 'manager', '/backoffice/prj/project-360-workspace?record=prj_heights', 'project-360');
    await expect(page.getByTestId('p360-construction-link')).toHaveCount(0);
    await page.goto(`${BO}/backoffice/prj/project-construction-overview?record=prj_heights`);
    await expect(page.getByTestId('access-outcome')).toHaveAttribute('data-reason', 'permission_missing');
    expect(consoleErrors).toEqual([]);
  });

  test('a reader (Nadia) sees no maker or checker control; the editor tells her who drafts updates', async ({ page, consoleErrors }) => {
    await start(page, 'manager');
    await office(page, 'manager', '/backoffice/con/construction-dashboard', 'con-dashboard');
    await expect(page.getByTestId('con-dash-new-update')).toHaveCount(0);
    await expect(page.locator('[data-testid="con-kpis"] [data-testid^="con-kpi-"]')).toHaveCount(3);
    await office(page, 'manager', '/backoffice/con/milestones?project=prj_heights', 'con-ms-list');
    await expect(page.getByTestId('con-ms-report')).toHaveCount(0);
    await expect(page.getByTestId('con-open-report')).toHaveCount(0);
    await office(page, 'manager', '/backoffice/con/new-update', 'con-editor-readonly');
    await office(page, 'manager', '/backoffice/con/customer-publication-preview?record=cup_lsp_0001', 'state-not-found');
    expect(consoleErrors).toEqual([]);
  });

  test('the Construction menu item is for the new construction people only; every KPI opens filtered records', async ({ page, consoleErrors }) => {
    await start(page, RABIA);
    await office(page, RABIA, '/backoffice/con/construction-dashboard?project=prj_heights', 'con-dashboard');
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Construction', exact: true }).first()).toBeVisible();
    await page.getByTestId('con-kpi-plan_revision').click();
    await expect(page).toHaveURL(/milestones\?project=prj_heights&tab=plan/);
    await expect(page.getByTestId('con-plan-open')).toBeVisible();
    await office(page, RABIA, '/backoffice/con/construction-dashboard?project=prj_heights', 'con-dashboard');
    await page.getByTestId('con-kpi-in_review').click();
    await expect(page).toHaveURL(/construction-update-list\?project=prj_heights&state=in_review/);
    await expect(page.locator('[data-testid="con-updates-group"]')).toHaveCount(1);
    await office(page, 'manager', '/backoffice/con/construction-dashboard', 'con-dashboard');
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Construction', exact: true })).toHaveCount(0);
    expect(consoleErrors).toEqual([]);
  });

  test('the construction tour starts from the dashboard and walks its controls', async ({ page, consoleErrors }) => {
    await start(page, RABIA);
    await office(page, RABIA, '/backoffice/con/construction-dashboard', 'con-dashboard');
    await page.getByTestId('con-tour').click();
    const card = page.getByTestId('tour-card');
    await expect(card).toHaveAttribute('data-step-id', 'intro');
    for (const step of ['project', 'kpis', 'progress', 'navigation', 'policy']) {
      await page.getByTestId('tour-next').click();
      await expect(card).toHaveAttribute('data-step-id', step);
    }
    await page.getByTestId('tour-skip').click();
    await expect(card).toHaveCount(0);
    expect(consoleErrors).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// Both languages, every width, 320 px at 200 %, dark mode, the keyboard
// ---------------------------------------------------------------------------------------------

const SCREENS: Array<[string, string, string, string]> = [
  ['overview', 'lsp_project_manager', '/backoffice/prj/project-construction-overview?record=prj_heights', 'con-overview'],
  ['dashboard', RABIA, '/backoffice/con/construction-dashboard?project=prj_heights', 'con-dashboard'],
  ['milestones', RABIA, '/backoffice/con/milestones?project=prj_heights', 'con-ms-list'],
  ['plan', RABIA, '/backoffice/con/milestones?project=prj_heights&tab=plan', 'con-plan'],
  ['report', ADEEL, '/backoffice/con/milestones?project=prj_heights&record=cmc_lsp_0001', 'con-report-detail'],
  ['updates', ADEEL, '/backoffice/con/construction-update-list', 'con-updates'],
  ['editor', ADEEL, '/backoffice/con/new-update?project=prj_heights', 'con-editor-form'],
  ['preview', KAMIL, '/backoffice/con/customer-publication-preview?record=cup_lsp_0001', 'con-preview'],
  ['media', 'manager', '/backoffice/con/media-timeline', 'con-media'],
];

const lang = (locale: Locale) => (locale === 'ur-PK' ? 'ur' : 'en');

for (const locale of ['en-PK', 'ur-PK'] as const) {
  test(`E.10 screens in ${lang(locale)}: axe at 1440 and 390 px, no sideways scroll`, async ({ page, consoleErrors }, testInfo) => {
    test.setTimeout(420_000);
    await start(page, ADEEL, locale);
    for (const [name, persona, path, ready] of SCREENS) {
      await become(page, persona);
      for (const [vp, size] of [['1440', VIEWPORTS.desktop], ['390', VIEWPORTS.phone]] as const) {
        await page.setViewportSize(size);
        await page.goto(`${BO}${path}`);
        await expect(page.getByTestId(ready).first()).toBeVisible();
        if (locale === 'ur-PK') await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
        await axe(page, testInfo, `e10-${name}-${vp}-${locale}`);
        expect(await overflowOf(page), `${name} ${vp} ${locale}`).toBeLessThanOrEqual(0);
      }
    }
    expect(consoleErrors).toEqual([]);
  });

  test(`320 × 700, ${lang(locale)}, text 200 %: every E.10 screen is not clipped, spilled or broken mid-word or mid-reference`, async ({ page, consoleErrors }) => {
    test.setTimeout(300_000);
    await page.setViewportSize(PHONE);
    await start(page, ADEEL, locale);
    await textScale200(page);
    const found: Record<string, unknown> = {};
    for (const [name, persona, path, ready] of SCREENS) {
      await become(page, persona);
      await page.goto(`${BO}${path}`);
      await expect(page.getByTestId(ready).first()).toBeVisible();
      const scope = name === 'report' ? page.getByTestId('con-report-drawer') : page;
      const [problems, refs, overflow] = await withoutPortalCopy(page, async () => [await layoutProblems(scope), await brokenReferences(scope), await overflowOf(page)] as const);
      // Wave 3 integration (Issue #35 §6, F-E10-07; N1 and N2 too): no text on a progress ring's arc, no currency split
      // from its amount, no separator alone on a line (the PORTAL-012 copy stays set aside: F-E10-01, tracked apart).
      const [rings, currencies, separators] = await withoutPortalCopy(page, async () => [await ringOverlaps(scope), await splitCurrencies(scope), await orphanSeparators(scope)] as const);
      if (rings.length || currencies.length || separators.length) found[`${name} (Wave 3 checks)`] = { rings, currencies, separators };
      if (problems.length || refs.length || overflow > 0) found[name] = { problems, refs, overflow };
    }
    expect(found, `${lang(locale)} 200 %`).toEqual({});
    expect(consoleErrors).toEqual([]);
  });

  test(`dark mode (${lang(locale)}, 390 px): the E.10 screens pass axe with nothing clipped`, async ({ page, consoleErrors }, testInfo) => {
    test.setTimeout(300_000);
    await page.setViewportSize(VIEWPORTS.phone);
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date('2026-10-26T15:10:00+05:00'));
    await seed(page, { persona: as(ADEEL), locale });
    for (const [name, persona, path, ready] of SCREENS.filter(([n]) => ['dashboard', 'milestones', 'editor', 'preview', 'overview'].includes(n))) {
      await become(page, persona);
      await page.goto(`${BO}${path}`);
      await expect(page.getByTestId(ready).first()).toBeVisible();
      await axe(page, testInfo, `e10-${name}-390-dark-${locale}`);
      expect(await withoutPortalCopy(page, () => layoutProblems(page)), `${name} dark ${lang(locale)}`).toEqual([]);
    }
    expect(consoleErrors).toEqual([]);
  });
}

test('320 × 700, 200 %: the keyboard reaches every control of the dashboard, milestones, editor and preview without the header or bar covering it', async ({ page, consoleErrors }) => {
  test.setTimeout(240_000);
  await page.setViewportSize(PHONE);
  await start(page, RABIA);
  await textScale200(page);
  for (const [persona, path, ready] of [
    [RABIA, '/backoffice/con/construction-dashboard?project=prj_heights', 'con-dashboard'],
    [RABIA, '/backoffice/con/milestones?project=prj_heights', 'con-ms-list'],
    [ADEEL, '/backoffice/con/new-update?project=prj_heights', 'con-editor-form'],
    [KAMIL, '/backoffice/con/customer-publication-preview?record=cup_lsp_0001', 'con-preview'],
  ] as const) {
    await become(page, persona);
    await page.goto(`${BO}${path}`);
    await expect(page.getByTestId(ready).first()).toBeVisible();
    const stops = await focusWalk(page, { header: OFFICE_HEADER, bar: OFFICE_BAR, max: 90 });
    expect(stops.length, `${path}: controls reached`).toBeGreaterThan(2);
    expect(stops.filter((s) => s.issue), path).toEqual([]);
  }
  expect(consoleErrors).toEqual([]);
});
