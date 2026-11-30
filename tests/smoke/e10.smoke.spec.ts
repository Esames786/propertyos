import type { Page } from '@playwright/test';
import { BO, expect, seed, test, waitForApp, type PersonaId } from '../support/fixtures';
import { layoutProblems } from '../support/layout';

/**
 * Gate E.10 cross-browser smoke (Firefox and WebKit projects): a progress report submitted with evidence is
 * certified by a second person and moves certified progress; an update approved for publication keeps
 * "Publish to buyers" withheld (E-21); a reader sees the tombstone without its reason; the dashboard at 320 px
 * with 200 % text in Urdu. No searchable picker is typed into here (the known WebKit fill-then-click flake):
 * states are made through the app's own mock transport; the full checks run in Chromium
 * (tests/e2e/e10-construction.spec.ts). Business date: 26 October 2026.
 */
const LK = 'tnt_larkspur';
const onboarding = (persona: string) =>
  JSON.stringify({ profile: { tenantId: LK, personaId: persona, app: 'backoffice', welcomeDecision: 'declined', autoOffer: false, seenModules: ['lab'], updatedAt: '2026-10-26T00:00:00Z' }, progress: {} });

async function at(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2026-10-26T15:10:00+05:00'));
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

async function as(page: Page, persona: string, path: string, ready: string) {
  await become(page, persona);
  await waitForApp(page);
  await page.goto(`${BO}${path}`);
  await expect(page.getByTestId(ready).first()).toBeVisible();
}

async function api(page: Page, persona: string, path: string, body: Record<string, unknown> = {}) {
  await as(page, persona, '/backoffice/global/my-access', 'my-access-page');
  return page.evaluate(async ({ path, body }) => window.__prototype!.transport.request({ method: 'POST', path, body }), { path, body }) as Promise<{ id: string }>;
}

/** Firefox's own cancelled font request (NS_BINDING_ABORTED) is the browser, not the app. */
const appErrors = (errors: string[]) => errors.filter((e) => !(e.includes('downloadable font: download failed') && e.includes('status=2152398850')));

test('a report submitted with evidence is certified by someone else and moves certified progress', async ({ page, consoleErrors }) => {
  test.setTimeout(120_000);
  await at(page);
  await seed(page, { persona: 'lsp_site_engineer' as PersonaId });
  const text = 'Demo evidence, fictional.';
  const doc = await api(page, 'lsp_site_engineer', '/documents', { recordId: 'prj_heights', title: 'Evidence — Land (Demo)', kind: 'other', fileName: 'land.txt', mimeType: 'text/plain', sizeBytes: text.length, content: `data:text/plain;base64,${btoa(text)}` });
  await api(page, 'lsp_site_engineer', '/construction/reports/cmc_lsp_0001/evidence', { documentId: doc.id });
  await api(page, 'lsp_site_engineer', '/construction/reports/cmc_lsp_0001/submit');
  await as(page, 'lsp_certifying_engineer', '/backoffice/con/milestones?project=prj_heights&record=cmc_lsp_0001', 'con-report-detail');
  await expect(page.getByTestId('con-no-instalment')).toBeVisible();
  await page.getByTestId('con-report-certify').click();
  await expect(page.getByTestId('con-report-detail')).toHaveAttribute('data-state', 'certified');
  await as(page, 'manager', '/backoffice/con/construction-dashboard?project=prj_heights', 'con-dashboard');
  await expect(page.getByTestId('con-progress')).toHaveAttribute('data-progress', '0.1');
  expect(appErrors(consoleErrors)).toEqual([]);
});

test('an update approved for publication keeps "Publish to buyers" withheld; a withdrawal leaves a tombstone without its reason for a reader', async ({ page, consoleErrors }) => {
  test.setTimeout(120_000);
  await at(page);
  await seed(page, { persona: 'lsp_comms_reviewer' as PersonaId });
  await as(page, 'lsp_comms_reviewer', '/backoffice/con/customer-publication-preview?record=cup_lsp_0001', 'con-preview');
  await page.getByTestId('con-review-approve').click();
  await expect(page.getByTestId('con-preview')).toHaveAttribute('data-state', 'approved');
  await expect(page.getByTestId('con-publish')).toBeDisabled();
  await expect(page.getByTestId('con-publish-withheld')).toHaveAttribute('data-decision', 'E-21');
  await page.getByTestId('con-review-note').fill('Wrong tower in the photo (demo).');
  await page.getByTestId('con-review-withdraw').click();
  await expect(page.getByTestId('con-preview')).toHaveAttribute('data-state', 'withdrawn');
  await as(page, 'manager', '/backoffice/con/media-timeline?project=prj_heights', 'con-media');
  await expect(page.getByTestId('con-media-tombstone')).toBeVisible();
  await expect(page.getByTestId('con-media-tombstone-reason')).toHaveCount(0);
  expect(appErrors(consoleErrors)).toEqual([]);
});

test('the construction dashboard at 320 px with 200 % text in Urdu: nothing clipped or spilled', async ({ page, consoleErrors }) => {
  test.setTimeout(90_000);
  await at(page);
  await page.setViewportSize({ width: 320, height: 700 });
  await seed(page, { persona: 'lsp_certifying_engineer' as PersonaId, locale: 'ur-PK' });
  await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ version: 2, textScale: 2, chosenAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' })), `pref:display:v1:backoffice:${LK}:usr_lsp_0031`);
  await as(page, 'lsp_certifying_engineer', '/backoffice/con/construction-dashboard?project=prj_heights', 'con-dashboard');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  expect(await layoutProblems(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(appErrors(consoleErrors)).toEqual([]);
});
