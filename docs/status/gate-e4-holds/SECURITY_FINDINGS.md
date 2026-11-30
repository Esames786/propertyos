# Gate E.4 holds and reservations: security findings and decisions

Agent 3, Wave 3. Branch `feature/gate-e4-holds-reservations-claude` (base `b9fdffa`). Every rule below is enforced in
the mock API (the server) and mirrored on the screens; every refusal leaves the store byte-identical (tested).

## 1. Rules enforced (and where they are tested)

| # | Rule | Where | Tests |
|---|---|---|---|
| S1 | **One hold store.** Holds stay `DemoOverlay['holds']`; E.4 adds history, a derived id and a "converted" marker to that store. No second hold store. | `demo-store.ts`, `crm-holds.ts` (Gate E.4 blocks) | `holds.vectors.test.ts`, `selling.api.test.ts` "keeps its history"; all E.0/E.2 hold suites unchanged and green |
| S2 | **One active hold or reservation per unit.** A converted hold keeps the unit, so E.0's and E.2's hold endpoints refuse it ("unit unavailable", the same answer as any unavailable unit). | `crm-holds.ts` (unchanged `holdActive`), selling `reserve` | journey: E.0 and E.2 holds on a reserved unit refused, store unchanged |
| S3 | **Nobody releases a converted hold** (it ends with its reservation). | `crm-holds.ts` `releasableBy` (+1 line) | journey: E.0 and E.2 release refused 404, unchanged |
| S4 | **Concurrent holds: one wins**, the other gets the unavailable answer. | E.2's endpoint (unchanged) | `holds.vectors.json` concurrency |
| S5 | **Expiry at the fixture clock**: an expired hold is never shown as held; reading never deletes it; a new hold archives it as `expired`. | `holdActive`, `holdStateAt`, `DemoPartition.hold` | vectors expiry (47:59:59.999 active, 48:00 expired), e2e expiry |
| S6 | **Release by the holder only**; anyone else gets the 404 of a unit with no hold (holder never named). | E.2's endpoint (unchanged) | vectors release |
| S7 | **Override (E-11)**: `unit.hold.override` (held by no existing role), a 10–300 character reason, never one's own hold (403, compared by principal), never a converted hold (404). | selling `overrideRelease` | vectors override, `BOTH_SIDES` test principal, converted-hold test |
| S8 | **Extension not enabled (E-11)**: 409 `extension_not_enabled` after the scope and state checks; the UI shows the control disabled with "Not enabled — owner decision E-11 pending". | selling `extendHold` | vectors extension, e2e |
| S9 | **Conversion**: only the holder, for a lead they may see, still open, with the hold id they saw (409 `hold_changed`); the reservation keeps the hold's deadline. | selling `reserve` | "a non-holder, a hidden lead, a stale hold id and a closed lead" |
| S10 | **Never confirmed (E-12)**: confirm is always 409 `confirmation_not_available`; no state, label or history line says paid, received (except the mandated "Proof received — awaiting bank evidence"), confirmed or booked. | selling `confirmReservation`; `reservations.json` | `reservations.vectors.json` (words, flow, expiry flow), e2e text scan |
| S11 | **Token proof**: amount above zero and ≤ the unit's list price, date not in the future, bank reference pattern, E.13's own file checks and storage budget; one proof per reservation. Stored as an E.13 document linked to the reservation; nothing enters C.2's settlement path (no E.0 adapter exists, E-03). | selling `tokenProof`, E.13 `checkDocumentFile`/`checkDocumentBudget` | validation test, flow |
| S12 | **Assigned-lead privacy (F-GPT-W1-01)**: every lead id, reference and name goes through `leadOpenTo`; a hidden lead is never searchable on the hold list; a reservation is visible only with its lead. | selling `views.ts` `leadFor`, `reservationVisible` | narrow/full reader test (Bilal, Nadia, Danish, Haroon vs Hamza), reassignment, search |
| S13 | **Holder identity (D-INT-05, open)**: another person's name appears only where `holdViewFor` names the holder of the unit's hold in force; ended holds and their events name nobody but "you". No holder filter or sort ("My holds" only). | `namesShown`, `actor` | override test (names stop when the hold ends), "no grouping or filtering by another person" |
| S14 | **No id oracle (§4.3)**: unknown, hidden, another project's and another organisation's units and reservations answer with the identical 404 body. | `scopedUnit`, `scopedReservation` | "unknown and hidden ids answer alike", cross-project |
| S15 | **Revocation** applies on the next request (permission removed: 403 by the transport; scope narrowed: 404). | per-request scope | "reassignment and revocation" |
| S16 | **Bound idempotency** (E.0 `idempotency.ts`): replay only the identical request by the same person on the same target, after re-checking authority; any other reuse is 409 `idempotency_key_reused`; no `key → id` map. | selling handlers | "bound idempotency" (reserve, token proof, cancel, override) |
| S17 | **Nested-history projection (§4.4)**: hold events keep action and time; lead, reason and reservation only for readers who may see them; reservation history names per S13; activity entries per reservation visibility. | `eventsOfUnit`, `reservationDetail`, `SELLING_ACTIVITY_SOURCE` | narrow/full JSON scan of `/holds`, `/holds/units/:id`, `/reservations`, `/workspace/{search,activity,queue}` |
| S18 | **Maker/checker split**: no holder of `unit.hold` holds `unit.hold.override`; no holder of `reservation.manage` holds `finance.evidence.review`. | `role-templates.ts` | `foundation.test.ts` pairs + "only the two new people hold the new permissions" |
| S19 | **Practice mode** changes nothing (403 `training_not_supported`). | `official()` | practice-mode test |

## 2. Findings during the build (fixed)

| # | Finding | Fix |
|---|---|---|
| E4-F1 | E.0's strict test (`crm-gate-e0-validation.test.ts:228`) pins the exact stored hold, so storing a hold id would have broken an accepted assertion. | Hold ids are derived (`hld_<unit>_<n>`, n = ended holds of the unit + 1), never stored on the hold in force. |
| E4-F2 | E.0's legacy release (`crm-handlers.ts`) checks `releasableBy` directly, not `mayRelease`: a converted hold could have been released there, orphaning its reservation. | `releasableBy` refuses a converted hold (one canonical line), covering E.0's release, E.2's release and `holdViewFor`'s `releasable`. |
| E4-F3 | E.13's generic upload (`POST /documents`) would accept any record its resolver knows. | `DOCUMENT_LINK_TYPES` is unchanged, so DOC-003 still refuses a reservation (422) and new versions are refused (403); only the token-proof endpoint writes such a document. Test: "DOC-003's generic upload still refuses a reservation". |
| E4-F4 | E.13's recent-activity row showed an empty name when a name is withheld. | "A colleague" (`workspace:hub.activity.colleague`, EN/UR). |
| E4-F5 | 320 px / 200 % text: decision codes ("E-11", "INV-002") and "48-hour" broke at their hyphen; an Urdu countdown date ran off screen. | Codes kept whole with E.8's `unbroken` convention; countdown dates may wrap between words. e2e 320 px tests. |

## 3. Open, for GPT and the owner (fail-closed defaults kept)

| # | Item | Default applied |
|---|---|---|
| E-11 | Hold policy | 48 h illustrative; no extension (refused); override with a reason by a new permission held by no existing role |
| E-12 | Reservation confirmation | Never confirmed; proof awaits bank evidence; the reservation keeps the hold's deadline (no reservation period invented) |
| E-06 | New people | Areeba Shaikh (`lsp_sales_executive`, `usr_lsp_0050`), Danish Malik (`lsp_sales_supervisor`, `usr_lsp_0051`); no existing role or person gains anything |
| E-07 | New permissions | `unit.hold.override`, `reservation.manage` (module `sales`) |
| D-INT-05 | Holder identity | Unchanged `holdViewFor`; E.4 names follow it; ended holds name nobody |
| E-05 / D-INT-03 | Project + assigned | E.4 surfaces use the record rule (`leadOpenTo`); the legacy CRM routes are unchanged |
| E-03 | Money-engine adapter | None exists: the token proof stops at "awaiting bank evidence" (E.6 builds verification) |
| Note | Reservation history names | Staff names in a reservation's history follow D-INT-05's rule (shown only while its hold is in force); GPT may prefer full audit names for lead-visible readers |
| Note | Seed-held units and the dashboard | HOME-001's Action Centre shows seed-held units with illustrative hours; the hold list says "no hold record or expiry" for them (the dashboard is not changed here) |
| Note | E.13 hold-expiry task | Unchanged: it also lists a converted hold (same deadline) and lapsed holds (pre-existing) |
