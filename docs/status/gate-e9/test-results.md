# Gate E.9 Procurement — test results

Worktree `D:\laragon2\www\propertyos-e9`, branch `feature/gate-e9-procurement-claude`, base `b9fdffa`. Ports
8973–8975 (`E2E_PORT_OFFSET=3800`), previews on 127.0.0.1 and ::1. Logs in `test-results-e9/` (git-ignored).

## Final checkpoint

### Static checks, Vitest and builds (`pre-final.sh`, HEAD `2137ab8`, 28 Nov; Vitest 20:25:16–20:27:46Z)

| Check | Result |
|---|---|
| Typecheck (`npm run typecheck`) | exit 0 |
| Lint (ESLint, logical CSS, i18n parity) | exit 0; i18n 2 locales × 34 namespaces × 14,312 keys, parity OK |
| Register (`npm run register:sync`) | 449 rows, 362 screens: **139 BUILT, 108 PARTIAL, 115 PLANNED** |
| Full Vitest (quiet; PowerOnline True, 93 %; CPU 85 % at the start, agent-3 running) | **2,226 / 2,227**, 99 files, 118 s. The one failure is the known 5-second timeout in `finance.api.test.ts` (Reference 2); run alone with `community.test.ts`: **78 / 78** |
| Normal build + `node scripts/check-test-principals.mjs` | build exit 0; **0 hits** (backoffice 523 files / 238 maps, customer-web 120 / 37, platform-hq 114 / 34) |
| Test build (`PROPERTYOS_E2E_PRINCIPALS=1`) + `--expect-present` | build exit 0; present in the backoffice only (E.3's five and E.9's two) |

Earlier pre-final runs that found defects (kept in `test-results-e9/`):

- run 1 (`7e4f3d0`): Vitest 2,223 / 2,226: two known 5-second timeouts (`community.test.ts`, `finance.api.test.ts`)
  and **one real failure, E9-D7** (E.3's pin `e3qa-flows.api.test.ts`), fixed in `4944bde`;
- run 2 (`4944bde`): Vitest 2,225 / 2,227 (the same two timeouts), but the normal build's scan **failed** with one
  hit, **E9-D8**, fixed in `2137ab8`.

After the fix, the test-only principal e2e tests ran alone (lock held by agent-3, so 1 worker): **3 / 3**
(both hats; budget-and-orders reader; budget reader without procurement).

### Complete browser run (`final.sh`, on the test build of `2137ab8`; HEAD `b973aa6`, docs only since)

Lock `D:\laragon2\www\.e2e-busy` taken atomically by agent-2 at **21:10:25Z** (after agent-3 released it) and released
by its own trap at **22:43:23Z**. Before the run, both loopbacks (127.0.0.1 and ::1) on 8973–8975 served the built
`dist` (SHA check: 13 OK, no mismatch; the customer app links to `localhost:8973`).

| Step | Window (UTC, 28 Nov) | Result |
|---|---|---|
| Complete Chromium: every e2e spec + the accepted evidence list (gatee0, gatee1, gatee2, gatee7, gatee13, uxb10, intew1, gates3, uxb1, uxb2, cnidem, ints3b, gatebfinal, gated1, e3qa, e3int, gatee8, intew2) + **gatee9**; 3 workers, retries off | 21:10:33–22:32:13 (1.4 h) | **908 / 908 passed, 0 failed, 0 flaky** (82 spec files) |
| Gate C.2's two video specs (retries off) | 22:32:15–22:33:36 | **2 / 2** |
| Evidence restore: files rewritten in other gates' folders restored from HEAD | 22:33 | 630 restored; 15 new untracked PNGs (intew2's and the E.8 drawer shots) listed by the run, then deleted, never committed |
| Firefox + WebKit smoke, 3 workers, retries off | 22:33:40–22:40:35 (6.9 min) | **114 / 114 passed** |
| Known intermittent `identity.spec.ts:327` (Chromium) `--repeat-each=10` | 22:40:36– | **10 / 10** |
| Known intermittent `s2a.smoke.spec.ts:52` (WebKit) `--repeat-each=20` | –22:43:21 | **15 / 20** (5 failed at line 48: the listbox still open). Not edited, not suppressed. It passed in the full smoke; E.9 touches neither society staff nor the shared picker |

E.9's and related specs inside the complete run: `e9-procurement.spec.ts` **19 / 19**, `gatee9.evidence.spec.ts`
**6 / 6**, `e9.smoke.spec.ts` **5 / 5** Firefox + **5 / 5** WebKit; E.8: `e8-payables.spec.ts` 21 / 21,
`gatee8.evidence.spec.ts` 11 / 11, `e8.smoke.spec.ts` 3 / 3 + 3 / 3; `intew2.evidence.spec.ts` 7 / 7; every E.3 QA
spec using the test-only principals (`e3qa-*`, `e3qa`/`e3int` evidence) passed, after E9-D7's change to the build swap.

**Power** (`power.ps1`, every step): PowerOnline **True** (AC, 93 %) at 21:10:31Z (start), 22:32:13Z, 22:33:39Z,
22:40:35Z and 22:43:21Z (end); **0 sleep / resume / standby events** in each check's 1–3 h window. The System log's
first Modern Standby entry afterwards is at 22:43:51Z, after the lock was released.

**axe** (all `axe-*.json` attachments of the complete run): **2,062 scans, 0 violations** (56,879 rule passes). E.9's
own: 55 scans in `e9-procurement.spec.ts` (EN and UR at 1440 and 390 px, dark mode at 390 px), 0 violations.

### Screenshots reviewed

`docs/status/gate-e9/screenshots/`: **87 PNGs**, all rewritten by the complete run, every width equal to the one its
name says (`png-widths.cjs`: 0 mismatches). Opened and checked by eye: the comparison table (scrolled, `e9-05c`), the
match lines EN and UR (`e9-07d`), the dark match, the held bill in Urdu, Supplier 360's orders, budget vs actual with
commitments, and the 320 px / 200 % shots of the overview (EN, UR figures), request list and lines, request (UR),
comparison list (UR) and selection, orders commitments (UR) and list, order header and lines (UR), match card and
exception (UR), receipt form and its line (UR). Nothing is clipped and nothing scrolls sideways. A reference wider than
its line wraps only between its segments ("LSP-SB-2026-" / "00008"), as E.8's shared `Ref`/E.13's `RefSegments` rule
(W2-D1) requires; an amount wraps only between "Rs" and the number, as the shared `WrapMoney` rule allows.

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
| `integration.test.ts` (registry owners, names, test principals and their build swap, DEV only) | 5 / 5 |
| developer + roles + contracts suites after the shared-file changes (incl. extended pins) | 541 / 541 (milestone 1); all inside the full run above |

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
