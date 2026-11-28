# Gate E.4 holds and reservations: test results

Branch `feature/gate-e4-holds-reservations-claude`, worktree `D:\laragon2\www\propertyos-e4h`, base `b9fdffa`.
Ports `E2E_PORT_OFFSET=4000` (9173–9175), previews on 127.0.0.1 and ::1. Logs in `test-results-e4h/` (git-ignored).
Code heads: run 1 on `35caba9`; the final code head is **`e71389e`** (Urdu word order for times and references, and a light-mode axe test, found reviewing the Urdu evidence after run 1). Docs-only commits follow it.

## 1. Static checks (on 35caba9, on AC)

| Check | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run lint` (ESLint, logical CSS, i18n parity) | exit 0; "2 locales × 34 namespaces, 13948 keys each, parity OK" |
| `npm run register:sync` | 449 rows, 362 screens: **139 BUILT / 103 PARTIAL / 120 PLANNED** (CRM-015/017/018 PLANNED→PARTIAL; CRM-016 PARTIAL, notes updated) |
| Normal build (`build.sh normal`) + `scripts/check-test-principals.mjs` | build exit 0; **0 hits** ("OK: no trace of the test-only principals"; backoffice 511 files incl. 232 sourcemaps) |
| Test build (`build.sh test`) + `--expect-present` | build exit 0; "OK: the test build holds them (backoffice only)" |

## 2. Vitest

| Run | When (UTC) | Power | Result |
|---|---|---|---|
| E.4 suites (`developer/selling`) | final | AC | **41 / 41** (selling.api.test.ts 21, holds.vectors.test.ts 20) |
| Full suite, 1st (35caba9 minus the seam pin) | 19:21–19:22 | AC, 93 % | 2,212 / 2,213: `wave2-seams` pinned DEVELOPER_AREAS without `selling` → pin extended (35caba9) |
| Full suite, 2nd (35caba9) | 19:27–19:29 | AC, 93 % (CPU at 100 %: another agent's browser run) | 2,212 / 2,213: `society/finance/finance.api.test.ts` "Reference 2" hit the 5 s timeout under load (a known load-sensitive suite, wave4-common); **alone: 17 / 17** |
| Full suite, 3rd (e71389e) | 21:34–21:36 | AC, 93 % (CPU 69 % at start: another agent's complete browser run) | 2,212 / 2,213: `community/community.test.ts` "5,000 random small polls" hit the 5 s timeout under load (a known load-sensitive suite); **alone: 61 / 61** |
| Lint and typecheck (e71389e) | 21:37 | AC | lint exit 0 (parity OK); typecheck exit 0 |
| Full suite, 4th | FULL4_PLACEHOLDER | | |

## 3. Mutation checks (break a rule, confirm a test fails, restore, SHA-check)

Vitest mutants `test-results-e4h/mut/e4h.json` (35), run with `mutate.cjs`; every file restored byte-identical.

| Result | Mutants |
|---|---|
| **34 / 35 caught** | H01–H04 (hold store: converted releasable, no history on release, lapsed hold overwritten, hold id not continuous); S01–S15 (lead named to anyone, reservation without its lead, names after the hold ended, ended-hold events named, reason to every reader, document without document.view, unit scope dropped, reserve by a non-holder, reserve a hidden lead, stale hold id, closed lead, override of one's own hold, no reason, reason length, override of a converted hold); M01–M09 (extension enabled, confirmation possible, expiry not derived, proof on an expired reservation, second proof, amount above price, future date, cancel keeps the unit, cancel an expired reservation); R01–R03 (registry resolves hidden reservations, token-proof task as another's own, documents cannot resolve a reservation); U01 (held unit offered); P01–P02 (existing role gains reservation.manage; supervisor also holds units) |
| 1 survivor (equivalent) | **I01** replay `stillAuthorized: () => true` on reserve: authority (unit scope and `reservation.manage` on the project) is checked **before** the replay, so a revoked caller is refused there with the identical 404 (as E.2's `RESOLVED_IN_SCOPE` note says); the replay check is defence in depth |

S03 and S08 first **survived** (no test named staff after a reservation's hold ended; no test had a hold placed by someone else for the maker's own lead). Two tests were added (`selling.api.test.ts`) and both are now caught.

Browser mutants (UI rules) `test-results-e4h/mut/e4h-browser.json`: **3 / 3 caught**, each rebuilt (test build), served and checked with the targeted Chromium test, then restored (SHA match): B1 the Confirm button enabled (journey: `rsv-confirm` must be disabled), B2 the "Lead not shown" words removed from a hold row (privacy test), B3 the Extend button enabled (journey).

## 4. Browser runs

### 4.1 Targeted (development, 1 worker, no lock needed)

| Spec | Result |
|---|---|
| `tests/e2e/e4h-holds.spec.ts` (Chromium) | 12 / 12 |
| `tests/evidence/gatee4h.evidence.spec.ts` | 5 / 5 |
| `tests/smoke/e4h.smoke.spec.ts` (Firefox + WebKit) | 6 / 6 |

### 4.2 Final complete run (lock held, on AC, retries off)

#### Run 1: code head `35caba9` (`test-results-e4h/final-*`), lock held 19:32:16Z–21:10:21Z

Power: PowerOnline True, 93 %, no sleep/resume event, at every step (19:32:24Z, 20:59:29Z, 21:01:02Z, 21:07:55Z, 21:10:20Z).
Previews checked before the run (`serve-check.sh`): both loopbacks serve the build's files (SHA match), customer app links to 9173.

| Step | Scope | Result |
|---|---|---|
| Complete Chromium | every e2e spec + the base's evidence set (gatee0, e1, e2, e7, e13, uxb10, intew1, gates3, uxb1, uxb2, cnidem, ints3b, gatebfinal, gated1, e3qa, e3int, gatee8, intew2) + **gatee4h**; 3 workers; retries off | **900 / 900 passed** in 1.4 h (19:32:26Z–20:59:28Z); the base had 883: +12 `e4h-holds.spec.ts` e2e, +5 `gatee4h` evidence |
| axe (JSON reporter) | all scans in that run | **2,029 scans, 0 violations** (55,934 rule passes); `e4h-holds.spec.ts` 22 scans, 0 violations |
| Gate C.2 video specs | as the base ran them, 1 worker | 2 / 2 |
| Evidence check | other gates' PNGs rewritten by evidence specs | restored from HEAD (list in `final-restore-list.txt`); 15 new untracked files elsewhere deleted, none committed |
| Firefox + WebKit smoke | every smoke spec, 3 workers, retries off | **110 / 110** in 6.8 min (base 104 + 6 `e4h.smoke.spec.ts`) |
| Known intermittents | Chromium `identity.spec.ts:327` ×10; WebKit `s2a.smoke.spec.ts:52` ×20 | 10 / 10; 20 / 20 |

Added after run 1 (targeted, same build, 1 worker): `e4h-holds.spec.ts` "light mode (EN/UR, 1440 and 390 px)" 2 / 2, **20 axe scans, 0 violations**.

RUN2_PLACEHOLDER
