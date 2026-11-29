# Gate E.4 holds and reservations (CRM-015…018): report

Agent 3, Wave 3. Worktree `D:\laragon2\www\propertyos-e4h`, branch `feature/gate-e4-holds-reservations-claude`, from
`b9fdffa` (the tested code head of `integration/e-wave2`). Quotations (CRM-012…014) are GPT's and are not built
here; the proposed interface is [QUOTATION_INTERFACE.md](QUOTATION_INTERFACE.md).

- Test outcomes: [test-results.md](test-results.md). Security: [SECURITY_FINDINGS.md](SECURITY_FINDINGS.md).
- Who may do what: [FUNCTION_MATRIX.md](FUNCTION_MATRIX.md). Manual checklist: [MANUAL_VERIFICATION.md](MANUAL_VERIFICATION.md).
- Screenshots: [screenshots/](screenshots/). Resume notes: [CHECKPOINT.md](CHECKPOINT.md).

## 1. What was built

| Screen | Route | Status | What works |
|---|---|---|---|
| CRM-015 Hold list | `/backoffice/crm/hold-list` | PLANNED → **PARTIAL** | Every hold the reader may see from the one hold store (in force with a live countdown, converted, expired, released, cancelled, seed-held units); state pills with counts, project, "My holds", search; five KPI tiles that open exactly what they count; `?record=` (unit or hold id) opens the unit's drawer (the dashboard and Action Centre links land there); the replayable tour HOLDS-TOUR-001 |
| CRM-016 Hold unit drawer | `/backoffice/crm/hold-unit-drawer` | PARTIAL (notes updated) | A dedicated drawer over the canonical endpoints: searchable unit picker (only units the reader may hold), E.2's searchable lead picker (own open leads), hold 48 h (E.2's endpoint, bound key), release own hold, override release with a reason, make a reservation, extension shown disabled ("Not enabled — owner decision E-11 pending"); history projected per reader; links to INV-002, Lead 360 and the reservation |
| CRM-017 Reservation list | `/backoffice/crm/reservation-list` | PLANNED → **PARTIAL** | Reservations of leads the reader may see; state pills, project, "made by me", search; five KPI tiles; deadline countdown; the E-12 boundary in words |
| CRM-018 Reservation workspace | `/backoffice/crm/reservation-workspace?record=rsv_…` | PLANNED → **PARTIAL** | "Reserved — token not verified"; token proof (amount, date, bank reference, demo file kept as an E.13 document) → "Proof received — awaiting bank evidence"; cancellation with a reason (nothing forfeited, the unit is free again); confirm and booking shown disabled with their reasons; evidence steps; unit, lead, hold links; history; E.13 related records and favourite |

Register: `npm run register:sync` → **449 rows, 362 screens: 139 BUILT / 103 PARTIAL / 120 PLANNED**. Nothing BUILT.
Every screen stays PARTIAL: owner decisions E-11, E-12, E-06/E-07 and D-INT-05 are open, E.6 (evidence
verification) and E.5 (bookings) do not exist, and GPT/owner review is outstanding.

## 2. Design

- **One hold store** (`DemoOverlay['holds']`, `crm-holds.ts`), extended in labelled blocks:
  - the history of ended holds (`holdHistory`): `release()` and `hold()` keep the record instead of deleting or
    overwriting it (released / cancelled by override / expired-and-replaced / ended with its reservation);
  - hold ids are **derived** (`hld_<unit>_<n>`), never stored on the hold in force (E.0's strict test pins the
    stored record);
  - `convertedTo` marks a hold made into a reservation: it **keeps the unit** (so E.0's and E.2's hold endpoints
    refuse a second hold, unchanged) and `releasableBy` refuses it (one line: the reservation is cancelled instead);
  - `holdViewFor` is **unchanged** (D-INT-05).
- **Reservations** are their own section (`developer.selling`, `rsv_`, reference `LSP-RSV-2026-0001` from E.0's
  numbering), made atomically from the caller's own active hold, keeping the hold's deadline (no extension by
  conversion; no reservation period invented: E-11, E-12). `quotationId` is always `null`.
- **Token proof**: an E.13 document linked to the reservation. E.13's `resolveCore` also resolves `rsv_` (one line,
  labelled), so DOC-002 previews it under the reservation's own rule; `DOCUMENT_LINK_TYPES` is unchanged, so DOC-003's
  generic upload still refuses that kind. **No E.0 adapter onto C.2's submission path exists** (E-03 deferred): the
  proof stops at "awaiting bank evidence"; E.6 builds staff verification.
- **Privacy**: leads only through `leadOpenTo`; units through E.2's `inventoryVisible` and the CRM project; staff
  names only where `holdViewFor` names the holder of the unit's hold in force (else "a colleague"/"you"); "My holds" is
  the only person filter.
- **E.13**: reservations are a record kind (search, related records, favourites, recents, projected activity); a new
  task kind `token_proof` (the hold-expiry task is not duplicated).

## 3. Permissions and people (owner decisions E-06, E-07; provisional)

| New | Module | Held by | Pair (nobody holds both) |
|---|---|---|---|
| `unit.hold.override` | sales | Danish Malik (`lsp_sales_supervisor`, `usr_lsp_0051`) | `unit.hold` |
| `reservation.manage` | sales | Areeba Shaikh (`lsp_sales_executive`, `usr_lsp_0050`) | `finance.evidence.review` (E.6's checker side) |

No starter set, existing role or existing person gains anything (foundation test). EN/UR labels in `workspace.json`.

## 4. Shared-file hunks (all in delimited "Gate E.4 (candidate)" blocks unless noted)

| File | Change |
|---|---|
| `packages/contracts/src/index.ts` | `export * from './reservations'` |
| `packages/contracts/src/permissions.ts` | `unit.hold.override`, `reservation.manage` |
| `packages/contracts/src/access.ts` | both → `sales` |
| `packages/contracts/src/persona.ts` | `lsp_sales_executive`, `lsp_sales_supervisor` |
| `packages/contracts/src/productivity.ts` | record type `reservation`; task kind `token_proof` (appended to the one-line list); activity group `reservations` (appended) |
| `packages/fixtures/src/demo-store.ts` | `holds` type gains `convertedTo?` (one line rewritten); `holdHistory`, `EndedHold`, `HoldEnd`, `holdIdFor`; `hold()`/`release()` archive; `holdHistory()`, `convertHold()` |
| `packages/fixtures/src/crm-holds.ts` | `releasableBy` refuses a converted hold (+1 line); helpers `currentHoldId`, `holdPlacedAt`, `holdStateAt`, `holdOpen` (appended block) |
| `packages/fixtures/src/developer/handlers.ts` | `SELLING_HANDLERS` |
| `packages/fixtures/src/developer/workspace/registry.ts` | `SELLING_RECORD_PROVIDERS` in PROVIDERS (line rewritten, as E.8 did); `reservation` in TYPE_ORDER (line rewritten) |
| `packages/fixtures/src/developer/workspace/records.ts` | `resolveCore` also resolves `SELLING_LINKED_PROVIDERS` (line replaced inside the block) |
| `packages/fixtures/src/developer/workspace/tasks.ts`, `activity.ts` | `sellingTaskProviders`, `SELLING_ACTIVITY_SOURCE` |
| `packages/fixtures/src/developer/documents/handlers.ts` | exports `checkDocumentFile`, `checkDocumentBudget` (appended) |
| `packages/fixtures/src/people.ts`, `role-templates.ts` | the two people and their roles |
| `packages/fixtures/src/role-templates.test.ts` | roster pin extended |
| `packages/fixtures/src/developer/foundation.test.ts` | new people; E4 pairs; "only the two new people hold the new permissions" |
| `packages/fixtures/src/developer/registry.integration.test.ts` | handler pin extended |
| `packages/fixtures/src/developer/crm/crm-pipeline.api.test.ts` | E.1's assignee pin extended with Areeba (she may work leads) |
| `packages/fixtures/src/developer/workspace/workspace.api.test.ts` | Bilal's activity groups pin extended with `reservations` (empty) |
| `packages/fixtures/src/developer/wave2-seams.test.ts` | DEVELOPER_AREAS pin extended with `selling`; the one-owner samples gain `rsv_` |
| `packages/i18n/src/resources.ts` | `reservations` namespace |
| `packages/i18n/locales/{en,ur}-PK/common.json` | persona and role labels; four lead-activity messages |
| `packages/i18n/locales/{en,ur}-PK/workspace.json` | permission labels, record type, task kind, activity group, two relation labels, "a colleague" |
| `apps/backoffice/src/prototype/routes.developer.tsx` | `{ area: 'selling', routes: holdReservationRoutes }` |
| `apps/backoffice/src/prototype/RootLayout.tsx` | `HOLDS_TOUR` (TOURS line rewritten) |
| `apps/backoffice/src/pages/developer/workspace/wkit.tsx` | `reservation` icon |
| `apps/backoffice/src/pages/developer/workspace/RecentActivityPage.tsx` | "A colleague" for a withheld name |
| `apps/backoffice/src/pages/crm/UnitQuickView.tsx` | a "Hold details" link to the unit's drawer |
| `tests/support/fixtures.ts` | PersonaId |
| `docs/ui/screen-register.csv`, `register.generated.ts` | the four rows; sync |

No E.1 or E.2 source file is changed (E.2's endpoints are reused as they are). `holdViewFor` and E.2's surfaces are
unchanged.

## 5. Tests

See [test-results.md](test-results.md) for the numbers, power and lock records. Final code head **`e71389e`**.

| Check | Result |
|---|---|
| Typecheck, lint (i18n parity 2 × 34 namespaces), register | exit 0; exit 0; 139 / 103 / 120 |
| Normal build, test-only principals | 0 hits (the test build holds them, backoffice only) |
| Vitest, E.4 suites | 41 / 41 (`holds.vectors.test.ts` 20, `selling.api.test.ts` 21) |
| Vitest, full, quiet machine (`--maxWorkers=4`) | **2,213 / 2,213**; under other agents' load, four runs each lost one known load-sensitive test to the 5 s timeout (finance.api, community, rentals; each passes alone) |
| Mutations | Vitest **34 / 35** (I01 equivalent: authority is checked before the replay); browser **3 / 3** |
| Run 2 (counted, on AC, no standby in any step) | Chromium **902 / 902**; axe **2,049 scans, 0 violations**; C.2 videos 2 / 2; Firefox + WebKit smoke **110 / 110**; `identity:327` ×10 10 / 10; WebKit `s2a:52` ×20 17 / 20 (the known listbox intermittent, not E.4 code) |
| Run 1 (35caba9) | Chromium 900 / 900; axe 2,029 / 0; smoke 110 / 110; intermittents 10 / 10 and 20 / 20 |
| Screenshots | 39 PNGs, 0 width mismatches |

## 6. Open owner decisions (fail-closed, not activated)

E-11, E-12, E-06, E-07, D-INT-05, E-05/D-INT-03, E-03, E-27 (no approval subject is used: extension is refused rather
than approved). Details in [SECURITY_FINDINGS.md](SECURITY_FINDINGS.md) §3.
