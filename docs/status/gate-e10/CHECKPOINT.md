# Gate E.10 Construction — checkpoint

Agent 1 of Wave 3. Worktree `D:\laragon2\www\propertyos-e10`, branch `feature/gate-e10-construction-claude`,
base `b9fdffa` (tested code head of `integration/e-wave2`). Ports 8773–8775 (`E2E_PORT_OFFSET=3600`).

## How to resume

1. `export PATH=/d/laragon2/bin/nodejs/node-v20.20.1-win-x64:$PATH`; `cd /d/laragon2/www/propertyos-e10`.
2. `git log --oneline b9fdffa..HEAD` and `git status --short` show what is committed and what is not.
3. Never build while `test-results-e10/scratch/mutate.cjs` runs (it edits sources) and never build while the
   previews run (Windows locks `dist`): stop them with `stop-previews.ps1` first.
4. Helper scripts (adapted paths and ports) are in `test-results-e10/scratch/` (git-ignored): env.sh, build.sh
   (normal | test), preview.sh, serve-check.sh, final.sh (+ lock-power.sh; Wave 2 evidence set + gatee10),
   power.ps1, kill-pw.ps1, stop-previews.ps1, mutate.cjs with `mut-e10.json` and `mut-e10-b.json`.

## Done

- [x] Contracts, permissions + module map, personas/roles (+ pinned roster, foundation pairs), labels.
- [x] Fixtures and mock API (state, rules, audience, views, handlers), E.13 providers/tasks/activity.
- [x] Vitest: `construction.api.test.ts` + `construction.test.ts` (41/41), `publication.vectors.json`.
- [x] Shared PORTAL-012 body in `packages/ui/src/portal/construction.tsx` (customer-web uses it).
- [x] Seven screens, routes, nav item, tour CON-TOUR-001, Project 360 link, namespace `construction` (EN/UR).
- [x] Register: seven rows PARTIAL, `register:sync` = 139 / 107 / 116.
- [x] Browser specs: e2e (18), evidence, Firefox/WebKit smoke (3).
- [x] Layout fixes for 320 px / 200 % and dark mode (commit f4c0f28).
- [x] Vitest mutation run 1: 23/27 (M06, M10, M11 answered by stronger tests; M16 equivalent).
- [ ] Mutation run 2 (`mut-e10-b.json`): in progress.
- [ ] Targeted e2e re-run after the fixes: in progress.

## Next

1. Browser mutants (rebuild per mutant): publish button enabled, KPI without link, Project 360 link for everyone.
2. Final checkpoint on AC under the lock: typecheck, lint, full Vitest, normal build + `check-test-principals`,
   `final.sh` (complete Chromium + evidence, FF/WK smoke, intermittent repeats), restore other gates' PNGs,
   inspect E.10 PNGs (`png-widths.cjs`), axe counts (`axe-count.cjs`).
3. test-results.md; finish the report; commit; push (no force); `git ls-remote`; hand-off; STOP.

## Commits

| SHA | What | Tests |
|---|---|---|
| e5e3f5f | Milestone 1: contracts, permissions, personas, fixtures, mock API, E.13 wiring | typecheck; Vitest targeted |
| a6221f3 | WIP milestone 2: shared PORTAL-012 view, tour, nav, routes, kit (did not compile yet) | none |
| e3fded8 | Milestone 3: the seven screens and the namespace | typecheck, lint |
| d2c974d | Register adoption (139 / 107 / 116) | register:sync |
| 18cc99b | WIP: browser specs | first targeted run |
| f4c0f28 | Layout and dark-mode fixes; stronger tests; docs drafts | Vitest 41/41; mutation run 1 |
