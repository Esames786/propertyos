# Gate E.10 Construction — security and privacy findings

Scope: the construction mock API (`packages/fixtures/src/developer/construction/`), its E.13 providers, the seven
screens, and the shared pieces E.10 touched. Every rule below is enforced on the server (mock API) and only
reflected by the screens.

## Controls implemented

| # | Control | Where | Test | Mutant |
|---|---|---|---|---|
| C1 | Project scope (plan §4.2 order): module/permission at the transport, then the project in the person's grant; construction is site-licensed, so Crescent Bay Plaza, a hidden project and an invented one give the identical 404 | `views.ts` `sees/governs/requireProject` (E.0 `projectGoverned`/`projectVisible`) | A "project scope" (4 tests) | E10-M16 |
| C2 | No id oracle: unknown, hidden, another project's, another organisation's and a colleague's draft ids answer with the same 404 body (correlation id masked) | finders in `views.ts` | A "order of checks", "drafts are their author's", scope tests | E10-M01, E10-M07 |
| C3 | State byte-identical after every refusal (the whole demo store compared) | handlers; `documentsStateForRead` (a read that stores nothing) | every `refusedUnchanged` in A | E10-M25 |
| C4 | Progress from certified milestones only | `rules.ts weightedProgress`, `views.ts progressOf` | A "progress comes from certified milestones only" | E10-M08 |
| C5 | Certification needs an evidence document of the project that the maker (to submit) and the certifier (to certify) can open | `handlers.ts evidenceOf`, certify check | A "certification: evidence …" | E10-M04, E10-M05, E10-M06 |
| C6 | Maker ≠ checker by principal for reports, plan revisions and updates, refused even for a person holding both permissions | `handlers.ts` separation checks | A BOTH_HATS tests (report, revision, update) | E10-M03, E10-M17, E10-M18 |
| C7 | Split permissions: `construction.manage` vs `construction.certify` vs `construction.publication.approve`; nobody holds two sides | `permissions.ts`, `access.ts`, `role-templates.ts`; `foundation.test.ts` E10_PAIRS | A permissions; foundation pairs | — |
| C8 | Nested-history projection: readers get no notes, no values beyond percent/version/reference, no plan reasons, no open revisions, no uncertified figures, no withdrawn content, no evidence document they cannot open; full readers keep the full audit | `views.ts historyFor/planVersionView/planVersionsFor/evidenceView/tombstoneFor`, `records.ts` activity | A "nested-history projection" (`compareProjection`, narrow Nadia and Mehwish vs full Rabia and Kamil; Heights-only reader vs Gardens) | E10-M09…M13, E10-M20 |
| C9 | Bound idempotency (E.0 `idempotency.ts` `replayOf` + `stillAuthorized`, `remember`, `keyReused`) for plan revisions, reports and updates; state-dependent checks after the replay check | handlers | A "bound idempotency" (replay, key reuse by input, target and person, revoked authority before replay) | E10-M14, E10-M15 |
| C10 | E-21 fail-closed: publish refused 409 `publication_not_enabled` after the scope check; nothing writes to the buyer portal; PORTAL-012 unchanged | `handlers.ts publishUpdate`; no portal code path | A E-21 (portal answer byte-identical); E portal check; S | E10-M07 |
| C11 | E-20 fail-closed: certification changes the milestone's certified figure only; finance and the buyer portal byte-identical | handlers (no code path to invoices) | A E-20 | (structural: there is no code path to mutate) |
| C12 | Audience as rules and a count, never a list (no name, unit or party id in the preview) | `audience.ts`, `preview` | A preview; R vectors | E10-M21…M23 |
| C13 | E.13 tasks only to the checker, never the maker (and a certification task only when the evidence is openable) | `records.ts constructionTaskProviders` | A tasks; E journey | E10-M19 |
| C14 | PRJ-008 uses the Projects area's own rule for the project | `handlers.ts overview` | A PRJ-008 | E10-M24 |
| C15 | Practice mode changes nothing | `official()` | A practice | — |

## Findings

| ID | Severity | Finding | Status |
|---|---|---|---|
| F-E10-01 | Low (accessibility, pre-existing) | **PORTAL-012 at 320 px clips its own content.** Measured on the buyer portal itself (`/customer/portal/construction-updates`, resident, 320 px): the title "Construction progress" runs off the screen, milestone names ("Structure", "Final handover") are truncated, and every "Milestone: …" chip is clipped. The office's publication preview reproduces PORTAL-012 exactly, so it shows the same. PORTAL-012 is not changed in this gate (E-21: PORTAL-012 unchanged). The E.10 layout checks set the frame's copy of the portal aside and check everything else; the screenshots show it as buyers see it. | Open: needs a PORTAL-012 fix in its own branch |
| F-E10-02 | Info | **Audience source.** Bookings do not exist yet (E.5), so the audience count uses the buyer portal's verified links in force (the same links PORTAL-012 opens with). Larkspur Heights counts 1 (the demo resident); the transferred Gardens plot and the unverified claim do not count. Co-buyers and cancelled bookings are covered by `publication.vectors.json` only. | By design until E.5 |
| F-E10-03 | Info | **A small count can point at a person.** The preview shows "1 verified buyer would receive it". It names nobody, but in a tower with one buyer the count reveals that one buyer exists. The owner's E-21 review may want a minimum audience before a count is shown. | Owner decision (E-21) |
| F-E10-04 | Info | **Management dashboard and PORTAL-012 figures.** HOME-001 and PORTAL-012 still show the Stage 1 illustrative figures (Larkspur Heights 64 %). The construction area shows certified progress only, which starts at 0 % because nothing is seeded as certified. Reconciling HOME-001 and PORTAL-012 with certified progress waits on E-20/E-21. | Open: owner decisions |
| F-E10-05 | Info | **Evidence documents are linked to the project**, not to the milestone: E.13's `DOCUMENT_LINK_TYPES` has no milestone kind, and its document visibility resolves through the core providers only. The report stores the document id; the document is visible exactly as E.13 decides for the project (`document.view` + the project). Linking documents to construction records would extend E.13's canonical registry (not done). | Noted |
| F-E10-06 | Info | **One open report per milestone and maker** (not per milestone): a 409 "you already have an open report" would otherwise reveal a colleague's private draft. Only one report per milestone can be *submitted* at a time (submitted reports are visible to every full reader, so that 409 names nothing hidden). | By design |
| F-E10-07 | Low (layout, cosmetic) | **The progress ring's caption in Urdu at 320 px with 200 % text.** Found while inspecting the final run's PNGs (`e10-02-overview-prj008-a-200pct-320-ur.png`, CON-001 phone shots likewise): the caption under "10%" ("تصدیق شدہ") wraps, and its second word sits just below the ring. It stays readable, overlaps nothing and is not clipped; the layout checks (no sideways scroll, nothing clipped) pass. Fix: keep the caption on one line (`whitespace-nowrap`) or move it beside the ring. Not changed after the counted final run, so the run stays on the reviewed code. | Open: small follow-up |

No real person, place, payment, bank, settlement, booking, instalment or publication exists or is created.
