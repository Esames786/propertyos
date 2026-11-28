# Gate E.10 Construction — function matrix

Every function of the seven screens, the endpoint behind it, who may use it, and the tests that cover it.
Personas (all fictional, Larkspur Estates unless noted): Adeel Shafiq `lsp_site_engineer` (maker, Larkspur
Heights only), Rabia Siddiq `lsp_certifying_engineer` (checker: certification and plan revisions), Kamil Hashmi
`lsp_comms_reviewer` (checker: publication review), Nadia Rahman `manager` and Mehwish Kazmi
`lsp_project_manager` (readers: `construction.view` from their starter sets), Hamza Rashid `lsp_sales_manager`
(`project.view` without `construction.view`), Zain Abbasi `cb_manager` (Crescent Bay: Towers licensed, Plaza not).

Test files: API `packages/fixtures/src/developer/construction/construction.api.test.ts` (A), rules and vectors
`construction.test.ts` (R), browser `tests/e2e/e10-construction.spec.ts` (E), Firefox/WebKit
`tests/smoke/e10.smoke.spec.ts` (S), evidence `tests/evidence/gatee10.evidence.spec.ts` (V).

## Screens

| Screen | Route | Target (route + server) | Built here |
|---|---|---|---|
| PRJ-008 Project construction overview | `/backoffice/prj/project-construction-overview?record=<project>` | `projects` + `project.view`; the construction part checks `construction` + `construction.view` for the project's site | live / not in plan / no permission / no plan; links into every construction screen; Project 360 link |
| CON-001 Construction dashboard | `/backoffice/con/construction-dashboard?project=` | `construction` + `construction.view` | KPIs opening filtered records, certified progress ring and milestones, latest approved update, portfolio chart + data table (a list on narrow cards), E-20/E-21 notices, tour |
| CON-002 Milestones | `/backoffice/con/milestones?project=&filter=&tab=&record=` | same | milestones (filter), plan (versions, revision, decision), progress reports, report drawer (evidence, submit, certify, return, withdraw), milestone drawer |
| CON-003 Construction update list | `/backoffice/con/construction-update-list?project=&state=&q=` | same | five states shown apart with counts of visible records; reader view; search |
| CON-004 New update | `/backoffice/con/new-update?project=` / `?record=<update>` | same (+ `construction.manage` for the editor's options) | editor: project, milestone, audience, title, message, library photos, demo uploads; draft / submit |
| CON-005 Customer publication preview | `/backoffice/con/customer-publication-preview?record=<update>` | same | PORTAL-012's own component, audience rules + count, review, withheld publication, history, versions |
| CON-006 Media timeline | `/backoffice/con/media-timeline?project=&show=` | same | photos of approved updates by month, tombstones |

## Functions

| Function | Endpoint | Who | Rules enforced on the server | Tests |
|---|---|---|---|---|
| List construction projects (pickers) | `GET /construction/projects` | `construction.view` | site-licensed projects in the person's grant and the header project | A scope; E scope |
| Dashboard figures | `GET /construction/dashboard?project=` | `construction.view` | figures only over visible records; awaiting/in-review/plan-revision only for full readers; named project out of scope = 404 | A progress; E KPIs, reader |
| PRJ-008 | `GET /construction/overview/:id` | `projects` + `project.view` | the project by the Projects area's rule (404 alike); construction state per site and permission | A PRJ-008; E PRJ-008 |
| Milestones and plan | `GET /construction/projects/:id/milestones` | `construction.view` | certified progress only; open reports and revisions only for full readers (own drafts for their maker); reasons hidden from readers | A projection; E plan, reader |
| Milestone | `GET /construction/milestones/:id` | `construction.view` | id out of scope = 404 | A scope |
| Propose a plan revision | `POST /construction/projects/:id/plan` | `construction.manage` | every milestone once; whole-percent weights summing to 100; valid dates; a change; reason 5–300; one open revision (after the replay check); bound idempotency | A plan; E plan |
| Approve / reject a revision | `POST …/plan/:n/approve|reject` | `construction.certify` | revision visible (404 alike); state; preparer ≠ decider (by principal, also for both-permission holders); reject needs a note | A plan; E plan |
| Withdraw own revision | `POST …/plan/:n/withdraw` | `construction.manage` | own revision only (403 `not_own`) | (UI E plan) |
| Draft a progress report | `POST /construction/milestones/:id/reports` | `construction.manage` | milestone in scope; percent 1–100 above certified; optional evidence = visible doc of the project; one open report per milestone and maker; bound idempotency | A validation, idempotency; E validation |
| Attach evidence | `POST /construction/reports/:id/evidence` | `construction.manage` | own report; draft/returned; document of the project the maker can open (another project's = the problem of one never issued) | A evidence |
| Submit for certification | `POST /construction/reports/:id/submit` | `construction.manage` | own; evidence required; one submitted per milestone; figure still above certified | A evidence; E journey |
| Certify | `POST /construction/reports/:id/certify` | `construction.certify` | report visible (drafts 404 alike); state submitted; certifier ≠ maker/submitter by principal; the certifier must open the evidence; figure still above certified; **E-20: nothing else changes** | A certification, E-20; E journey; S |
| Return | `POST /construction/reports/:id/return` | `construction.certify` | as certify; note 5–300 | A validation |
| Withdraw own report | `POST /construction/reports/:id/withdraw` | `construction.manage` | own; note needed once submitted | A validation |
| Create an update | `POST /construction/updates` | `construction.manage` | project in scope (404 alike); tower and milestone of the project; title 5–90; message 20–600; ≤ 4 media with 5–120 descriptions; library keys only (no people, no real places); bound idempotency | A validation, idempotency; E journey |
| Edit own update | `POST /construction/updates/:id/edit` | `construction.manage` | own; draft/returned; a change; a new version | (E editor) |
| Submit / approve / return / withdraw | `POST /construction/updates/:id/(submit|approve|return|withdraw)` | maker / `construction.publication.approve` | reviewer ≠ author by principal; return needs a note; withdrawal needs a note unless a draft; a reviewer may take down an approved update | A updates; E journey; S |
| **Publish to buyers** | `POST /construction/updates/:id/publish` | `construction.publication.approve` | **refused 409 `publication_not_enabled` (E-21) after the scope check; nothing changes; nothing reaches PORTAL-012** | A E-21; E withheld, portal; S |
| Update list | `GET /construction/updates` | `construction.view` | drafts for their author; in review/returned for full readers; approved and tombstones for everyone | A drafts; E list |
| Update | `GET /construction/updates/:id` | `construction.view` | tombstone for narrow readers (no title, body, media, reason) | A tombstone |
| Publication preview | `GET /construction/updates/:id/preview` | `construction.view` | buyer view from certified data; audience = rules + count (`publicationAudience`), never a list | A preview; R vectors; E preview |
| Media timeline | `GET /construction/media` | `construction.view` | only approved media; tombstone for withdrawn (reason only for full readers) | A tombstone; E journey; S |
| Editor options | `GET /construction/updates/options` | `construction.manage` | projects the maker governs | E reader (403 → "only site engineers") |
| E.13 search, related, favourites, recents | `/workspace/*` via `CONSTRUCTION_RECORD_PROVIDERS` | per record | same visibility as the record endpoints; null for unknown and hidden alike | A projection (search), Heights-only reader |
| E.13 tasks | `/workspace/tasks` | checkers | `certification_review` (never the maker's own; only when the evidence is openable), `plan_review`, `update_review` | A tasks; E journey |
| E.13 activity | `/workspace/activity` | `construction.view` | records the reader may open; values limited to percent, version, reference for readers; notes only for full readers | A projection |
| Evidence upload (E.13) | `POST /documents` (E.13's own) | `document.upload` + project | E.13 rules; demo files only | E journey; S |
| Tour CON-TOUR-001 | (client) | `construction.view` | replayable, never auto-offered | E tour |
