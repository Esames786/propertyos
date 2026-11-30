# GPT's E.4 quotations and the Wave 3 integration: compatibility (read-only)

Issue #35 §9. **Nothing of GPT's quotation work is merged, cherry-picked, checked out, edited or pushed** on
`integration/e-wave3`, and none of it is treated as tested. This file compares GPT's source with the integrated code
and with E.4's proposed interface (`docs/status/gate-e4-holds/QUOTATION_INTERFACE.md`, on this branch from `61aded5`).

How it was read (objects only, no checkout, no ref written):
`git show 04bd8bd:<path>`, `git diff b9fdffa...04bd8bd --stat`, `git diff 65b8bd4 04bd8bd -- <shared files>`, and
`git merge-tree --write-tree --name-only <integration head> 04bd8bd` (a dry merge; it writes objects only).

## 1. The two GPT branches

| Branch | Head | Base | State (GPT's own words) |
|---|---|---|---|
| `feature/gate-e4-quotations-wave2-gpt` | `04bd8bd` | `integration/e-wave2@65b8bd4` (this branch's base) | "SOURCE CHECKPOINT, not a tested/accepted gate"; "TESTS WRITTEN, NOT RUN" (`docs/status/gate-e4-quotation-gpt/WAVE2_REPORT.md`) |
| `feature/gate-e4-quotation-gpt` | `7764f95` | E.3 `c4a6f3a` (not on this line) | the earlier pure preview checkpoint; not compared further (its base predates Wave 2) |

`04bd8bd` adds 14 commits on `65b8bd4`. Its code (docs and Wave 2 PNGs aside, which it shares with this base):

| File | What |
|---|---|
| `packages/contracts/src/quotation-draft.ts` (new) | `QuotationWorksheet` (`status: 'illustrative_draft'`, `canSend/canAccept/canReserve: false`, `postingAllowed: false`, `previewOnly: true`, approved price and plan versions `null`), `QuotationWorksheetInput` |
| `packages/contracts/src/index.ts` | `export * from './quotation-draft';` appended after E.8's block, outside any gate block |
| `packages/fixtures/src/developer/quotations/{handlers,snapshot}.ts` (new) | `QUOTATION_HANDLERS`: one endpoint, `POST /quotations/preview` (`crm`, `lead.view`, operational); E.1's `crmScopeOf(ctx).leadOpen`, E.2's `inventoryVisible`, same-project unit; E.3's paisa allocation; writes nothing |
| `packages/fixtures/src/developer/quotations/snapshot.api.test.ts` (new) | pure vectors and API cases; **not run** by GPT |
| `packages/fixtures/src/developer/handlers.ts` | `QUOTATION_HANDLERS` inserted **first** in `DEVELOPER_AREA_HANDLERS` (before E.1's CRM handlers) |
| `packages/fixtures/src/developer/registry.integration.test.ts` | the pin lists `QUOTATION_HANDLERS` **last** (after E.8's) |
| `apps/backoffice/src/pages/developer/crm/QuotationBuilderPage.tsx` (new) | CRM-013 worksheet: opportunity and unit pickers, percentages, preview; no save, send, accept, hold, reserve, book, pay or post |
| `apps/backoffice/src/pages/developer/crm/routes.tsx` | `devRoute('crm/quotation-builder', …)` added to **E.1's CRM route list** (area `crm`) |
| `packages/i18n/locales/{en,ur}-PK/sales.json` | a `quotationPreview` block in E.1's existing `sales` namespace |

## 2. Overlaps with the integrated code

**Dry merge onto the integration head:** 2 textual conflicts, both the shared registries:
- `packages/contracts/src/index.ts`: GPT's line after E.8's block meets the E.9, E.10 and E.4 blocks.
- `packages/fixtures/src/developer/registry.integration.test.ts`: GPT's pin entry after E.8's meets E.9, E.10, E.4's.

`handlers.ts`, `crm/routes.tsx` and `sales.json` merge without conflict (no Wave 3 gate touches the last two).

| Concern | GPT `04bd8bd` | Integrated (E.9 + E.10 + E.4 holds) | Overlap? |
|---|---|---|---|
| Area | CRM-013 joins E.1's `crm` area route list | E.4 holds register a separate `selling` area (`holdReservationRoutes`, CRM-015…018); `DEVELOPER_AREAS` = …, payables, procurement, construction, selling | No duplicate path. **Different area choice**: E.4's interface (§5) proposes one `selling` entry `[...holdReservationRoutes, ...quotationRoutes]`; GPT put CRM-013 under `crm`. Either is valid once; not both |
| Screen routes | `crm/quotation-builder` (CRM-013) | CRM-012…014 are served by no Claude route (route audit: "planned page"); CRM-015…018 by `selling` only | None |
| API paths | `POST /quotations/preview` | E.4: `/holds…`, `/reservations…`; E.9 supplier quotes: `/rfqs/:id/quotes`; no handler pattern contains "quotation" (seam test) | None; nothing shadows a CRM route. Registry test "no two endpoints share a method and pattern" would hold |
| Handler registration order | first in `DEVELOPER_AREA_HANDLERS` | E.1 first; then E.2, E.7, E.13, E.3, E.8, E.9, E.10, E.4 | **GPT's own pin disagrees with its own order** (pin: last; code: first). Read from the source (not run): on `04bd8bd` itself the `toEqual` pin of `registry.integration.test.ts` does not match the array. GPT did not run its tests |
| Namespaces | uses existing `sales` (key `quotationPreview`) | `procurement`, `construction`, `reservations` added; `quotations` reserved for GPT and unused (seam test) | None |
| Permissions | `lead.view` only (no new permission) | E.4: `unit.hold.override`, `reservation.manage` (sales); E.9/E.10 their own | None |
| Personas | none | `usr_lsp_0030–32`, `0040–43`, `0050–51` | None (E.4's interface asks GPT to stay outside `0050–0059`) |
| Record prefixes / E.13 kinds | none (a preview creates no record; `qtn_`/`quo_` unused) | `prq_ rfq_ pco_ grn_ mte_` (E.9; `sqt_` not a record), `cms_ cmc_ cup_` (E.10; `cmd_` none), `rsv_` (E.4; `tkp_`, `hld_` none) | None. The seam test pins `qtn_`/`quo_` as owned by no provider |
| Contract names | `QuotationWorksheet*` | E.9: `SupplierQuote*`; E.4: `Hold*`, `Reservation*`, `TokenProof*`; no `Quotation*` (E.9's integration test) | None |
| Register | `screen-register.csv` unchanged; CRM-013 stays PLANNED | 139 / 118 / 105 | **Conflict in behaviour**: `tests/e2e/register.spec.ts` requires every PLANNED row to render the planned-screen page. Mounting CRM-013 while its row stays PLANNED would fail that test |
| Hold store / reservations | `canReserve: false`; no hold or reservation write | one hold store (`crm-holds.ts`, `DemoOverlay['holds']`); reservation `quotationId: null` always | Compatible: the quote never touches holds; the reservation's `quotationId` stays null |

## 3. Anything that would duplicate or shadow a CRM route

Nothing in `04bd8bd` duplicates or shadows a route or handler of the integrated code: one new screen path
(`crm/quotation-builder`, served by nobody today) and one new API path (`/quotations/preview`, matched by nobody
today). The risk is in a later combination: if E.4's interface were followed literally and GPT's
`quotationRoutes` were **also** added to the `selling` entry while CRM-013 stays in E.1's `crm` list, the path would be
served twice. The route audit (`test-results-ew3/scratch/route-audit-w3.cjs`) and the registry test would catch it.

## 4. What a later, separately reviewed transplant would need

1. **Independent local QA first** (GPT's own list): typecheck, lint and parity, the focused `snapshot.api.test.ts` and
   the whole Vitest suite, a production build and the principal scan, Chromium e2e in EN/UR at 320 px / 200 %,
   axe, keyboard, and a quotation spec under the shared lock. None of this has run.
2. **One registration order** for `QUOTATION_HANDLERS`, the same in `handlers.ts` and in the pin. If it follows the
   gate-block convention it goes in its own `// ---- Gate E.4 quotations (…) ----` block after E.4 holds' block, in
   `handlers.ts`, `index.ts` and the pin, rather than first in the list.
3. **One home for CRM-012…014**: either E.1's `crm` list (as GPT did) or the `selling` entry
   (`[...holdReservationRoutes, ...quotationRoutes]`, as E.4 proposed), never both. The selling navigation
   (`SellingNav`) has room for a third pill if `selling` is chosen.
4. **Register adoption**: CRM-013 PLANNED → PARTIAL with `npm run register:sync` (the union would then read
   139 / 119 / 104), or `register.spec.ts` fails; CRM-012 and CRM-014 stay PLANNED until built.
5. **The Wave 3 seam guards are deliberate**: `wave3-seams.test.ts` asserts that no handler pattern contains
   "quotation" and that `quotations` is not a namespace. A reviewed transplant changes those two assertions on
   purpose, in the same commit, and says so.
6. **The quote → hold → reserve link** stays as E.4's interface §3–§4 describes and is not built: same visible lead
   (`leadOpenTo`/`crmScopeOf`), same project and unit (`inventoryVisible`), one active hold per unit through E.2's
   endpoint, conversion only through `POST /holds/units/:unitId/reserve`, no extension by quotation (E-11), never paid
   or confirmed (E-12), no oracle, holder names only where `holdViewFor` gives them (D-INT-05). `ReserveInput` would
   gain an optional `quotationId` only then.
7. **Owner decisions** stay open: E-07 (names and permissions), E-11 (holds), E-12 (confirmation), E-30
   (pricing-policy / commercial maker-checker). GPT owns any missing CRM-012/014 work (Issue #35 §9).

No code was changed for quotations on this branch.
