# Gate E.10 Construction — report (candidate, Wave 3)

Agent 1 of Wave 3. Worktree `D:\laragon2\www\propertyos-e10`, branch `feature/gate-e10-construction-claude`, from
`b9fdffa` (the tested code head of `integration/e-wave2`). Owner directive (19 Nov 2026): "Implement all 7 screens:
PRJ-008 and CON-001 through CON-006 … Enforce project scope, certification evidence and maker-checker separation. Do
not activate customer publication or construction-linked payment demands without approved policies."

**Status:** candidate pushed for GPT review. All seven screens are PARTIAL (nothing is BUILT); register
**139 / 107 / 116**. No owner policy is activated: publication to buyers (E-21) and construction-linked
instalments (E-20) stay off and say so. No existing role or person gained anything.

Results: see [test-results.md](test-results.md). Functions: [FUNCTION_MATRIX.md](FUNCTION_MATRIX.md). Security:
[SECURITY_FINDINGS.md](SECURITY_FINDINGS.md). Manual checks: [MANUAL_VERIFICATION.md](MANUAL_VERIFICATION.md).
Resume notes: [CHECKPOINT.md](CHECKPOINT.md). Screenshots: `screenshots/`.

## 1. What was built

| Screen | Route | What it does |
|---|---|---|
| PRJ-008 Project construction overview | `prj/project-construction-overview?record=` | the Projects area's view of one project's construction: certified progress, milestones, links; "not in your plan" (Crescent Bay Plaza), "not part of your role", "no plan yet"; Project 360 links to it |
| CON-001 Construction dashboard | `con/construction-dashboard?project=` | one project at a time; six KPIs, each opening filtered records and counted over visible records only; certified progress ring; latest approved update; portfolio chart with a data table (a list on narrow cards); E-20/E-21 notices; tour CON-TOUR-001 |
| CON-002 Milestones | `con/milestones` | milestones (filters), the versioned plan (baseline, revisions, approval by a second person), progress reports (draft → submitted with evidence → certified or returned), evidence through E.13 documents |
| CON-003 Construction update list | `con/construction-update-list` | draft / in review / approved for publication / returned / withdrawn, each apart, with counts of what the reader may see |
| CON-004 New update | `con/new-update` | the editor: project, milestone, audience (project or one tower), title, message, up to 4 photos (fictional library images or demo uploads); draft or submit; inline validation |
| CON-005 Customer publication preview | `con/customer-publication-preview?record=` | the update's record page: the buyer portal's own PORTAL-012 component, the audience as rules and a count, the review (approve / return / withdraw), "Publish to buyers" withheld (E-21) |
| CON-006 Media timeline | `con/media-timeline` | photos of approved updates by month; tombstones for withdrawals |

## 2. Rules enforced on the server

- **Project scope (plan §4.2):** transport (module, permission, suspension) → the project in the person's grant
  (construction is site-licensed) → state → ids (out of scope = never issued, identical 404) → maker ≠ checker →
  validation (all problems at once) → bound replay → state that depends on other records → mutate, audit. A refusal
  leaves the whole demo store byte-identical.
- **Progress comes from certified milestones only** (the plan's weighted sum of certified percents, integers).
- **Certification:** an E.13 evidence document of the project that the maker can open (to submit) and the
  certifier can open (to certify); certifier ≠ maker/submitter by principal, refused even for a person holding both
  permissions; split permissions.
- **Nested-history projection:** narrow readers (`construction.view` only) vs full readers (maker or checker of the
  project) for plan versions, report history, update history and versions, activity, search and the media
  timeline (`compareProjection`).
- **Bound idempotency:** E.0's `idempotency.ts` (`replayOf` + `stillAuthorized`, `remember`, `keyReused`) for plan
  revisions, reports and updates.
- **E-21 (fail-closed):** draft → review → approved for publication by a second person, withdrawal with a tombstone;
  `POST …/publish` answers 409 `publication_not_enabled` after the scope check and changes nothing; nothing reaches
  customer-web or PORTAL-012; the preview shows audience rules and a count (`publication.vectors.json`).
- **E-20 (fail-closed):** certification creates or changes no instalment, demand, invoice or due date (finance and
  portal answers byte-identical in the API test); the UI says so where a construction-linked payment would appear.
- **E.13:** search, related records, favourites, recents, tasks (`certification_review`, `plan_review`,
  `update_review`: the checker's, never the maker's) and projected activity through PROVIDERS, `tasks.ts`
  AREA_PROVIDERS and `activity.ts` SOURCES.

## 3. People, permissions and owner decisions

| New permission (gate block, → `construction`) | Meaning | Held by (new, fictional, Larkspur) |
|---|---|---|
| `construction.manage` | maker: plan revisions, progress reports, updates | Adeel Shafiq `lsp_site_engineer` `usr_lsp_0030` (Larkspur Heights only), role `site_engineer` |
| `construction.certify` | checker: approve plan revisions, certify reports | Rabia Siddiq `lsp_certifying_engineer` `usr_lsp_0031`, role `certifying_engineer` |
| `construction.publication.approve` | checker: approve updates for publication, return, take down | Kamil Hashmi `lsp_comms_reviewer` `usr_lsp_0032`, role `communications_reviewer` |

Each role also holds `project.context.use`, `project.view`, `construction.view` and `document.view` (the site
engineer also `document.upload`, for evidence). No starter set and no existing role or person changed; the roster
pin (`role-templates.test.ts`) and the "nobody holds both sides" check (`foundation.test.ts`, E10_PAIRS) are
extended. The menu item *Construction* is offered to holders of the new permissions only.

**Owner decisions (none activated):**
- **E-06 / E-07 (provisional):** the three people, their roles and the three permission names above.
- **E-20:** construction-linked instalments stay off; certification changes nothing in finance.
- **E-21:** publication stays off; the proposed audience rule is modelled (verified buyers in force, tower-scoped,
  co-buyers included, cancelled and transferred-out excluded) and counted from verified portal links until E.5.
  F-E10-03: a count of one can point at a person; the owner may want a minimum.
- **E-27:** no thresholds are invented; every approvable item needs a second person.
- **Edition licensing:** DEV edition only (`DevScreen` default), as E.8.

## 4. Shared-file hunks (each in a `Gate E.10 (candidate)` block, after E.8's)

See the hand-off for the full list with line context; summary:
`contracts/src/{permissions,access,index,persona,productivity}.ts`; `fixtures/src/{people,role-templates,role-templates.test}.ts`;
`fixtures/src/developer/{handlers,foundation.test,registry.integration.test}.ts`;
`fixtures/src/developer/workspace/{registry,tasks,activity}.ts`; `fixtures/src/developer/documents/state.ts`
(`documentsStateForRead`, a labelled extension); `i18n/src/resources.ts`; `i18n/locales/*/{common,nav,workspace}.json`
(keys appended); `ui/src/index.ts`, `ui/src/onboarding/index.ts`, `ui/src/workspace/tenantWorkspace.ts`;
`backoffice/src/prototype/{routes.developer,RootLayout}.tsx`; `backoffice/src/pages/developer/workspace/wkit.tsx`;
`backoffice/src/pages/developer/projects/Project360Page.tsx`; `tests/support/fixtures.ts`; the register CSV and
generated file (seven rows). Customer-web: `pages/portal/ConstructionPage.tsx` renders the extracted
`PortalConstructionView`; `shared.tsx` re-exports `MilestoneList` and `Section` from `packages/ui`.

## 5. Deviations and notes

- **Project 360 is PRJ-002** (the brief said PRJ-003, which is Project setup). The contextual link is on PRJ-002;
  its server-side Construction tab still says "planned · E.10" because changing it would change an accepted E.2
  assertion; completing the 360 tabs is E.13b.
- **PRJ-008's permission is the register's `project.view`** (not E.2's `project.view or unit.view`): Nadia gets the
  access outcome there and reaches construction from CON-001.
- **Nothing is seeded as certified or approved** (as E.8): certified progress starts at 0 % everywhere, while
  HOME-001 and PORTAL-012 keep their Stage 1 illustrative 64 % (F-E10-04).
- **Evidence documents link to the project** (E.13 has no milestone link type; F-E10-05).
- **PORTAL-012 itself clips at 320 px** (F-E10-01); the preview reproduces it and the layout checks set that copy
  aside, documented in the spec.
- **Library photos:** the six fictional images without people or real places (the city window view is left out).
- **Evidence in the screenshots:** the evidence spec attaches the first Larkspur Heights document it finds ("Land
  registry extract (Demo)") to the Foundation report. Any document of the project that both people can open meets
  the rule; the pairing only looks odd in the demo.
- **F-E10-07 (cosmetic):** the progress ring's Urdu caption wraps below the ring at 320 px with 200 % text; found in
  the final PNGs, left as a small follow-up so the counted run stays on the reviewed code.

## 6. Tests (details in test-results.md)

- **Vitest:** `construction.api.test.ts` (31 tests: permissions, scope and no oracle, certified progress, E-20,
  certification evidence and maker ≠ checker, plan revisions, updates and E-21, preview and audience, bound
  idempotency, narrow-vs-full projection, PRJ-008, E.13 tasks) and `construction.test.ts` (10: publication vectors,
  progress arithmetic); seams extended in `foundation.test.ts`, `role-templates.test.ts`,
  `registry.integration.test.ts`, `wave2-seams.test.ts`.
- **Browser:** `tests/e2e/e10-construction.spec.ts` (18: the certification journey, validation, the plan, the
  update journey with withheld publication and tombstone, the reader's view, PORTAL-012 unchanged, scope and
  access outcomes, menu and KPI links, the tour, axe at 1440/390 px in EN and UR, 320 px at 200 % in EN and UR,
  dark mode, keyboard walk); `tests/smoke/e10.smoke.spec.ts` (3, Firefox and WebKit);
  `tests/evidence/gatee10.evidence.spec.ts` (6, 100 viewport PNGs).
- **Mutations:** Vitest 28/28 non-equivalent caught (one equivalent, replaced); browser 4/4.
- **Final checkpoint (29 Nov, on AC, one lock, standby 0 in every step):** complete Chromium **907/907** (all e2e +
  the Wave 2 evidence set + gatee10, 3 workers, retries off, 1 h 16 min); Firefox + WebKit smoke **110/110**; C.2
  videos 2/2; axe 0 violations in 2,055 scans; typecheck 0, lint 0, register 139/107/116, normal build 0 test
  principals. Full Vitest 2,212/2,213 in the run and again quiet under the lock: the one failure is the 5 s timeout
  of the existing Rentals source-scan test (`rentals.integration.test.ts:53`, 4/4 alone, recorded since gate E.1;
  E.10's files are 2–4 % of its scan). Known
  intermittents: identity ×10 10/10; WebKit s2a ×20 14/20 (its documented WebKit-under-load signature; E.10 does not
  touch that path).

## 7. Integration readiness

- Every shared-file change is a `Gate E.10 (candidate)` block appended after E.8's (or keys appended at the end of
  a JSON object); five one-line lists were extended in place (TASK_KINDS, ACTIVITY_GROUPS, PROVIDERS, TYPE_ORDER,
  the RootLayout tour list) and are marked inline. Reserved names only: area `construction`, namespace
  `construction`, `developer/construction/`, `contracts/src/construction.ts`, `usr_lsp_0030`–`0032`, prefixes
  `cms_ cmc_ cup_ cmd_` (registry test: one provider per prefix; `cmd_` has none).
- Expected conflicts at the combination with E.9 and E.4-holds: the same gate-block positions (after E.8's) in
  `permissions.ts`, `access.ts`, `index.ts`, `handlers.ts`, `routes.developer.tsx`, `resources.ts`,
  `role-templates.ts` and its test, `people.ts`, `persona.ts`, `fixtures.ts`, `registry.ts`, `tasks.ts`,
  `activity.ts`, `productivity.ts`, `wkit.tsx`, `tenantWorkspace.ts`, the JSON label files, the register CSV and
  `register.generated.ts` (rows disjoint), `wave2-seams.test.ts` and `registry.integration.test.ts` (pinned
  lists). Each is "keep both blocks"; the pinned lists take every area in order.
- Not touched: `dev-screen.tsx`, the base's roles and permissions, other agents' worktrees, GPT's branches,
  `main`, the VPS.
