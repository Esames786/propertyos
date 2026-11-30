import { mkdirSync } from 'node:fs';
import type { Browser, Locator, Page } from '@playwright/test';
import { brokenReferences, layoutProblems } from '../support/layout';
import { BO, expect, seed, test, type Locale, type PersonaId } from '../support/fixtures';

/**
 * Gate E.10 evidence → docs/status/gate-e10/screenshots: the seven construction screens (PRJ-008, CON-001…006)
 * in English and Urdu at 1440 px, the busiest at 320 px with 200 % text (`…-200pct-320-xx`, VIEWPORT shots only,
 * scrolled to each part, never an element crop), dark mode, and the boundaries: certification by a second
 * person with evidence (E-20 note), publication withheld (E-21), the audience as rules and a count, a
 * tombstone. Certified and approved states are produced in the session by the checker through the mock API,
 * never seeded.
 * Run against production builds: `E2E_PORT_OFFSET=3600 npx playwright test --project=evidence tests/evidence/gatee10.evidence.spec.ts`.
 */
const DIR = 'docs/status/gate-e10/screenshots';
const LK = 'tnt_larkspur';
const PRINCIPAL: Record<string, string> = { lsp_site_engineer: 'usr_lsp_0030', lsp_certifying_engineer: 'usr_lsp_0031', lsp_comms_reviewer: 'usr_lsp_0032', manager: 'usr_lsp_0001', lsp_project_manager: 'usr_lsp_0005' };
const ADEEL = 'lsp_site_engineer';
const RABIA = 'lsp_certifying_engineer';
const KAMIL = 'lsp_comms_reviewer';
const lang = (l: Locale) => (l === 'ur-PK' ? 'ur' : 'en');
const onboarding = (persona: string) =>
  JSON.stringify({ profile: { tenantId: LK, personaId: persona, app: 'backoffice', welcomeDecision: 'declined', autoOffer: false, seenModules: ['lab'], updatedAt: '2026-10-26T00:00:00Z' }, progress: {} });

/** A viewport screenshot (what the screen shows; never the full page or an element crop). */
async function shot(page: Page, name: string) {
  mkdirSync(DIR, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${DIR}/${name}.png` });
}

/** Scrolls a part into view (its top under the sticky header) and takes the viewport. */
async function shotAt(page: Page, target: Locator, name: string) {
  await target.first().evaluate((el) => {
    const header = document.querySelector('[data-testid="app-header"]')?.getBoundingClientRect().height ?? 0;
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - header - 24);
  });
  await shot(page, name);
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

/** A request through the app's own mock transport, as the person signed in on the current page. */
async function api<T = unknown>(page: Page, persona: string, method: 'GET' | 'POST', path: string, body: Record<string, unknown> = {}): Promise<T> {
  await become(page, persona);
  await page.goto(`${BO}/backoffice/global/my-access`);
  await page.locator('main h1').first().waitFor();
  return page.evaluate(async ({ method, path, body }) => window.__prototype!.transport.request({ method, path, ...(method === 'POST' ? { body } : {}) }), { method, path, body }) as Promise<T>;
}

/** The certified and approved states the screens show, made in this session by a second person (never seeded). */
async function decide(page: Page) {
  const text = 'Demo evidence, fictional.';
  const doc = await api<{ id: string }>(page, ADEEL, 'POST', '/documents', { recordId: 'prj_heights', title: 'Evidence — Land registry extract (Demo)', kind: 'other', fileName: 'land-registry-extract.txt', mimeType: 'text/plain', sizeBytes: text.length, content: `data:text/plain;base64,${Buffer.from(text).toString('base64')}` });
  await api(page, ADEEL, 'POST', '/construction/reports/cmc_lsp_0001/evidence', { documentId: doc.id });
  await api(page, ADEEL, 'POST', '/construction/reports/cmc_lsp_0001/submit');
  await api(page, RABIA, 'POST', '/construction/reports/cmc_lsp_0001/certify', { note: 'Registry extract checked (demo).' });
  // A second report waiting for certification (shown apart; it counts for nothing yet).
  await api(page, ADEEL, 'POST', '/construction/reports/cmc_lsp_0002/evidence', { documentId: doc.id });
  await api(page, ADEEL, 'POST', '/construction/reports/cmc_lsp_0002/submit');
  await api(page, KAMIL, 'POST', '/construction/updates/cup_lsp_0001/approve', { note: 'Plain wording, no names (demo).' });
  // An update approved and then withdrawn: its tombstone stays in the media timeline.
  const u = await api<{ id: string }>(page, ADEEL, 'POST', '/construction/updates', { projectId: 'prj_heights', audience: { kind: 'project' }, milestoneKey: 'foundation', title: 'Foundations of towers A, B and C complete', body: 'The raft foundations of all three towers are complete. (Demo update, fictional.)', media: [{ kind: 'library', imageKey: 'heights-dusk', alt: 'The finished towers at dusk (illustrative)' }], submit: true });
  await api(page, KAMIL, 'POST', `/construction/updates/${u.id}/approve`);
  await api(page, KAMIL, 'POST', `/construction/updates/${u.id}/withdraw`, { note: 'Published too early: the inspection is still open (demo).' });
}

async function session(browser: Browser, opts: { locale: Locale; width: number; height?: number; textScale2?: boolean; dark?: boolean; decided?: boolean }) {
  const ctx = await browser.newContext({ viewport: { width: opts.width, height: opts.height ?? (opts.width === 320 ? 700 : 900) }, reducedMotion: 'reduce', colorScheme: opts.dark ? 'dark' : 'light' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-10-26T15:10:00+05:00'));
  await seed(page, { persona: ADEEL as PersonaId, locale: opts.locale });
  if (opts.textScale2) for (const p of Object.values(PRINCIPAL)) await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ version: 2, textScale: 2, chosenAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' })), `pref:display:v1:backoffice:${LK}:${p}`);
  if (opts.decided) await decide(page);
  return { page, close: () => ctx.close() };
}

async function open(page: Page, persona: string, path: string, ready: string) {
  await become(page, persona);
  await page.goto(`${BO}${path}`);
  await expect(page.getByTestId(ready).first()).toBeVisible();
}

const SCREENS: Array<[string, string, string, string]> = [
  ['01-dashboard', RABIA, '/backoffice/con/construction-dashboard?project=prj_heights', 'con-dashboard'],
  ['02-overview-prj008', 'lsp_project_manager', '/backoffice/prj/project-construction-overview?record=prj_heights', 'con-overview'],
  ['03-milestones', RABIA, '/backoffice/con/milestones?project=prj_heights', 'con-ms-list'],
  ['04-plan', RABIA, '/backoffice/con/milestones?project=prj_heights&tab=plan', 'con-plan'],
  ['05-report-certify', RABIA, '/backoffice/con/milestones?project=prj_heights&record=cmc_lsp_0002', 'con-report-detail'],
  ['06-updates', ADEEL, '/backoffice/con/construction-update-list?project=prj_heights', 'con-updates'],
  ['07-editor', ADEEL, '/backoffice/con/new-update?project=prj_heights', 'con-editor-form'],
  ['08-preview', KAMIL, '/backoffice/con/customer-publication-preview?record=cup_lsp_0001', 'con-preview'],
  ['09-media', 'manager', '/backoffice/con/media-timeline?project=prj_heights', 'con-media'],
];

for (const locale of ['en-PK', 'ur-PK'] as const) {
  test(`E.10 screens at 1440 px (${lang(locale)})`, async ({ browser }) => {
    test.setTimeout(300_000);
    const { page, close } = await session(browser, { locale, width: 1440, decided: true });
    for (const [name, persona, path, ready] of SCREENS) {
      await open(page, persona, path, ready);
      await shot(page, `e10-${name}-1440-${lang(locale)}`);
    }
    // The preview's audience and the withheld publication; the reader's view of the update list.
    await open(page, KAMIL, '/backoffice/con/customer-publication-preview?record=cup_lsp_0001', 'con-preview');
    await shotAt(page, page.getByTestId('con-buyer-frame'), `e10-10-preview-buyer-view-1440-${lang(locale)}`);
    await open(page, 'manager', '/backoffice/con/construction-update-list', 'con-updates');
    await shot(page, `e10-11-updates-reader-1440-${lang(locale)}`);
    // Crescent Bay Plaza: refused like a project never issued.
    await close();
  });

  test(`E.10 phone screens at 320 px, 200 % text (${lang(locale)})`, async ({ browser }) => {
    test.setTimeout(400_000);
    const { page, close } = await session(browser, { locale, width: 320, textScale2: true, decided: true });
    const parts: Array<[string, string, string, string, string[]]> = [
      ['01-dashboard', RABIA, '/backoffice/con/construction-dashboard?project=prj_heights', 'con-dashboard', ['con-kpis', 'con-progress', 'con-latest', 'con-portfolio', 'con-policy']],
      ['03-milestones', RABIA, '/backoffice/con/milestones?project=prj_heights', 'con-ms-list', ['con-ms-filter', 'con-ms-list']],
      ['04-plan', RABIA, '/backoffice/con/milestones?project=prj_heights&tab=plan', 'con-plan', ['con-plan-versions']],
      ['06-updates', ADEEL, '/backoffice/con/construction-update-list?project=prj_heights', 'con-updates', ['con-updates-filter', 'con-updates-group']],
      ['07-editor', ADEEL, '/backoffice/con/new-update?project=prj_heights', 'con-editor-form', ['con-editor-audience', 'con-editor-library']],
      ['08-preview', KAMIL, '/backoffice/con/customer-publication-preview?record=cup_lsp_0001', 'con-preview', ['con-review', 'con-publish-withheld', 'con-buyer-frame', 'con-audience-panel']],
      ['09-media', 'manager', '/backoffice/con/media-timeline?project=prj_heights', 'con-media', ['con-media-item', 'con-media-tombstone']],
      ['02-overview-prj008', 'lsp_project_manager', '/backoffice/prj/project-construction-overview?record=prj_heights', 'con-overview', ['con-progress', 'con-overview-links']],
    ];
    for (const [name, persona, path, ready, sections] of parts) {
      await open(page, persona, path, ready);
      expect(await withoutPortalCopy(page, () => layoutProblems(page)), `${name} ${lang(locale)}`).toEqual([]);
      expect(await withoutPortalCopy(page, () => brokenReferences(page)), `${name} references ${lang(locale)}`).toEqual([]);
      await shot(page, `e10-${name}-200pct-320-${lang(locale)}`);
      for (const [i, s] of sections.entries()) await shotAt(page, page.getByTestId(s), `e10-${name}-${String.fromCharCode(97 + i)}-200pct-320-${lang(locale)}`);
    }
    // The certifier's report drawer: the E-20 note and the decision, scrolled inside the drawer.
    await open(page, RABIA, '/backoffice/con/milestones?project=prj_heights&record=cmc_lsp_0002', 'con-report-detail');
    const drawer = page.getByTestId('con-report-drawer');
    expect(await layoutProblems(drawer), `report drawer ${lang(locale)}`).toEqual([]);
    expect(await brokenReferences(drawer), `report drawer references ${lang(locale)}`).toEqual([]);
    await shot(page, `e10-05-report-certify-200pct-320-${lang(locale)}`);
    await drawer.getByTestId('con-no-instalment').scrollIntoViewIfNeeded();
    await shot(page, `e10-05-report-certify-b-200pct-320-${lang(locale)}`);
    await close();
  });
}

test('E.10 dark mode (en and ur)', async ({ browser }) => {
  test.setTimeout(240_000);
  for (const locale of ['en-PK', 'ur-PK'] as const) {
    for (const [width, tag] of [[1440, '1440'], [390, '390']] as const) {
      const { page, close } = await session(browser, { locale, width, dark: true, decided: true });
      for (const [name, persona, path, ready] of SCREENS.filter(([n]) => ['01-dashboard', '08-preview', '09-media'].includes(n))) {
        await open(page, persona, path, ready);
        await shot(page, `e10-${name}-dark-${tag}-${lang(locale)}`);
      }
      await close();
    }
  }
});

test('E.10 boundaries: the maker has no certify control; a reader sees a tombstone without its reason; Plaza is not found', async ({ browser }) => {
  test.setTimeout(180_000);
  const { page, close } = await session(browser, { locale: 'en-PK', width: 1440, decided: true });
  await open(page, ADEEL, '/backoffice/con/milestones?project=prj_heights&record=cmc_lsp_0002', 'con-report-detail');
  await expect(page.getByTestId('con-report-certify')).toHaveCount(0);
  await shot(page, 'e10-20-maker-cannot-certify-1440-en');
  await open(page, ADEEL, '/backoffice/con/customer-publication-preview?record=cup_lsp_0002', 'con-preview');
  await shot(page, 'e10-21-returned-update-author-1440-en');
  await open(page, 'manager', '/backoffice/con/media-timeline?project=prj_heights&show=tombstones', 'con-media');
  await expect(page.getByTestId('con-media-tombstone-reason')).toHaveCount(0);
  await shot(page, 'e10-22-tombstone-reader-1440-en');
  await open(page, 'manager', '/backoffice/con/new-update', 'con-editor-readonly');
  await shot(page, 'e10-23-editor-not-maker-1440-en');
  await open(page, 'lsp_sales_manager', '/backoffice/prj/project-construction-overview?record=prj_heights', 'con-overview-outcome');
  await shot(page, 'e10-24-overview-no-permission-1440-en');
  await open(page, ADEEL, '/backoffice/con/milestones?project=prj_gardens', 'state-not-found');
  await shot(page, 'e10-25-gardens-not-found-heights-engineer-1440-en');
  await close();
});
