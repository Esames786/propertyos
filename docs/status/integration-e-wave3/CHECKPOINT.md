# Wave 3 integration: checkpoint

Integration agent (alone this wave). Worktree `D:\laragon2\www\propertyos-int-e-wave3`, branch `integration/e-wave3`
from `integration/e-wave2@65b8bd4` (tested code `b9fdffa` + one docs commit). Ports 9373–9375
(`E2E_PORT_OFFSET=4200`). Test output in `test-results-ew3/` (git-ignored), docs in this folder. Helper scripts in
`test-results-ew3/scratch/` (copied from E.4's set; paths, ports and names changed); mutation sets in
`test-results-ew3/mut/` (each gate's own, copied unchanged, plus `seams-w3.json`, `browser-seams.json`).

## Done

1. `e6441ef` merge of E.9 `922c1df` (clean). Targeted: typecheck 0; Vitest 143/143 + 213/213; register 139/108/115.
2. `ac86f16` merge of E.10 `a1062e5` (24 files by hand). Targeted: typecheck 0; Vitest 311/311 + 133/133;
   register 139/115/108.
3. `ab7f44e` merge of E.4 holds `61aded5` (24 files by hand). Targeted: typecheck 0; Vitest 434/434 + 139/139;
   register **139/118/105**. Pushed as a checkpoint (`febc520`, targeted only).
4. `4ba439e` one canonical roster: E.9's `usr_lsp_0040/0041` shown as Sidra Farooq / Taimur Rafiq (E-06,
   provisional); `wave3-seams.test.ts` (19 tests). Route audit: every Wave 1–3 screen served once.
5. `e434d9f` N1, N2, F-E10-07 fixes; `splitCurrencies`, `orphanSeparators`, `ringOverlaps` in `layout.ts`, added to
   the E.9, E.10 and E.4 320 px / 200 % tests; the console-error audit (records only).
6. `e7c2cd9` `intew3.evidence.spec.ts`, before PNGs, QUOTATION_COMPATIBILITY.md.
7. Docs drafts: SECURITY_FINDINGS.md, MANUAL_VERIFICATION.md, PORTAL_012_320_CLIPPING.md (§3 to fill).

Steps 5–6 have **not run in a browser yet**: the laptop was on battery (33 % → 26 %), below the 50 % rule for
targeted runs. A single AC waiter runs in the background (`test-results-ew3/ac-wait.log`).

## Next (all on AC)

1. Targeted (lock): build test; e9/e10/e4h e2e specs + intew3 evidence; fix anything found.
2. Mutations (lock): Vitest sets `mut-e9.json` (35) + `mut-e9b.json` (5, multi), `mut-e10.json` (27) +
   `mut-e10-b.json` (5), `e4h.json` (35), `seams-w3.json` (11); browser `browser-gates.json` (11),
   `browser-seams.json` (3) with `bmut-w3.cjs`.
3. Final: `TAG=final sh test-results-ew3/scratch/final-wait.sh` in the background (ONE waiter): quiet Vitest, builds
   and the principal/sourcesContent proof, Chromium 957 tests, C.2 videos, restore, smoke 126, intermittents.
4. Summaries (`run-summary.cjs`, `png-widths.cjs`), PORTAL §3, INTEGRATION_REPORT.md, test-results.md; push; STOP.

## How to resume

`git log --oneline 65b8bd4..HEAD` shows the steps. Read this file, then continue with "Next". Never re-merge; never
force-push; kill any stale waiter before starting one (`kill-pw.ps1`); restore other folders' PNGs from HEAD after any
evidence run.
