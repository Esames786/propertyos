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

FINAL_BROWSERS

## 6. Screenshots (`docs/status/integration-e-wave3/screenshots/`)

SCREENSHOTS
