# Gate E.10 Construction — test results

Worktree `D:\laragon2\www\propertyos-e10`, branch `feature/gate-e10-construction-claude`, base `b9fdffa`. Ports
8773–8775 (`E2E_PORT_OFFSET=3600`). Logs and JSON reports are in the git-ignored `test-results-e10/`.

## 1. Final checkpoint

(filled in by the final run; see §4 for the run log)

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

(filled in by the final run)
