# Wave 3 integration: checkpoint

Integration agent (alone this wave). Worktree `D:\laragon2\www\propertyos-int-e-wave3`, branch `integration/e-wave3`
from `integration/e-wave2@65b8bd4` (tested code `b9fdffa` + one docs commit). Ports 9373–9375
(`E2E_PORT_OFFSET=4200`). Test output in `test-results-ew3/` (git-ignored), docs in this folder. Helper scripts in
`test-results-ew3/scratch/` (copied from E.4's set; paths, ports and names changed).

## Done

1. `e6441ef` merge of E.9 `922c1df` (clean). Targeted: typecheck 0; Vitest 143/143 + 213/213; register 139/108/115.
2. `ac86f16` merge of E.10 `a1062e5` (24 files by hand). Targeted: typecheck 0; Vitest 311/311 + 133/133;
   register 139/115/108.
3. `ab7f44e` merge of E.4 holds `61aded5` (24 files by hand). Targeted: typecheck 0; Vitest 434/434 + 139/139;
   register **139/118/105**.

The merge messages list every conflicted file and its resolution. **Checkpoint pushed after step 3: targeted runs
only** (no full Vitest, no browser run yet).

## Next

1. Reconciliation (Issue #35 §2): the canonical-set review, route audit, roster pins, persona-name seam test.
2. The overlapping staff names (rename one pair's display names; ids unchanged).
3. N1, N2, F-E10-07 layout fixes with layout assertions and before/after PNGs.
4. PORTAL_012_320_CLIPPING.md and QUOTATION_COMPATIBILITY.md (docs only).
5. Console-error collector (if the base has none), seam regressions and mutations.
6. Final runs on AC under the lock; reports; push; STOP.

## How to resume

`git log --oneline 65b8bd4..HEAD` shows the steps. Read this file, then continue with "Next". Never re-merge; never
force-push.
