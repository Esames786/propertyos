# Wave 3 combined integration: test results

**Code head `8e09c84`** (the last commit that changes code or tests); the final regression ran on HEAD `16b948f`
(docs only since). Every later commit is docs and evidence only.

- Machine: the shared Windows 11 laptop, 12 logical CPUs, Node 20.20.1. This agent was alone this wave; every heavy
  run held the shared lock `D:\laragon2\www\.e2e-busy` (taken with `set -C`, released by trap), so the full Vitest and
  the complete runs were **quiet**.
- Ports 9373–9375 (`E2E_PORT_OFFSET=4200`); previews of the production build on 127.0.0.1 and ::1, checked against
  `dist` before every browser run (`serve-check.sh`).
- Raw logs and JSON reports: the git-ignored `test-results-ew3/`.
- **Power.** The laptop slept from 12:53:07Z to 14:34:55Z (Kernel-Power 506/507) while on battery; no run was in
  progress then (runs had been held back: battery 33 % → 23 %, below the 50 % rule). AC returned at 14:35:20Z. Every
  run below started on AC and was re-checked before each step; standby events inside each step: see §6.

## 1. Static checks (HEAD `16b948f`, code `8e09c84`)

| Check | Result |
|---|---|
| `npm run typecheck` | **0 errors** |
| `npm run lint`: ESLint | **0 problems** |
| `npm run lint`: logical CSS | no physical left/right utilities or properties |
| `npm run lint`: i18n parity | **2 locales × 36 namespaces, 15,078 keys each, parity OK** |
| `node scripts/sync-screen-register.mjs --check` | **449 rows, 362 distinct: 139 BUILT, 118 PARTIAL, 105 PLANNED**; exit 0 |
| Route audit (`route-audit-w3.cjs`) | 218 paths; Wave 1 34/34, E.3 7/7, E.8 17/17, E.9 8/8, E.10 7/7, E.4 4/4 served exactly once; `DEVELOPER_AREAS` 11 areas, none repeated; the only repeat is the base's shell and root `*`; CRM-012…014 served by no Claude route |
| JSON duplicate keys (`json-dupkeys.cjs`, all locale files) | none |
| Normal build + `check-test-principals.mjs` | **exit 0, no trace**: backoffice 545 files (249 sourcemaps), customer 118 (36), HQ 114 (34) |
| `sourcesContent` still scanned (`sources-content.cjs`, right after the normal build) | all 249 backoffice sourcemaps carry `sourcesContent`. A canary map with a test-only id **only in `sourcesContent`** (and a VLQ-like `e9qa` in `mappings`): scan **exit 1, found** (`e9qa×1, usr_e9qa×1`: the `sourcesContent` hit only; `mappings` skipped, as E.9 made it). Canary removed: exit 0 |
| Test build (`PROPERTYOS_E2E_PRINCIPALS=1`) + `--expect-present` | **exit 0**: E.3's and E.9's principals in the backoffice bundle only |

## 2. Vitest

- **Quiet full suite, final: 2,330 / 2,330 passed, 104 files, 82.4 s**, 15:29:14–15:30:37Z, lock held, AC (59 %),
  no retries (none configured), standby events in the step: 0. No load-sensitive timeout occurred, so no test was
  re-run alone.
- New in the combination: `packages/fixtures/src/developer/wave3-seams.test.ts`, 19 tests.
- On each merge (targeted): E.9 143/143 and 213/213; E.10 311/311 and 133/133; E.4 434/434 and 139/139 (seams,
  the gate's own files, E.8 payables and E.3's pins, E.0 holds).

## 3. Targeted browser runs (test build, lock held, AC, 3 workers, retries 0)

| Run | Window (UTC) | Specs | Result |
|---|---|---|---|
| t1 | 14:36:37–14:39:46 | e9, e10, e4h e2e + intew3 | 53 / 57: the new checks found N1/N2 beyond the gates' PNGs (§5 of the report) |
| t2 | 14:43:45–14:48:01 | + e13-workspaces | 75 / 79: the selection card and the order's "from RFQ" line still failed (a no-break space does not hold a dot to an inline-block) |
| t3 | 14:55 (1 test) | intew3 N1/N2 EN | 1 failed, with the measured detail (the dot on the reference's last line: baseline alignment) |
| **t4** | 14:50:25–14:55:16 | e9, e10, e4h, e13 e2e + intew3 | **79 / 79**; axe 181 scans, 0 violations; console audit 0 |

The audit itself was probed with a temporary spec (not committed): a page `console.error` and an uncaught error in a
test's own `browser.newContext()` were both recorded as `console-error` annotations, and both tests passed.

## 4. Mutations (every file restored and SHA-256-checked; the tree clean after each set)

| Set | Caught | Note |
|---|---|---|
| **Wave 3 seams, Vitest** (`seams-w3.json`) | **11 / 11** | W3-V01 a gate's provider dropped; V02 one role on both sides of a pair; V03 a duplicate handler registration; V04 a duplicate route area; V05 a display-name collision; V06 a first-name collision; V07 E-21 publish re-enabled; V08 a gate block dropped from `resources.ts`; V09 a record type left out of the display order; V10 a gate's tour dropped; V11 E.8's bill-approval hold dropped |
| **Wave 3 seams, browser** (`browser-seams*.json`) | **4 / 4** | W3-B1 N1 reverted; W3-B2 N2 reverted (re-made after SepItem changed: the first anchor was INVALID, not counted); W3-B3 F-E10-07 reverted; W3-B4 E.13 RecordLine fix reverted |
| E.9 Vitest (`mut-e9.json`) | **31 / 35** | M19, M20, M24, M31 survive, exactly as on E.9's branch: redundant guards behind an earlier check |
| E.9 Vitest follow-up (`mut-e9b.json`) | **5 / 5** | M16, M32 (the strengthened tests) and the pairs M36–M38 (both guards removed together) |
| E.10 Vitest (`mut-e10.json`) | **26 / 27** | M16 survives, as on E.10's branch: equivalent (project scope checked twice, in `sees` and `governs`) |
| E.10 Vitest follow-up (`mut-e10-b.json`) | **5 / 5** | M06, M10, M11 re-run; M16b, M16c |
| E.4 Vitest (`e4h.json`) | **34 / 35** | I01 survives, as on E.4's branch: equivalent (authority is checked before the replay) |
| E.9, E.10, E.4 browser (`browser-gates.json`, the gates' own) | **11 / 11** | E9-B1…B4, E10-B1…B4, E4-B1…B3 |

Windows: Vitest sets 14:56:30–15:14:16Z (AC, 35 % → 48 %); browser sets 15:14:34–15:24:25Z and 15:24:40–15:26:32Z (AC,
48 % → 59 %); no standby inside either.

## 5. Final browsers

One lock (taken 15:29:08Z, released 17:13:58Z), one waiter, the test build of HEAD `16b948f` (code `8e09c84`, clean
tree) served on both loopbacks and checked against `dist`; 3 workers, **retries 0**; AC re-checked immediately before
every step. **Standby (Kernel-Power 506/507, 42/107) events inside every step: 0**, so every step counts. (One 4-second
Modern Standby, 15:28:38–15:28:42Z, fell between the static checks and the lock; the static checks were therefore
run again after the regression, 17:14:26–17:17:33Z, standby 0: all green, as in §1.)

| Step | Window (UTC) | Power | Result |
|---|---|---|---|
| Quiet full Vitest | 15:29:14–15:30:37 | AC, 59 % | **2,330 / 2,330** (104 files) |
| Builds, principal scan, `sourcesContent` canary, previews | 15:30:41–15:31:30 | AC | all OK (§1) |
| **Complete Chromium**: every e2e spec + the base's evidence list (gatee0, gatee1, gatee2, gatee7, gatee13, uxb10, intew1, gates3, uxb1, uxb2, cnidem, ints3b, gatebfinal, gated1, e3qa, e3int, gatee8, intew2) + **gatee9, gatee10, gatee4h, intew3** | 15:31:33–17:00:58 (1.5 h) | AC, 61 % → 100 % | **957 / 957 passed** (778 e2e, 179 evidence), 0 failed, 0 flaky, 0 skipped |
| Gate C.2 video specs | 17:01:03–17:02:15 | AC | **2 / 2** |
| Evidence restore | 17:02:16 | — | 736 files of other folders rewritten by evidence specs restored from HEAD; none committed; nothing untracked elsewhere |
| **Firefox + WebKit smoke**, every smoke spec | 17:02:22–17:10:34 (8.2 min) | AC, 100 % | **126 / 126** (Firefox 63, WebKit 63) |
| Known intermittents alone (not edited, not suppressed) | 17:10:38–17:13:51 | AC | Chromium `identity.spec.ts:327` ×10: **10 / 10**. WebKit `s2a.smoke.spec.ts:52` ×20: **18 / 20**; both failures are the known signature (the `listbox` still open after a choice, `s2a.smoke.spec.ts:48`). It passed in the full smoke |
| Previews stopped | 17:13:58 | — | 6 stopped, 0 listening |

**Wave 3 specs in the complete run:** `e9-procurement` 19/19, `e10-construction` 18/18, `e4h-holds` 14/14,
`e13-workspaces` 22/22 (its `RecordLine` changed), `register` 16/16; evidence `gatee9` 6/6, `gatee10` 6/6, `gatee4h` 5/5,
`intew3` 6/6. Smoke: `e9` 5+5, `e10` 3+3, `e4h` 3+3.

**axe** (JSON reporter attachments, the complete Chromium run): **2,152 scans, 59,460 rule passes, 0 violations**
(EN and UR RTL, desktop and phone, dark mode and 320 px at 200 % as the specs cover them). Wave 3's own e2e: E.9 55,
E.10 48, E.4 42 scans, 0 violations.

**320 px / 200 %, EN and UR (RTL):** every E.9, E.10 and E.4 screen in their gates' 320 px tests (`layoutProblems`,
`brokenReferences`, and now `splitCurrencies`, `orphanSeparators`, `ringOverlaps`), all passing; the intew3 shots
checked the same way before capture. **Keyboard and focus:** the gates' focus walks at 320 px / 200 % (E.9 order
workspace, comparison and receipt form; E.10 dashboard, milestones, editor and preview; E.4 hold list and reservation
workspace) pass; Issue #20's focus-ring evidence and smoke pass.

**Browser console errors** (Issue #35 §7): the base asserts an empty `consoleErrors` only in tests that ask for it
(about half). The Wave 3 audit (`tests/support/fixtures.ts`) recorded every test's console errors and uncaught page
errors, for every context it opened: **0 errors in all 957 Chromium tests and all 126 smoke tests**. Nothing was
filtered or hidden; the audit was proved to record both kinds with a probe (§3).

## 6. Screenshots (`docs/status/integration-e-wave3/screenshots/`)

- **27 PNGs, every width matching its name** (`png-widths.cjs`: 0 mismatches). All viewport shots at 320 × 700.
- **Before** (copied from the gates' reviewed evidence): `before-e9-07-order-order-lines-200pct-320-{en,ur}` (N1),
  `before-e9-05-comparison-selection-200pct-320-{en,ur}` (N2), `before-e10-01-dashboard-b-200pct-320-{en,ur}` and
  `before-e10-02-overview-prj008-a-200pct-320-ur` (F-E10-07).
- **After** (`intew3`, written by the complete run after its checks passed): `int-ew3-n1-order-lines-…`,
  `int-ew3-n2-selected-quote-…`, `int-ew3-f-e10-07-con001-dashboard-ring-…`, `int-ew3-f-e10-07-prj008-overview-ring-…`,
  each EN and UR at 200 %.
- **PORTAL-012 as it is** (F-E10-01, not fixed): `int-ew3-portal-012-{a,b,c}-{320,200pct-320}-{en,ur}` (top, milestone
  list, updates and chips), with `portal-012-320-{en,ur}.json` (the measured findings, not asserted).
- Reviewed by eye, both languages: N1 UR reads "2,400 بوریاں ×" then "Rs 1,235.00" on the next line; N2 EN shows
  "· LSP-SQ-2026-" / "0001" and "· Rs 7,922,000.00", no dot alone (in UR the dot sits at the start of the row, the
  left-to-right reference across the rest of it); the ring shows only the percentage, its caption under it in both
  languages; the renamed people appear as "SF" and "TR" in the header. PORTAL-012 at 200 % shows its clipped
  "Milestone: …" chips and milestone names, as recorded.
