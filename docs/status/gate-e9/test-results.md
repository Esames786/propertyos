# Gate E.9 Procurement — test results

Worktree `D:\laragon2\www\propertyos-e9`, branch `feature/gate-e9-procurement-claude`, base `b9fdffa`. Ports
8973–8975 (`E2E_PORT_OFFSET=3800`), previews on 127.0.0.1 and ::1. Logs in `test-results-e9/` (git-ignored).

## Final checkpoint

*(filled in by the final run; see below)*

## Targeted runs (intermediate, during development)

| Run | What | Result | Power |
|---|---|---|---|
| t1 | `e9-procurement.spec.ts`, 3 workers, lock | 12 / 18 passed: 6 failures found real defects and test errors (below) | AC, 93 % |
| t2 | e2e + E.9 smoke after the first fixes | 24 / 28: the double-press defect, an order reference broken in E.13's related card | AC |
| t3 | e2e + E.9 smoke after the fixes | **29 / 29** (e2e 19, Firefox 5, WebKit 5), 3.8 min | AC, 93 % → 93 % |
| ev1 | `gatee9.evidence.spec.ts`, 1 worker | **6 / 6**, 83 PNGs, every width matches its name | AC |

Defects found by these runs and fixed (all in E.9's own code):

| # | Found by | Defect | Fix |
|---|---|---|---|
| E9-D1 | double-press e2e | A fast double press of "Save as draft" made **two** requests: the second click landed after the first save had finished and renewed the create key | `useOnce` (pkit): one create per press, released only on a refusal; on every create form, receipts included (a second receipt would look like a second delivery). New e2e for the receipt |
| E9-D2 | 320 px / 200 % | The order reference broke at a hyphen in E.13's related-records card (a receipt's subtitle was the order reference as plain text) | The receipt card's subtitle is the project; the order reference stays searchable |
| E9-D3 | 320 px / 200 % | Breadcrumb references could break at a hyphen | `unbroken()` (word joiners) on every record breadcrumb |
| E9-D4 | 320 px / 200 % | The EN overview title "Procurement" was 11 px wider than the column | A soft hyphen in the EN title (Procure-ment at 200 %) |
| E9-D5 | 320 px / 200 % | The seed's "street-light" broke at its hyphen | Seed text "street lighting" |
| E9-D6 | request drawer | With no project chosen the server answers 404 (a project the reader cannot use is never named), which the drawer showed as a toast | The drawer says "Choose a project from your list." at the field before sending |
| E9-D7 | full Vitest (pre-final run 1) | E.9 had **replaced** E.3's re-export line in `build-personas.e2e.ts`, so E.3's pin in `e3qa-flows.api.test.ts` failed (a regression in another gate's test, not a flake) | E.3's line restored verbatim; E.9's principals are a second export `BUILD_PERSONAS_E9` (empty in the shipped `build-personas.ts`), added in `main.tsx`; a seam test in `integration.test.ts` pins E.9's side (`4944bde`) |
| E9-D8 | principal scan of the normal build (pre-final run 2) | The fix's own comment in the shipped `build-personas.ts` named the test-build module (`build-personas.e2e`), which the normal build's sourcemap carried: 1 hit, scan FAIL | Comment reworded; the seam test now checks the shipped sources for every scan needle, comments included (`2137ab8`) |

## Unit and API (Vitest)

| Suite | Result |
|---|---|
| `procurement.test.ts` (golden vectors `procurement.vectors.json`: quantities, rounding, document totals, receipts incl. concurrent, progress, three-way match, commitments, lowest, transitions) | 12 / 12 |
| `procurement.api.test.ts` (§4.2–4.8 negatives, journeys, idempotency, projection, E.13, E.8 seams, money truth) | 39 / 39 |
| `integration.test.ts` (registry owners, names, test principals, DEV only) | 4 / 4 |
| developer + roles + contracts suites after the shared-file changes (incl. extended pins) | 541 / 541 (milestone 1) |

## Mutation checks

**Vitest, first pass: 29 / 35 caught**, every file restored and SHA-checked (`test-results-e9/mut/e9.result.json`).

| Survivor | Why | Follow-up |
|---|---|---|
| M16 matching a bill of another legal entity | No test matched a bill of another entity | New test → **caught** |
| M32 a receipt without its delivery note | No test omitted the document | New test → **caught** |
| M19 commitments without `procurement.view` | Redundant: the project check (M20) refuses the same reader | Both removed together (M36) → **caught** |
| M20 commitments of a project out of scope | Redundant: no access model gives `procurement.view` on another scope than `expense.view`; M19's check refuses first | M36 → **caught** |
| M24 replay after the scope was lost | Redundant: the authority check on the project runs before the replay check and refuses first (E.8's finding 4, the same pattern) | Both removed (M38) → **caught** |
| M31 search outside the reader's projects | Redundant: the search's header/scope filter removes the same records | Both removed (M37) → **caught** |

**Follow-up: 5 / 5 caught** (`test-results-e9/mut/e9b.result.json`). With the two new tests, single mutants stand at
**31 / 35**; the four remaining are redundant guards whose pairs are caught.

**Browser mutants: 4 / 4 caught** (`test-results-e9/mut/browser.result.json`, 28 Nov 19:49–20:00Z, AC). Each one breaks a
UI guard, rebuilds the test build, runs the e2e test that must catch it (Chromium, 1 worker, retries off), restores the
file from memory and checks its SHA-256; a last rebuild restores the build.

| Mutant | File | Caught by |
|---|---|---|
| B1 the lowest quote pre-selected | `RfqPages.tsx` | the chain through the screens |
| B2 the held bill says nothing | E.8's `BillPages.tsx` (E.9's hunk) | the chain through the screens |
| B3 the comparison table shown at 320 px | `RfqPages.tsx` | 320 × 700, en, text 200 % |
| B4 a double press makes two receipts (`useOnce` latch off) | `pkit.tsx` | a double press of "Record the receipt" |

## Builds and the test-only principals

| Build | Check | Result |
|---|---|---|
| Normal (`npm run build`) | `node scripts/check-test-principals.mjs` | **0 hits** in backoffice, customer-web and platform-hq, sourcemaps included |
| Test (`PROPERTYOS_E2E_PRINCIPALS=1`) | `--expect-present` | present in the backoffice only (E.3's five and E.9's two) |

The scan first reported `e3qa×1` (platform-hq) and `e9qa×1` (customer-web): chance matches inside sourcemap VLQ
`mappings` (`…cAAe3qa,CAAI…`), not code. The script now skips only the `mappings` field of a map.

## Register

`npm run register:sync`: **449 rows, 362 distinct screens: 139 BUILT, 108 PARTIAL, 115 PLANNED** (base 139/100/123;
PROC-001…008 PLANNED → PARTIAL).
