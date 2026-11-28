# Gate E.10 Construction — checkpoint

Agent 1 of Wave 3. Worktree `D:\laragon2\www\propertyos-e10`, branch `feature/gate-e10-construction-claude`,
base `b9fdffa` (tested code head of `integration/e-wave2`). Ports 8773–8775 (`E2E_PORT_OFFSET=3600`).

## How to resume

1. `export PATH=/d/laragon2/bin/nodejs/node-v20.20.1-win-x64:$PATH`; `cd /d/laragon2/www/propertyos-e10`.
2. `git log --oneline b9fdffa..HEAD` and `git status --short` show what is committed and what is not.
3. Read "Done" and "Next" below; continue with the first unchecked item.
4. Helper scripts (paths and ports adapted): `test-results-e10/scratch/` (env.sh, build.sh, preview.sh,
   final.sh, power.ps1, lock-power.sh, kill-pw.ps1, png-widths.cjs, axe-count.cjs, mut-check.cjs,
   mutate.cjs, register-count.cjs, route-audit.cjs, serve-check.sh, stop-previews.ps1). `test-results-e10/`
   is git-ignored.

## Design (fixed)

- Contracts `packages/contracts/src/construction.ts`; fixtures `packages/fixtures/src/developer/construction/`
  (state, rules, audience, views, handlers, records); pages `apps/backoffice/src/pages/developer/construction/`;
  i18n namespace `construction`.
- Permissions (new, gate block, all → `construction`): `construction.manage` (maker), `construction.certify`
  (plan revisions + progress certification), `construction.publication.approve` (update review). Reused:
  `construction.view`, `project.view` (PRJ-008), `document.view`/`document.upload` (evidence).
- Personas (new, Larkspur): `lsp_site_engineer` usr_lsp_0030 Adeel Shafiq (Heights only, maker),
  `lsp_certifying_engineer` usr_lsp_0031 Rabia Siddiq (checker), `lsp_comms_reviewer` usr_lsp_0032 Kamil
  Hashmi (checker). No grant to any existing role or person.
- Record prefixes: `cms_` milestone, `cmc_` progress report / certification, `cup_` update, `cmd_` media.
- Fail-closed: E-21 publish → 409 `publication_not_enabled` after the scope checks; E-20 certification
  touches nothing but the milestone's certified figure. Nothing seeded as certified or approved.
- Evidence: an E.13 document linked to the project (demo upload through `POST /documents`), checked with
  E.13's `visibleDoc` over a non-storing read (`documentsStateForRead`, a labelled extension of
  `documents/state.ts`).

## Done

- [x] Contracts, permissions + module map, personas/roles (+ pinned roster, foundation pairs), common role labels.
- [x] E.13 contract lists extended (record types, task kinds, activity group).
- [x] Fixtures: state (seed), rules, audience (pure), views (scope + projection), handlers; registered in
  `DEVELOPER_AREA_HANDLERS`.
- [x] E.13 providers/tasks/activity (`records.ts`) + registry, TYPE_ORDER, wkit icons, workspace/nav labels.
- [x] Vitest: construction.api.test.ts + construction.test.ts (41/41), publication.vectors.json.
- [x] (WIP, does not compile yet) PORTAL-012 body extracted to `packages/ui/src/portal/construction.tsx`
  (customer-web page uses it; `shared.tsx` re-exports MilestoneList/Section); tour CON-TOUR-001; nav item;
  routes registered; ckit.tsx + routes.tsx. The seven pages and the `construction` namespace are next.

## Next

- [ ] Pages: ProjectOverviewPage, DashboardPage, MilestonesPage, UpdatesPage, UpdateEditorPage, PreviewPage,
  MediaTimelinePage; Project 360 link (delimited block).
- [ ] i18n `construction` namespace EN/UR + resources.ts block; typecheck + lint clean.
- [ ] Register rows → PARTIAL, `npm run register:sync` (139 / 107 / 116).
- [ ] E2E, evidence, smoke specs; mutation checks; final complete run on AC under the lock; docs; push.

## Commits

| SHA | What | Tests |
|---|---|---|
| e5e3f5f | Milestone 1: contracts, permissions, personas, fixtures, mock API, E.13 wiring | typecheck; Vitest targeted (construction 41/41, foundation, role-templates, registry) |
| (next) | WIP milestone 2: shared PORTAL-012 view, tour, nav, routes, ckit (does not compile yet) | none |
