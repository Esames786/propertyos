# PropertyOS Gate E.4 — CRM-013 quotation worksheet (GPT Wave 2 development)

**Status:** isolated source pushed. TESTS WRITTEN, NOT RUN. CRM-013 remains an unaccepted screen; no BUILT promotion.
**Base:** `integration/e-wave2@65b8bd4366ef8985ce41eb8df3018bed7d3c0c52`. Work branch `feature/gate-e4-quotations-wave2-gpt`. The original `feature/gate-e4-quotation-gpt` remains unchanged; E.10, E.9 and E.4 holds/reservations Claude branches are untouched.

## Implemented
- `packages/contracts/src/quotation-draft.ts`: typed non-effective `QuotationWorksheet` with links to permitted lead/opportunity, unit, complete fictional listed price, precise allocation rows and fixed `canSend:false`, `canAccept:false`, `canReserve:false`, `postingAllowed:false`, `previewOnly:true`. Exported in contracts index.
- `packages/fixtures/src/developer/quotations/snapshot.ts`: pure `quotationWorksheet`, reuses accepted E.3 BigInt-paisa `allocationsOf` and `calculatePlanPreview` with no float money math, never writes a quotation, hold, reservation or invoice.
- `packages/fixtures/src/developer/quotations/handlers.ts`: `POST /quotations/preview` requires live CRM `lead.view`, verifies opportunity-to-lead relationship and E.1's canonical `crmScopeOf(ctx).leadOpen(lead)` (reassignment/project scope), verifies named unit is in the same project and passes E.2 `inventoryVisible` (site inventory licence and unit permission). Unknown/hidden opportunities and units refuse uniformly with not_found. Direct preview works without opening the Opportunity List first (uses canonical `pipelineState` seeded E.1 view); any initialization is ordinary E.1 demo seed, not a quotation mutation.
- E.0 canonical developer area handler registry updated; `registry.integration.test.ts` pins unique registration and no duplicate endpoints.
- `apps/backoffice/src/pages/developer/crm/QuotationBuilderPage.tsx`: read-only quotation worksheet with scoped opportunity + unit dropdowns, validated down payment and instalment share (100% total), count 1–36, inline calculations, loading/error/empty and non-approved warning. No Save, Send, Accept, Hold, Reserve, Booking, Paid or Post actions. Direct link back to opportunities; routed through existing CRM DevScreen guard at `/backoffice/crm/quotation-builder`.
- Added English and Urdu quotation labels in `sales.json` while preserving existing keys.
- `packages/fixtures/src/developer/quotations/snapshot.api.test.ts`: pure arithmetic/no-mutation/zero-row/invalid-input vectors and API positive/direct-first-request/cross-project/hidden-or-unknown/role-denied tests. **Not executed.**

## Security and policy holds
- Read-only user-visible quote *illustration*, not a real Quotation record. Price source is fictional seed, approved price and plan versions null; E-07, E-11 and E-30 commercial decisions are unresolved. No quotation creation/approval or communication endpoint exists in this GPT branch.
- This branch is meant to transplant onto final accepted Wave 2, then merge carefully with Claude's independent E.4 holds/reservation candidate. Do **not** merge competing CRM route and handler registrations without reconciliation. Preserve Wave 2's E.0/E.1/E.2/E.3/E.8 scoped permissions and single hold store.
- The `screen-register.csv` is unchanged; CRM-013 remains not BUILT. Nothing merged to `main`, production, VPS, bank, Bingoo or Laravel.

## Mandatory local QA
Run TypeScript/lint/EN+UR parity, Vitest focused + whole, production build, end-to-end English/Urdu RTL, 320px/200%, keyboard/axe, direct URI and first-request preview, same-project vs other-project unit, user reassignment and role/project/site licence revocation. Verify quote preview and source unit price do not persist any draft/financial action, and no hidden lead/party identifier leaks via refusals. Run all final-head tests under shared browser lock after Claude agents finish, then push evidence for GPT review.

This GitHub-only implementation is a SOURCE CHECKPOINT, not a tested/accepted gate.
