# Gate E.10 Construction — test results

Worktree `D:\laragon2\www\propertyos-e10`, branch `feature/gate-e10-construction-claude`, base `b9fdffa`. Ports
8773–8775 (`E2E_PORT_OFFSET=3600`). Logs and JSON reports are in the git-ignored `test-results-e10/`.

## 1. Final checkpoint

Code head **68a3d3c** (later commits change only `docs/status/gate-e10/`); the final run was taken at HEAD
2d09c1f on the test build of 68a3d3c. One lock (`D:\laragon2\www\.e2e-busy`, taken atomically 16:04:59Z, released by
the run's own trap 17:36:52Z), AC checked immediately before each step and watched during it, and the Windows event
log checked for standby (Kernel-Power 506/507, sleep 42/107) after each step.

| Check | Result | Power / standby |
|---|---|---|
| Typecheck | **0 errors** (re-run at 2d09c1f after the run) | AC |
| Lint (+ logical CSS, i18n parity) | **0**; 2 locales × 34 namespaces, 14,118 keys each, parity OK | AC |
| Screen register (`register:sync --check`) | **139 built / 107 partial / 116 planned**; 449 rows, 362 screens; 321 V2.1 IDs preserved | — |
| Normal build + `check-test-principals.mjs` | **0 hits** (backoffice 521 files, customer-web 118, platform-hq 114) at 68a3d3c | AC |
| Route audit | E.10's 7 routes served exactly once | — |
| Full Vitest, final run step 1 (16:06–16:08Z) | **2,212 / 2,213**; the one failure is the 5 s timeout of `rentals.integration.test.ts:53` (a source scan; 23.6 s while the CPU was at 100 % just after the laptop woke) | AC 4 % → 5 %, standby 0 |
| Full Vitest after the run (17:42–17:45Z) | **2,210 / 2,213**; three 5 s timeouts in the known timeout-prone suites (community 5,000 polls, finance.api reference 2, rentals.integration), all timeouts, no assertion failure. **Not quiet:** E.4's complete Chromium run had started at 17:38Z | AC 79 % → 81 %, CPU 90 % |
| **Quiet full Vitest** at 58eaee5, under the lock after E.4 released it (19:05:59–19:07:37Z) | **2,212 / 2,213**; the one failure is again the 5 s timeout of `rentals.integration.test.ts:53` (19.0 s in the full run). Alone it passes **4 / 4** (tests 714 ms). Its scan takes ~150 ms standalone over 725 files; E.10's 18 files are 3–7 ms of that (2–4 %), so E.10 does not cause it. The same timeout is recorded before E.10 in gate-e1 REPORT.md:87, gate-e2 test-results.md:69, gate-e7 REPORT.md:120 and integration-e-wave1 test-results.md:79. Not edited (no test loosened). | AC 100 %, standby 0 |
| **Complete Chromium** (all 63 e2e specs + the 19-spec Wave 2 evidence set incl. gatee10; 3 workers, retries 0) | **907 / 907 passed**, 0 flaky, 0 skipped, in 1 h 16 min (16:09:12–17:25:17Z); E.10: e2e 18/18, evidence 6/6 | AC 5 % → 65 %, standby 0 |
| Gate C.2 video specs | **2 / 2** | AC, standby 0 |
| **Firefox + WebKit smoke** (all smoke specs, 3 workers, retries 0) | **110 / 110** in 7.0 min (17:26:53–17:33:52Z); E.10's 3 tests × 2 browsers included | AC 66 % → 72 %, standby 0 |
| Known intermittent Chromium `identity.spec.ts:327` ×10 | **10 / 10** | AC, standby 0 |
| Known intermittent WebKit `s2a.smoke.spec.ts:52` ×20 (3 workers) | **14 / 20**; all six failures at line 48 (the list still open after a click on an option: "WebKit under load sometimes drops a click", as the spec says). E.10 changes nothing on that path (no form control, no society screen). It passed in the smoke run above. | AC 74 %, standby 0 |
| Axe (WCAG 2.0/2.1/2.2 A+AA) | **0 violations** in 2,055 scans (56,756 rule passes) over the Chromium run; E.10's spec: 48 scans, 1,432 passes, 0 violations | — |
| E.10 viewport PNGs | **100**, every width matching its name (`png-widths.cjs`); inspected (EN/UR, 1440/390, 320 px at 200 %, dark): one cosmetic item, F-E10-07 | — |
| Other gates' PNGs | 626 rewritten files restored from HEAD; 15 untracked PNGs written into `integration-e-wave2/` and `integration-e8/` deleted; nothing outside `gate-e10/` committed | — |

## 2. Targeted runs during development (not the final checkpoint)

| Run | Scope | Result | Power |
|---|---|---|---|
| Vitest construction (×4) | `construction.api.test.ts`, `construction.test.ts` | 41 / 41 | AC |
| Vitest targeted | foundation, role-templates, registry integration | pass | AC |
| e2e run 1 | `e10-construction.spec.ts`, 1 worker | 11 / 18 (layout at 320 px / 200 %, dark-mode contrast, two spec expectations) | AC |
| e2e run 2 | same, after the fixes (f4c0f28) | 17 / 18 (a spec expectation: the word joiner in "E-21") | AC |
| e2e + evidence run 5 | `e10-construction.spec.ts` + `gatee10.evidence.spec.ts`, 1 worker | **24 / 24** in 8.2 min | AC (93 %) |
| Firefox + WebKit smoke | `e10.smoke.spec.ts`, 1 worker | **6 / 6** in 1.4 min | AC |
| Route audit | all backoffice routes | E.10 7 / 7 served exactly once; the only duplicate is the pre-existing pair of `*` catch-alls | — |

## 3. Mutation checks

**Vitest mutants** (`test-results-e10/scratch/mut-e10.json`, `mut-e10-b.json`; each file restored and SHA-checked):

| Run | Caught | Notes |
|---|---|---|
| Run 1 (27 mutants) | 23 / 27 | survivors E10-M06 (the test used a document the maker could not open anyway), E10-M10 and E10-M11 (the projection test read the plan before a revision was approved), E10-M16 (equivalent: the project scope is checked twice, in `sees` and in `governs`) |
| Run 2 (after stronger tests) | 5 / 5 | E10-M06, M10, M11 re-run and caught; E10-M16b (scope removed from both `sees` and `governs`) and E10-M16c (the work permission's scope not checked) caught |
| **Total** | **28 / 28 non-equivalent caught**, 1 equivalent (M16, replaced by M16b/M16c) | |

| Id | Rule broken | Caught by |
|---|---|---|
| M01 | drafts visible to anyone | drafts are their author's; order of checks |
| M02 | readers see updates in review | projection; update list |
| M03 | self-certification | BOTH_HATS report |
| M04 | certify without seeing the evidence | no-documents certifier |
| M05 | submit without evidence | evidence required |
| M06 | another project's document as evidence | BOTH_HATS with a Gardens document (run 2) |
| M07 | publish without the scope check (an oracle) | E-21: unknown vs hidden draft give the same 404 |
| M08 | progress counts reported figures | submitted report counts for nothing |
| M09 | full history for every reader | projection |
| M10 | open revisions for every reader | projection after an approved revision and a new one (run 2) |
| M11 | revision reasons for every reader | same (run 2) |
| M12 | evidence document named to anyone | projection (Nadia) |
| M13 | no tombstone | withdrawal leaves a tombstone |
| M14 | replay ignored (duplicate) | bound idempotency |
| M15 | replay after revoked authority | bound idempotency |
| M16 | `sees` without the scope (equivalent) | — (scope still checked in `governs`) |
| M16b | scope removed from `sees` and `governs` | scope tests, projection (7 tests) |
| M16c | the work permission's project scope not checked | projection, tasks (3 tests) |
| M17 | own plan revision approved | BOTH_HATS revision |
| M18 | own update approved | BOTH_HATS update |
| M19 | certification task offered to the maker | tasks |
| M20 | E.13 resolves an update the reader may not see | projection (search) |
| M21 | audience counts cancelled bookings | vectors |
| M22 | audience ignores the tower | vectors |
| M23 | audience counts transferred-out buyers | vectors |
| M24 | PRJ-008 without the Projects area's project rule | PRJ-008 |
| M25 | a refusal stores the documents section | byte-identical store |
| M26 | weights need not sum to 100 | plan validation |
| M27 | a figure not above the certified one | validation |

**Browser mutants** (`test-results-e10/scratch/bmut.cjs`; office app rebuilt per mutant, file restored and
SHA-checked): **4 / 4 caught**, every file restored.

| Id | Mutant | Caught by |
|---|---|---|
| E10-B1 | Publish to buyers enabled in the preview | e2e (CON-005 publish stays disabled) |
| E10-B2 | a KPI that opens no records | e2e (KPIs open filtered records) |
| E10-B3 | the Project 360 link shown to a reader PRJ-008 does not serve | e2e (contextual link) |
| E10-B4 | the drafts group shown to a narrow reader | e2e (narrow reader note and groups) |

## 4. Run log

| When (UTC) | What | Counted |
|---|---|---|
| 28 Nov 22:43:29 | `final.sh` took the lock on AC; the laptop entered Modern Standby about two minutes later | — |
| 29 Nov 09:10 | on waking, the script went on and started the complete Chromium run **on battery**; the coordinator stopped it, removed the stale lock and stopped three duplicate waiters | **No** (spanned a standby; on battery) |
| 29 Nov ~09:18 | `final.sh` and `lock-power.sh` rewritten for the 29 Nov rules: AC re-checked immediately before each step (exit 5), a watcher stops a step if AC is lost (exit 5), a step spanning a standby is refused (exit 6); **one** waiter (`wait-final.sh`, pid file) armed | — |
| 29 Nov 09:18–12:20 | the waiter polled every 2 min: "ON BATTERY: not starting (no lock taken)"; the battery ran from about 90 % down to 3 % | — |
| 29 Nov 12:20–16:04 | the laptop was off or asleep (battery empty) | — |
| 29 Nov 16:04:49–50 | resume on AC (Kernel-Power 506/507) | — |
| 29 Nov 16:04:59 | the waiter's `final.sh` took the lock on AC (after the resume); previews of the build on both loopbacks, 6 listening, hashes match | — |
| 16:06–16:08 | full Vitest: 2,212 / 2,213 (one load timeout, above) | yes (AC, standby 0) |
| 16:08:46–17:25:17 | complete Chromium + evidence: 907 / 907 | **yes** (AC, standby 0) |
| 17:25:23–17:26:44 | C.2 videos 2 / 2; other gates' PNGs restored | yes |
| 17:26:50–17:33:52 | Firefox + WebKit smoke: 110 / 110 | **yes** (AC, standby 0) |
| 17:33:58–17:36:45 | intermittents: identity ×10 10/10; s2a WebKit ×20 14/20 (known signature) | yes (AC, standby 0) |
| 17:36:52 | lock released by the run's own trap; previews stopped (6), "listening after: 0" | — |
| 17:42:55–17:45:29 | full Vitest re-run at 2d09c1f: 2,210 / 2,213 (three load timeouts). It overlapped the start of E.4's complete Chromium run (E.4 took the lock at 17:38:16) | not quiet |
| 17:52–19:05 | one waiter (`quiet-vitest.sh`, pid file) waited for E.4's lock | — |
| 19:05:57–19:07:40 | lock taken for a quiet full Vitest only (no browsers): 2,212 / 2,213 (the known rentals source-scan timeout); then that file alone 4 / 4 | yes (AC, standby 0) |
