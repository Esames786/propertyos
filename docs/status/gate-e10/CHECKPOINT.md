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
- [x] Mutation run 2 (`mut-e10-b.json`): 5/5. Total 28/28 non-equivalent caught (M16 equivalent). Browser mutants 4/4.
- [x] Targeted: e2e + evidence 24/24, Firefox + WebKit smoke 6/6 (one worker each).
- [x] Pre-final: typecheck 0, lint 0, register 139/107/116, route audit 7/7, normal build 0 test principals, test build.
- [x] Full Vitest under load: 2208/2212; the seam test pinned DEVELOPER_AREAS (extended, 13a4356); the three known
  timeout-prone suites passed alone (community 61, finance.api 17, rentals.integration 4).
- [x] Final head 68a3d3c (key renewal cleanup): typecheck 0, lint 0, normal build 0 test principals, test build;
  targeted re-check 3/3.
- [x] Final under the lock. 28 Nov 22:43Z attempt NOT COUNTED (the laptop slept 22:45Z–09:10Z and the run resumed on
  battery; the coordinator stopped it). 29 Nov: final.sh re-checks AC before each step, watches AC during each step
  and refuses a step that spans a standby (rules b, c); ONE waiter (`wait-final.sh`, pid file) armed 09:18Z; it
  waited on battery until the laptop died (12:20Z), resumed on AC 16:04Z and took the lock 16:04:59Z.
  **Chromium 907/907 (1 h 16 min), FF+WK smoke 110/110, C.2 videos 2/2, identity ×10 10/10, s2a WebKit ×20 14/20
  (known signature), axe 0 in 2,055 scans; AC throughout, standby 0 in every step.** Lock released 17:36:52Z.
- [x] Typecheck 0, lint 0, register 139/107/116 re-run at 2d09c1f after the run. Full Vitest 2,212/2,213 in the run
  (one load timeout) and 2,210/2,213 after it (three load timeouts, overlapping E.4's run: not quiet).
- [x] 100 PNGs inspected; widths OK; F-E10-07 (cosmetic ring caption, UR 320 px at 200 %) recorded.
- [x] Quiet full Vitest under the lock (19:05–19:07Z, after E.4): 2,212/2,213, the one failure the known
  `rentals.integration.test.ts:53` load timeout (4/4 alone; recorded since gate E.1; E.10 is 2–4 % of its scan).
- [x] Pushed; hand-off given; STOPPED for GPT review.

## Next

Nothing until the GPT review. Follow-ups if asked: F-E10-07 (ring caption `whitespace-nowrap`).

## Commits

| SHA | What | Tests |
|---|---|---|
| e5e3f5f | Milestone 1: contracts, permissions, personas, fixtures, mock API, E.13 wiring | typecheck; Vitest targeted |
| a6221f3 | WIP milestone 2: shared PORTAL-012 view, tour, nav, routes, kit (did not compile yet) | none |
| e3fded8 | Milestone 3: the seven screens and the namespace | typecheck, lint |
| d2c974d | Register adoption (139 / 107 / 116) | register:sync |
| 18cc99b | WIP: browser specs | first targeted run |
| f4c0f28 | Layout and dark-mode fixes; stronger tests; docs drafts | Vitest 41/41; mutation run 1 |
| cceb3c1, f1417cc | Buyer frame full width; title hyphenation; test-results draft | targeted 24/24 + 6/6; mutations |
| 13a4356 | Wave 2 seam test extended for the construction area | Vitest seam 13/13 |
| 68a3d3c | Milestone drawers renew their idempotency key after a reused-key refusal (final code head) | typecheck, lint, builds |
| 424e736, 12f1b94, 2d09c1f | Evidence PNGs (targeted run), checkpoint, browser mutants (docs only) | — |
| next commit | Final run results, the final run's 100 PNGs, F-E10-07 (docs only) | final run |
