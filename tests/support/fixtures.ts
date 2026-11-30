import { test as base, expect, type Page } from '@playwright/test';

/** E2E_PORT_OFFSET (see playwright.config.ts) moves all three origins together for an isolated run. */
const OFFSET = Number(process.env.E2E_PORT_OFFSET ?? 0);
export const BO = `http://localhost:${5173 + OFFSET}`;
export const CU = `http://localhost:${5174 + OFFSET}`;
export const HQ = `http://localhost:${5175 + OFFSET}`;

export type PersonaId =
  | 'manager'
  | 'sales'
  | 'finance'
  | 'resident'
  | 'facility_manager'
  | 'society_admin'
  | 'cb_manager'
  | 'cedar_treasurer'
  | 'alnoor_manager'
  | 'alnoor_treasurer'
  | 'alnoor_guard'
  | 'alnoor_accounts'
  | 'alnoor_admin'
  | 'alnoor_maintenance'
  | 'alnoor_technician'
  | 'alnoor_resident_a101'
  | 'alnoor_tenant_a102'
  | 'alnoor_owner_a201'
  | 'alnoor_tenant_a202'
  | 'rb_director'
  | 'rb_manager'
  | 'rb_finance'
  | 'rb_accounts'
  | 'rb_landlord_tahira'
  | 'rb_landlord_kashif'
  | 'rb_tenant_adeel'
  // Gate E.0 + Wave 1 integration: the one developer-ERP roster (packages/fixtures/src/role-templates.ts LARKSPUR_ERP_ROLES).
  | 'lsp_sales_manager'
  | 'lsp_project_manager'
  | 'lsp_accounts'
  | 'lsp_finance_controller'
  | 'lsp_ledger_clerk'
  | 'lsp_records_clerk'
  // Gate E.8 (integration candidate; owner decision E-06, provisional): the Larkspur Heights budget holder.
  | 'lsp_budget_holder'
  // ---- Gate E.9 (candidate; owner decision E-06, provisional): procurement's four fictional people ----
  | 'lsp_procurement_officer'
  | 'lsp_procurement_approver'
  | 'lsp_storekeeper'
  | 'lsp_invoice_matcher'
  // ---- end Gate E.9 ----
  // Gate E.10 (candidate; owner decision E-06, provisional): the construction maker (Heights only) and its two checkers.
  | 'lsp_site_engineer'
  | 'lsp_certifying_engineer'
  | 'lsp_comms_reviewer'
  // Gate E.4 (candidate; owner decision E-06, provisional): the reservation maker and the hold-override supervisor.
  | 'lsp_sales_executive'
  | 'lsp_sales_supervisor'
  | 'supreme_admin'
  | 'commercial_approver'
  | 'platform_support';
export type Locale = 'en-PK' | 'ur-PK';

export interface SeedOptions {
  persona?: PersonaId | null;
  locale?: Locale;
  /** 'fresh' = first login (welcome pending); 'done' = answered, no automatic offers; 'offers' = answered, module offers on. */
  onboarding?: 'fresh' | 'done' | 'offers';
  mock?: 'fast' | 'normal' | 'slow' | 'error' | 'offline';
  app?: 'backoffice' | 'customer' | 'platform';
  a11y?: Record<string, unknown>;
  /**
   * Customer app: the person's saved text size (1 = 100 %). Default 1, so ordinary tests start on
   * the home page; 'first-run' leaves it unset, so the first-run text-size step is shown.
   */
  textScale?: number | 'first-run';
}

const TENANT = 'tnt_larkspur';
/** Identities outside Larkspur: the maintenance-only client, the two-site developer and the suspended co-operative. */
const TENANT_OF: Record<string, string> = {
  facility_manager: 'tnt_shalimar',
  society_admin: 'tnt_shalimar',
  cb_manager: 'tnt_crescent',
  cedar_treasurer: 'tnt_cedar',
  alnoor_manager: 'tnt_alnoor',
  alnoor_treasurer: 'tnt_alnoor',
  alnoor_guard: 'tnt_alnoor',
  alnoor_accounts: 'tnt_alnoor',
  alnoor_admin: 'tnt_alnoor',
  alnoor_maintenance: 'tnt_alnoor',
  alnoor_technician: 'tnt_alnoor',
  alnoor_resident_a101: 'tnt_alnoor',
  alnoor_tenant_a102: 'tnt_alnoor',
  alnoor_owner_a201: 'tnt_alnoor',
  alnoor_tenant_a202: 'tnt_alnoor',
  rb_director: 'tnt_riverbend',
  rb_manager: 'tnt_riverbend',
  rb_finance: 'tnt_riverbend',
  rb_accounts: 'tnt_riverbend',
  rb_landlord_tahira: 'tnt_riverbend',
  rb_landlord_kashif: 'tnt_riverbend',
  rb_tenant_adeel: 'tnt_riverbend',
};

/** Customer-app identities' principal ids (display preferences are kept per person and organisation). */
export const PRINCIPAL_OF: Record<string, string> = {
  resident: 'usr_lsp_c0001',
  alnoor_resident_a101: 'usr_anr_r0001',
  alnoor_tenant_a102: 'usr_anr_r0002',
  alnoor_owner_a201: 'usr_anr_r0003',
  alnoor_tenant_a202: 'usr_anr_r0004',
  rb_landlord_tahira: 'usr_rb_c0001',
  rb_landlord_kashif: 'usr_rb_c0002',
  rb_tenant_adeel: 'usr_rb_c0003',
};

export const displayKey = (persona: string) => `pref:display:v1:customer:${TENANT_OF[persona] ?? TENANT}:${PRINCIPAL_OF[persona]}`;

/**
 * Seeds demo state once per browser context (later reloads keep whatever the test changed,
 * so persistence can be verified). Only preferences and demo-session keys are written.
 */
export async function seed(page: Page, options: SeedOptions = {}) {
  const { persona = 'manager', locale = 'en-PK', onboarding = 'done', mock = 'fast', app = 'backoffice', a11y, textScale = 1 } = options;
  const display = app === 'customer' && persona && PRINCIPAL_OF[persona] && textScale !== 'first-run' ? { key: displayKey(persona), value: JSON.stringify({ version: 1, textScale, chosenAt: '2026-10-26T00:00:00Z' }) } : null;
  await page.addInitScript(
    ({ persona, locale, onboarding, mock, app, tenant, a11y, display }) => {
      if (localStorage.getItem('e2e:seeded')) return;
      localStorage.setItem('e2e:seeded', '1');
      localStorage.setItem(`demo:session:${app}`, JSON.stringify({ personaId: persona, projectId: 'all' }));
      localStorage.setItem('pref:locale', locale);
      localStorage.setItem('demo:mock', JSON.stringify({ mode: mock }));
      if (a11y) localStorage.setItem('pref:a11y', JSON.stringify(a11y));
      if (display) localStorage.setItem(display.key, display.value);
      if (persona && onboarding !== 'fresh') {
        const offers = onboarding === 'offers';
        localStorage.setItem(
          `onboarding:v1:${tenant}:${persona}:${app}`,
          JSON.stringify({
            profile: { tenantId: tenant, personaId: persona, app, welcomeDecision: 'declined', autoOffer: offers, seenModules: offers ? [] : ['lab'], updatedAt: '2026-10-26T00:00:00Z' },
            progress: {},
          }),
        );
      }
    },
    { persona, locale, onboarding, mock, app, tenant: app === 'platform' ? 'platform' : (persona && TENANT_OF[persona]) || TENANT, a11y: a11y ?? null, display },
  );
}

/** Collects uncaught errors and console errors; tests assert the list stays empty. */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console: ${m.text()}`);
    });
    await use(errors);
  },
});

export { expect };

/** The tour progress record stored for a persona (doc 09 acceptance 7). */
export async function tourRecord(page: Page, persona: PersonaId, tourId: string, version = 1, app = 'backoffice') {
  return page.evaluate(
    ({ key, id }) => {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw).progress?.[id] ?? null) : null;
    },
    { key: `onboarding:v1:${TENANT}:${persona}:${app}`, id: `${tourId}@${version}` },
  );
}

export async function waitForApp(page: Page) {
  await page.locator('main h1').first().waitFor();
}
