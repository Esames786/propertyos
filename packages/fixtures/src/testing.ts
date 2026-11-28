/**
 * `@repo/fixtures/testing`: identities that exist only for automated tests (never part of the demo).
 * Only Playwright's backoffice build imports this (apps/backoffice/vite.config.ts swaps the empty
 * `prototype/build-personas` for `build-personas.e2e.ts`); no other build does. Not re-exported from `@repo/fixtures`.
 */
export { E3QA_TEST_PRINCIPALS, E3QA_PRICING, E3QA_PRICING_PEER, E3QA_PRICING_HEIGHTS, E3QA_PRICING_REVOKED, E3QA_PRICING_CRESCENT } from './developer/pricing/test-principals';
// ---- Gate E.9 (candidate): the test-only procurement principals ----
export { E9QA_TEST_PRINCIPALS, E9QA_BUDGET_CONTROLLER, E9QA_BOTH_HATS } from './developer/procurement/test-principals';
// ---- end Gate E.9 ----
