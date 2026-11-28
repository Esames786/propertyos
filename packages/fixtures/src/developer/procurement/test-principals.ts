import type { Permission, Persona } from '@repo/contracts';

/**
 * Gate E.9 (candidate): **test-only** procurement principals, on E.3's pattern (`pricing/test-principals.ts`).
 *
 * No demo role or persona holds both `expense.view` and `procurement.view` (E.8's `expense.view` stays with E.8's
 * holders, and E-06 keeps procurement's people apart), so "Committed — not an expense" in budget vs actual can be
 * seen in the browser only by a test principal; likewise a person holding both sides of the order pair (the server
 * still refuses their own order). They are deliberately:
 * - **not** in `PERSONAS` / `ALL_PERSONAS` and not exported from `@repo/fixtures`;
 * - **unlisted** (the demo sign-in never offers them), holders of **no role**;
 * - compiled **only** into Playwright's build (`PROPERTYOS_E2E_PRINCIPALS=1`, `build-personas.e2e.ts`); a normal
 *   build's files and sourcemaps never name them (`scripts/check-test-principals.mjs`).
 */
const principal = (id: `res_e9qa_${string}`, principalId: string, displayName: string, permissions: readonly Permission[], roleKey: string): Persona => ({
  id,
  tenantId: 'tnt_larkspur',
  app: 'backoffice',
  principalId,
  displayName,
  roleKey,
  email: `${principalId}@example.test`,
  permissions,
  projectScope: 'all',
  unlisted: true,
});

/** Reads budgets and purchase orders: budget vs actual with commitments. */
export const E9QA_BUDGET_CONTROLLER = /* @__PURE__ */ principal('res_e9qa_budget_controller', 'usr_e9qa_budget_controller', 'E9 QA Budget Controller (test only)', ['project.context.use', 'expense.view', 'procurement.view', 'supplier.view'], 'common:roles.finance_controller');
/** Holds both sides of the request and order pairs: the screens say they may not decide their own. */
export const E9QA_BOTH_HATS = /* @__PURE__ */ principal('res_e9qa_both_hats', 'usr_e9qa_both_hats', 'E9 QA Both Hats (test only)', ['project.context.use', 'procurement.view', 'procurement.manage', 'purchase_request.approve', 'purchase_order.approve', 'supplier.view'], 'common:roles.procurement_officer');

export const E9QA_TEST_PRINCIPALS: readonly Persona[] = [E9QA_BUDGET_CONTROLLER, E9QA_BOTH_HATS];
