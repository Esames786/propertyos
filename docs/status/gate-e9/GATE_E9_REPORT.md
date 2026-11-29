# Gate E.9 Procurement — report

**Status:** the eight procurement screens (PROC-001…008) are built against the mock API and connected to E.8 and
E.13. All eight remain **PARTIAL** (register 139 BUILT / 108 PARTIAL / 115 PLANNED). The final complete run is green
(Chromium 908/908, Firefox + WebKit smoke 114/114). Pushed without force and
**STOPPED for GPT/owner review**. Wave 3, Agent 2, owner directive of 19 Nov 2026.

## 1. Assignment

Build Gate E.9 Procurement (PROC-001…008) on `b9fdffa`, frontend and mock API only, DEV edition only:
purchase requests, RFQs, supplier quotes and their comparison, purchase orders and amendments, goods receipts and the
three-way match with E.8's supplier bills. Connect to E.8 (supplier picker, Supplier 360, bill workspace, budget vs
actual) additively, and to E.13 (search, related records, favourites, recents, tasks, activity).

- Worktree `D:\laragon2\www\propertyos-e9`, branch `feature/gate-e9-procurement-claude`, ports 8973–8975
  (`E2E_PORT_OFFSET=3800`), test output in `test-results-e9/` (git-ignored).
- Reserved names only: area and namespace `procurement`; `packages/fixtures/src/developer/procurement/`;
  `packages/contracts/src/procurement.ts`; persons `usr_lsp_0040`–`0043` (of `0040`–`0049`); prefixes `prq_`, `rfq_`,
  `sqt_`, `pco_`, `grn_`, `mte_`. No `Quotation*` names (GPT's E.4): supplier quotes are `SupplierQuote*` at
  `/rfqs/:id/quotes`.
- Only E.0's canonical helpers (`developer/scope.ts`, `idempotency.ts`, `projection.ts`, `projection.testkit.ts`,
  `developer/state.ts`, `DevScreen`/`devRoute`, `DEVELOPER_AREAS`, `DEVELOPER_AREA_HANDLERS`, `useKeyedCreate`); no
  local copies.

## 2. Branch and commits

Branch `feature/gate-e9-procurement-claude` from `b9fdffa`, pushed without force.

| Commit | Content |
|---|---|
| `4a779bf` | Milestone 1: contracts, permissions, roles and personas, mock API (43 endpoints), seed, golden vectors, API tests, E.13 registry, E.8 server connections |
| `c1da612` | Milestone 2: the eight screens, E.8 UI connections, i18n, register PARTIAL, e2e/smoke/evidence specs |
| `3fce25b` | Test-only principals behind E.3's build swap; principal scan skips sourcemap `mappings`; seam test |
| `cef045b` | Defects found by the targeted e2e fixed (E9-D1…D6); doc drafts |
| `7e4f3d0` | Tests for two mutation survivors (M16, M32); evidence scrolls to the comparison table and match lines |
| `23e6e0f` | Browser mutants recorded; doc drafts (docs only) |
| `4944bde` | E9-D7: E.3's swap line kept verbatim; `BUILD_PERSONAS_E9` beside it |
| `2137ab8` | E9-D8: no scan needle in the shipped `build-personas.ts`; seam test checks every needle |
| `b973aa6` | Pre-final checks recorded (docs only) |
| final commit | Final evidence PNGs, test results, report, checkpoint (docs only) |

The complete browser run was made on the test build of `2137ab8` (HEAD `b973aa6`, docs only since).

## 3. Changed files

**Gate E.9's own files**
- `packages/contracts/src/procurement.ts`
- `packages/fixtures/src/developer/procurement/`: `rules.ts`, `state.ts`, `views.ts`, `validate.ts`, `handlers.ts`,
  `bridge.ts`, `records.ts`, `test-principals.ts`, `proc-test-kit.ts`, `procurement.vectors.json`,
  `procurement.test.ts`, `procurement.api.test.ts`, `integration.test.ts`
- `apps/backoffice/src/pages/developer/procurement/`: `pkit.tsx`, `routes.tsx`, `OverviewPage.tsx`,
  `RequestPages.tsx`, `RfqPages.tsx`, `OrderPages.tsx`, `ReceiptPage.tsx`, `connect.tsx`, `tour.ts`
- `packages/i18n/locales/{en-PK,ur-PK}/procurement.json`
- `tests/e2e/e9-procurement.spec.ts`, `tests/smoke/e9.smoke.spec.ts`, `tests/evidence/gatee9.evidence.spec.ts`
- `docs/status/gate-e9/`: `CHECKPOINT.md`, `FUNCTION_MATRIX.md`, `SECURITY_FINDINGS.md`, `MANUAL_VERIFICATION.md`,
  `test-results.md`, `GATE_E9_REPORT.md`, `screenshots/`

**Shared files.** Every hunk is additive and delimited "Gate E.9 (candidate)".

| File | Hunk |
|---|---|
| `contracts/src/index.ts` | `export * from './procurement'` |
| `contracts/src/permissions.ts` | One block of 6 permissions (section 13, E-07) |
| `contracts/src/access.ts` | All six map to `procurement` |
| `contracts/src/persona.ts`, `tests/support/fixtures.ts` | The 4 persona ids |
| `contracts/src/productivity.ts` | 5 workspace record types; 4 task kinds appended to `TASK_KINDS`; `procurement` appended to `ACTIVITY_GROUPS` |
| `fixtures/src/role-templates.ts` | 4 `larkspurRole` entries: `procurement_officer`, `procurement_approver`, `storekeeper`, `invoice_matcher` |
| `fixtures/src/people.ts` | 4 fictional people (section 13, E-06) |
| `fixtures/src/testing.ts` | Re-exports E.9's two test-only principals |
| `fixtures/src/developer/handlers.ts` | `PROCUREMENT_HANDLERS` in `DEVELOPER_AREA_HANDLERS` |
| `fixtures/src/developer/workspace/registry.ts` | `PROCUREMENT_RECORD_PROVIDERS` in `PROVIDERS`; 5 types in `TYPE_ORDER` |
| `fixtures/src/developer/workspace/tasks.ts` | `procurementTaskProviders` |
| `fixtures/src/developer/workspace/activity.ts` | `PROCUREMENT_ACTIVITY_SOURCE` |
| `apps/backoffice/.../workspace/wkit.tsx` | 5 record-type icons |
| `apps/backoffice/src/prototype/RootLayout.tsx` | `PROC_TOUR` in `TOURS` |
| `apps/backoffice/src/prototype/routes.developer.tsx` | The `procurement` area in `DEVELOPER_AREAS` |
| `apps/backoffice/src/prototype/build-personas.e2e.ts` | E.3's line unchanged; a second line `export { E9QA_TEST_PRINCIPALS as BUILD_PERSONAS_E9 } from '@repo/fixtures/testing';` (test build only) |
| `apps/backoffice/src/prototype/build-personas.ts` | `export const BUILD_PERSONAS_E9: readonly Persona[] = [];` (the shipped build adds none) |
| `apps/backoffice/src/main.tsx` | A second import of `BUILD_PERSONAS_E9`; the personas line adds it (`[...ALL_PERSONAS, ...BUILD_PERSONAS, ...BUILD_PERSONAS_E9]`) |
| `scripts/check-test-principals.mjs` | Also checks E.9's principals; skips only a sourcemap's VLQ `mappings` field |
| `i18n/src/resources.ts` | The `procurement` namespace |
| `workspace.json` (EN + UR) | Permission labels, record types, task kinds, activity group, related-record label |
| `common.json` (EN + UR) | 4 role names and 4 welcome lines |
| `docs/ui/screen-register.csv`, `register.generated.ts` | PROC-001…008 PLANNED → PARTIAL (139 / 108 / 115) |
| Tests extended, never loosened | `role-templates.test.ts` (pinned roster), `foundation.test.ts` (new personas, scopes, pairs), `registry.integration.test.ts` (`PROCUREMENT_HANDLERS` pinned), `wave2-seams.test.ts` (`procurement` area pin) |

**E.8 files changed** (each hunk delimited; every E.8 test kept green)

| File | Change |
|---|---|
| `contracts/src/payables.ts` | Optional `BillView.procurementHold`; `BvaRow.committed`; `BvaBudget.commitmentsIncluded` / `committedTotal`; `BudgetVsActual.commitments: 'planned' \| 'included'` (was `'planned'`); `entityCommitted` |
| `fixtures/.../payables/views.ts` | `held` = submitted and held by its match; the approve action gets `&& !held`; `procurementHold` set |
| `fixtures/.../payables/handlers.ts` | Bill approve refused 409 `match_exception_required` while held; budget vs actual wrapped in `withCommitments` |
| `pages/developer/payables/SupplierPages.tsx` | The "Purchase orders" tab renders `SupplierProcurementPanel`; the planned notice stays for contracts only |
| `pages/developer/payables/BillPages.tsx` | Hold notice (`pay-bill-procurement-hold`) and `BillMatchPanel` |
| `pages/developer/payables/BudgetPages.tsx` | `BvaCommitments` when `commitmentsIncluded` |
| `payables.json` (EN + UR) | 7 strings that said "arrives with E.9" now describe what E.9 does |

## 4. Screen status: 0 BUILT, 8 PARTIAL, 0 PLANNED

| ID | Status | Works | Missing (why) |
|---|---|---|---|
| PROC-001 Overview | PARTIAL | "Waiting for you" (the reader's approvals and receipts, never their own work); 12 pipeline figures, each opening exactly its records; committed total; recent activity; tour | — |
| PROC-002 Requests | PARTIAL | State filter (incl. "approved, to source"), project picker, search; new request drawer with 1–20 lines and a live total; the project said before sending | — |
| PROC-003 Request workspace | PARTIAL | Submit; approve or reject (reason) by someone else; cancel; raise an RFQ; the next step in words; related records; history | Approval thresholds (E-27: none activated) |
| PROC-004 RFQs | PARTIAL | Filters (incl. "quotes to compare"); new RFQ from an approved request with suppliers from E.8's scoped list and a response date | Invitations are recorded, not sent |
| PROC-005 Comparison | PARTIAL | Invited suppliers; record a quote (supplier's document required); comparison table (wide) and list (narrow); the lowest total marked, never chosen; selection radio list with no default and a written reason; withdraw; create the order; cancel | — |
| PROC-006 Orders | PARTIAL | Commitments by cost centre ("Committed — not an expense"), linked to budget vs actual for budget readers; filters (committed, to receive, amendment pending, match difference, exception pending, states) | — |
| PROC-007 Order workspace | PARTIAL | Edit (draft only); submit; approve or reject; issue (recorded); amend (re-approved); receive; match a bill; raise, approve or reject an exception; remove a match; close; cancel; tabs for lines, receipts, match, amendments, budget and history | Posting, payment and settlement (E-17, E-18) |
| PROC-008 Receipts | PARTIAL | Orders to receive; receipt form with per-line remaining; receipt record; delivery note required | Receipt reversal (not modelled) |

PARTIAL, not BUILT, because the backend (Laravel) does not exist yet and the screens hold provisional owner decisions
(section 13).

## 5. Features completed

- **Mock API:** 43 procurement endpoints (`PROCUREMENT_HANDLERS`), every changing handler in the order of plan §4.2,
  plus two read endpoints for E.8 (`/suppliers/:id/procurement`, `/supplier-bills/:id/procurement`).
- **Seed:** four purchase requests by Areeba (two awaiting approval, two drafts). Nothing is seeded as approved,
  ordered, received, matched or billed; every later step in the evidence is made during the session.
- **Exact numbers:** money in integer paisa (bigint), quantities in integer thousandths; a line value is rounded half
  up once per line and a document total is the sum of its rounded lines (golden vectors).
- **R3 chain in the browser:** Areeba raises a request → Danish approves → Areeba raises an RFQ to two suppliers of
  the same legal entity, records both quotes from the suppliers' documents and selects one with a reason (the lowest
  is only marked) → the draft order is submitted by Areeba, approved by Danish and issued by Areeba → Yasir receives
  part (one thousandth over what remains is refused at its line) → Faiza records the supplier's bill in E.8 with a
  higher price → Sobia matches it: a difference, so she raises an exception → Zubair cannot approve the bill (held,
  said in words) → Danish approves the exception → Zubair approves the bill (an obligation, nothing paid or posted) →
  the order's commitment falls by the approved bill.
- **E.8 connections:** RFQ supplier picker = E.8's scoped supplier list; Supplier 360 "Purchase orders" tab; the bill
  workspace's match panel and hold notice; "Committed — not an expense" under budget vs actual.
- **E.13:** five record types in search, related records, favourites and recents; four task kinds (approvals for the
  checker only; receipts due); projected activity (group `procurement`).
- **Tour:** PROC-TOUR-001, offered to procurement's four people only, replayable from the library.
- **UX:** searchable pickers, inline validation with all problems at once, loaders, success toasts only after the
  server accepts, blocked actions explained in words, English and Urdu (right to left), dark mode, 320 px at 200 %
  text, keyboard reach, and every overview figure opening its filtered records.

## 6. Test outcomes

**Static checks** (HEAD `2137ab8`): typecheck 0 errors; lint 0 problems (ESLint, logical CSS, i18n parity 2 locales ×
34 namespaces × 14,312 keys); register 449 rows / 362 screens, **139 BUILT / 108 PARTIAL / 115 PLANNED**.

**Unit and API (Vitest)**
- `procurement.test.ts` (golden vectors) 12 / 12; `procurement.api.test.ts` 39 / 39; `integration.test.ts` 5 / 5.
- Full suite: **2,226 / 2,227**. The one failure is the known 5-second timeout in `finance.api.test.ts` under load
  (CPU 85 %, another agent's run); alone with `community.test.ts` it passes, 78 / 78.

**Builds:** normal build + `check-test-principals.mjs`: **0 hits** in all three apps, sourcemaps included; test build
+ `--expect-present`: present in the backoffice only.

**Complete Chromium run** (lock 21:10:25Z–22:43:23Z on 28 Nov; 3 workers; retries off; both loopbacks checked
against `dist`): **908 / 908 passed, 0 failed**, 1.4 h — every e2e spec plus the accepted evidence list, `gatee8`,
`intew2` and `gatee9`. E.9: `e9-procurement.spec.ts` 19 / 19, `gatee9` evidence 6 / 6. E.8's `e8-payables.spec.ts`
21 / 21 and `gatee8` 11 / 11 stay green. Gate C.2's two video specs 2 / 2.

**Firefox + WebKit smoke:** **114 / 114** in 6.9 min (`e9.smoke.spec.ts` 5 / 5 in each).

**Known intermittents** (alone, not edited or suppressed): `identity.spec.ts:327` 10 / 10; WebKit
`s2a.smoke.spec.ts:52` 15 / 20 (it passed in the full smoke).

**axe:** 2,062 scans, 0 violations across the complete run; 55 of them on E.9's screens.

**Power:** AC (PowerOnline True, 93 %) at the start and end of every step, 0 sleep/standby events inside the run; the
laptop's first standby afterwards began at 22:43:51Z, after the lock was released.

## 7. Permission and security tests

All API tests are in `procurement.api.test.ts`; every refusal also checks that the whole demo store is byte-identical
afterwards.

**Permissions and people**
- Every E.9 permission is in the catalogue and maps to `procurement` (none falls back to core).
- No existing person gains an E.9 permission; only the four new fictional people hold them; none of them holds an E.8
  permission. Every maker-checker pair is split between two people.
- Another developer without procurement → `module_not_licensed`; a person without the permission →
  `permission_missing`; practice mode changes nothing; a suspended organisation reads but changes nothing.
- Nadia and Mehwish (existing `procurement.view`) read but cannot raise anything.

**Maker ≠ checker by principal**
- The requester never approves their request, the order's maker never approves the order, an amendment's maker never
  approves it, an exception's raiser never approves it — each also for a test-only person holding both permissions
  (API, and in the browser with `res_e9qa_both_hats`).

**No id oracle and scope**
- Out of scope answers exactly like never issued, for reads and writes; lists and counts leave it out.
- A hidden project and an invented one answer alike (404); a Gardens-only maker cannot raise for Heights.
- The supplier picker: a hidden request and an invented one are the same 404.
- A bill the matcher may not see is the same field problem as an invented one.
- The Heights storekeeper never finds Gardens (lists, search, receipts).
- The second legal entity's officer sees only its own records and suppliers.

**Legal entity**
- Another entity's supplier on an RFQ and another entity's bill on a match: 422 `cross_entity_forbidden`, nothing
  changes.

**Money and quantity truth**
- Golden vectors: quantities in thousandths, half-up per line, totals as the sum of rounded lines, receipts
  (including concurrent ones), progress, the three-way match, commitments, lowest quote, transitions.
- Over-receipt refused per line, atomically: a duplicate with the same key records one receipt; of two different
  receipts that together exceed the order, one wins.
- Receipts need an issued order; approved, closed and cancelled orders are refused.
- An approved or issued order is immutable (409 `po_immutable`); an amendment changes nothing until someone else
  approves it and never goes below what was received or billed.
- A bill that agrees is matched and may be approved; a difference holds it: E.8 refuses its approval (409
  `match_exception_required`) with nothing changed until a second person approves the exception. Zero tolerance.
- No procurement route posts, pays or settles; no response calls anything paid, posted or settled.

**Bound idempotency**
- Every create (request, RFQ, quote, order, amendment, receipt, match) replays only the identical request; reuse with
  a different input, person or operation is refused; a replay after the scope was lost answers 404.

**Projection**
- Order history, matches, exceptions, activity and the supplier's procurement compared narrow vs full with E.0's
  `compareProjection`: no leaks, nothing unexercised. An order's events about a bill the reader may not see keep only
  action and time.

**E.13 and E.8 seams**
- Search, related records, tasks (the maker's own are never "mine"), Supplier 360 and the bill panel answer by E.9's
  rule; hidden and unknown resolve alike; revocation hides at once.
- Commitments in budget vs actual only to readers with `procurement.view` over the cost centre's project; E.8's
  readers without it get E.8's answer unchanged.
- `integration.test.ts`: one provider per procurement kind (quotes have none), nothing else owns a procurement prefix,
  no `Quotation` names, test-only principals never demo identities, DEV only and registered once.

**Browser (e2e)**
- The Heights storekeeper sees Heights only; a hidden record, an invented one and a wrong kind of id look the same.
- A person without procurement and another developer without the module get the access outcome in words; Nadia and
  Mehwish read without acting.
- A budget reader without procurement sees nothing of orders; the test-only budget-and-orders reader sees "Committed —
  not an expense"; Zubair does not.
- A double press makes one request and one receipt.

## 8. Mutation checks

- **Vitest:** 35 single mutants of the server rules, first pass 29 caught. Two real gaps (M16 a bill of another
  entity matched; M32 a receipt without its delivery note) got new tests and are now caught; the other four survivors
  (M19, M20, M24, M31) are redundant guards behind an earlier check, and each pair removed together is caught (M36,
  M37, M38). Single mutants now **31 / 35**, follow-up batch **5 / 5**.
- **Browser:** **4 / 4** (B1 the lowest quote pre-selected, B2 the held bill silent, B3 the comparison table at
  320 px, B4 the double-press latch off).
- Every file restored and SHA-256 checked after each mutant; the tree was clean afterwards. Details in
  `test-results.md`.

## 9. Accessibility

- **axe:** 0 violations in 2,062 scans; E.9's 55 cover the eight screens in EN and UR at 1440 and 390 px and dark mode
  at 390 px in both languages.
- **320 px at 200 % text:** every E.9 screen in EN and UR, checked by `layoutProblems` and `brokenReferences`: no
  sideways scroll, nothing clipped, references whole or wrapped only between segments; the comparison is a list
  instead of a table (browser mutant B3 proves the check).
- **Keyboard:** the focus walk reaches every control of the order workspace, the comparison and the receipt form at
  320 px / 200 % without the header or bottom bar covering it; the selection is a radio group with no default.
- **Still needs a person:** NVDA, VoiceOver, real phones, a native Urdu reader (`MANUAL_VERIFICATION.md`). No WCAG
  conformance is claimed.

## 10. Screenshots

`screenshots/`: **87 PNGs** from the complete run, every width equal to its name:
- the eight screens and the connections (Supplier 360 orders, held bill, bill match panel, approver tasks, search) in
  EN and UR at 1440 px, including the scrolled comparison table (`e9-05c`) and match lines (`e9-07d`);
- 20 views at `…-200pct-320-en/ur` (viewport shots, each scrolled to its part);
- dark mode: overview, comparison, order and its match;
- boundaries: the matcher's own exception, a hidden request, no procurement access, budget vs actual without and with
  commitments (test-only reader).

I opened about 25 of them, both languages, both widths, dark included. Nothing is clipped. A reference wider than its
line wraps only between its segments (E.8's shared `Ref` rule, W2-D1), and an amount wraps only between "Rs" and the
number (the shared `WrapMoney` rule).

## 11. Defects found and fixed (all in E.9's own code)

| # | Found by | Defect | Fix |
|---|---|---|---|
| E9-D1 | double-press e2e | A fast double press of "Save as draft" made two requests (the second click landed after the first save finished and renewed the create key) | `useOnce` latch: one create per press, released only on a refusal, on all seven create forms; a receipt double-press e2e added |
| E9-D2 | 320 px / 200 % | An order reference broke at a hyphen in E.13's related-records card (receipt subtitle) | The receipt card's subtitle is the project; the reference stays searchable |
| E9-D3 | 320 px / 200 % | Breadcrumb references could break at a hyphen | `unbroken()` word joiners on every record breadcrumb |
| E9-D4 | 320 px / 200 % | The EN overview title was 11 px wider than the column | A soft hyphen in the EN title |
| E9-D5 | 320 px / 200 % | The seed's "street-light" broke at its hyphen | Seed text "street lighting" |
| E9-D6 | request drawer | With no project chosen the server's 404 (no oracle) showed as a toast | The drawer says "Choose a project from your list." at the field before sending |
| E9-D7 | full Vitest | E.9 had replaced E.3's re-export line in `build-personas.e2e.ts`, failing E.3's pin in `e3qa-flows.api.test.ts` | E.3's line restored verbatim; E.9's list is a second export `BUILD_PERSONAS_E9` that `main.tsx` adds; a seam test pins it (`4944bde`) |
| E9-D8 | principal scan (normal build) | That fix's comment in the shipped `build-personas.ts` named the test-build module; the sourcemap carried it (1 hit) | Comment reworded; the seam test checks the shipped sources for every scan needle (`2137ab8`) |

Test-side: two mutation gaps closed with new API tests (M16, M32); the principal scan's sourcemap false positives
(section 12).

## 12. Security findings

No vulnerability was found in the base (`b9fdffa`). Notes for review (details in `SECURITY_FINDINGS.md`):

1. **Existing readers.** Nadia and Mehwish already held `procurement.view` in their starter sets, so they now read the
   procurement screens (read-only, "not part of your role"). Crescent Bay's manager holds it too, but the module is
   not licensed there.
2. **Supplier names.** The storekeeper (no `supplier.view`) sees a supplier's name on an order or receipt, never
   Supplier 360, bank data or bills.
3. **Prices to the storekeeper.** `procurement.view` shows order prices; a quantities-only ("blind") receipt is a
   possible later policy, not invented here.
4. **Bills stay E.8's.** Nothing in procurement writes `developer.payables`; the only E.8 behaviour change is the
   approval hold.
5. **Principal scan.** `scripts/check-test-principals.mjs` no longer scans a sourcemap's VLQ `mappings` string, which
   produced chance hits (`…cAAe3qa,CAAI…`). Sources, sourcesContent and names are still scanned; the test build's
   `--expect-present` still finds the principals.
6. **No posting, payment or settlement route** exists (404).

## 13. Remaining blockers and owner decisions

All decisions below are **provisional and fail-closed**; no owner policy (E-xx, D-INT-xx) was activated.

| Decision | What E.9 does now | Owner to confirm |
|---|---|---|
| **E-06** people | Four new fictional Larkspur people, one role each: Areeba Farooq (`lsp_procurement_officer`, `usr_lsp_0040`, all projects), Danish Rafiq (`lsp_procurement_approver`, `usr_lsp_0041`, all), Yasir Nawaz (`lsp_storekeeper`, `usr_lsp_0042`, Larkspur Heights only), Sobia Hanif (`lsp_invoice_matcher`, `usr_lsp_0043`, all). No existing role or person gains anything; D-INT-07 not extended | Who holds procurement in real tenants |
| **E-07** permissions | `procurement.manage`, `purchase_request.approve`, `purchase_order.approve`, `goods_receipt.record`, `procurement.match`, `match_exception.approve` (module `procurement`; `procurement.view` existing) | Names and split |
| **E-31** tolerance | Zero tolerance: any difference holds the E.8 bill until a second person approves the exception; the lowest quote is never selected automatically; a selection needs a written reason (≥ 10 characters) | Tolerances, if any |
| **E-27** thresholds | None: every request, order and amendment needs a second person | Approval thresholds and chains |
| **E-17 / E-18** | No journal, posting, payment or settlement; an order is "Committed — not an expense" | Posting rules; settlement evidence |
| Commitments visibility | Budget vs actual shows commitments only to readers with `procurement.view` over the cost centre's project (no demo person holds both `expense.view` and `procurement.view`; demonstrated with the test-only `res_e9qa_budget_controller`) | Whether budget holders see commitments |
| Edition | DEV only (registered in `DEVELOPER_AREAS`) | Other editions |
| **E-08** test entity | Cross-entity rules tested against E.0's test-only second legal entity (LRD); no new demo entity | — |
| **E-28** ids | An out-of-scope id gets exactly the answer of an unknown one (404, or the same field problem for body ids such as supplier and bill); licensing outcomes kept | — |

**Not built (blockers outside E.9):** posting and payment (E-17, E-18), approval thresholds (E-27), real document
storage, sending RFQ invitations, receipt reversal, the Laravel backend.

## 14. Integration readiness

Ready for review, not for merging: integrate only after GPT/owner review, and after E.8 (`integration/e-wave2`) is
the accepted base it builds on.

- **Base:** `b9fdffa`. E.9 depends on E.8's payables module (scope helpers `supplierVisible`, `billVisible`,
  `resolvePayable`, `payables/state`), E.0's canonical helpers and E.13's registry, exactly as they are in the base.
- **Reconciliation points:**
  - Every shared hunk is delimited "Gate E.9 (candidate)" and additive; the list-shaped ones (`TASK_KINDS`,
    `ACTIVITY_GROUPS`, `PROVIDERS`, `TYPE_ORDER`, `TOURS`, `DEVELOPER_AREAS`, `DEVELOPER_AREA_HANDLERS`, the
    permission and role blocks, the register rows) will conflict textually with other Wave 3 branches (E.10, E.4
    holds) that append to the same lines; resolve by keeping both entries.
  - E.8 behaviour changes are two: the bill approval hold (`match_exception_required`) and budget vs actual's
    `commitments: 'included'` with the optional commitment fields. Both are no-ops when no procurement record exists,
    and E.8's own tests stay green.
  - `build-personas.e2e.ts` / `build-personas.ts` / `main.tsx` add a second test-only list (`BUILD_PERSONAS_E9`);
    E.3's swap line is unchanged. If another branch also adds test-only principals, they should join the same way.
  - The pinned rosters extended (role templates, foundation personas, handler registry, area pin) must take the union
    of every branch's additions.
  - `scripts/check-test-principals.mjs` now reads E.9's principals and skips sourcemap `mappings`; keep both when
    merging another branch's change to it.
- **Names:** no `Quotation*` names; supplier quotes are `SupplierQuote*` (`sqt_`), not an E.13 record kind.
- **Not touched:** GPT's branches, `prototype/dev-screen.tsx`, `main`, any accepted or integration branch, VPS, Bingoo
  POS, Laravel.
