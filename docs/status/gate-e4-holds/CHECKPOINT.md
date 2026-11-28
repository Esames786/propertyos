# Gate E.4 holds and reservations: checkpoint

Agent 3, Wave 3. Worktree `D:\laragon2\www\propertyos-e4h`, branch `feature/gate-e4-holds-reservations-claude`,
base `b9fdffa` (tested code head of `integration/e-wave2`). Ports: `E2E_PORT_OFFSET=4000` (9173–9175). Test
output: `test-results-e4h/` (git-ignored).

## How to resume

1. `export PATH=/d/laragon2/bin/nodejs/node-v20.20.1-win-x64:$PATH`; `cd /d/laragon2/www/propertyos-e4h`; `git status`.
2. Read this file, then the newest commit messages (`git log --oneline b9fdffa..`).
3. Continue at "Next" below. Commit at every coherent milestone (explicit paths, labelled).

## Design (settled)

- **One hold store.** `DemoOverlay['holds']` stays the only per-unit hold record. E.4 extends it (labelled
  "Gate E.4 (candidate)" in `demo-store.ts` and `crm-holds.ts`):
  - `holdHistory` (append-only ended holds: released / cancelled by override / expired-and-replaced / converted);
    `release(unitId, end?)` and `hold()` archive instead of deleting or overwriting;
  - hold ids are derived (`hld_<unit>_<n>`, never stored on the active record, so E.0's strict `toEqual` tests stay);
  - `convertedTo` marks a hold made into a reservation: it keeps the unit (no second hold/reservation possible) and
    `releasableBy` refuses it (release goes through cancelling the reservation).
  - `holdViewFor` is unchanged (D-INT-05).
- **Reservations** are their own section (`developer.selling`, `rsv_`), made atomically from the caller's own
  active hold; the reservation keeps the hold's deadline (no extension by conversion; E-11/E-12).
- **Token proof** = an E.13 document linked to the reservation (`resolveCore` also resolves `rsv_` through
  `SELLING_LINKED_PROVIDERS`; `DOCUMENT_LINK_TYPES` unchanged, so DOC-003 still refuses that kind). No E.0 adapter
  to C.2 exists (E-03 deferred), documented. State "Proof received — awaiting bank evidence"; no confirm (E-12).
- **Staff names (D-INT-05)**: on E.4 surfaces only where `holdViewFor` names the holder of the unit's hold in force;
  else "a colleague" / "you".
- **New permissions** (E-07): `unit.hold.override`, `reservation.manage` (module `sales`). **New personas** (E-06):
  `lsp_sales_executive` Areeba Shaikh `usr_lsp_0050` (reservation maker), `lsp_sales_supervisor` Danish Malik
  `usr_lsp_0051` (override). No existing role or persona gains anything.
- **API** (`developer/selling/handlers.ts`): `GET /holds`, `GET /holds/unit-options`, `GET /holds/units/:id`,
  `POST /holds/units/:id/{override-release,extend,reserve}`, `GET /reservations`, `GET /reservations/:id`,
  `POST /reservations/:id/{token-proof,cancel,confirm}`. Placing a hold and releasing one's own reuse E.2's
  `POST /inventory/units/:id/{hold,release}` and `GET …/hold-leads`.

## Done (WIP commit 1, 28 Nov: work-in-progress, labelled)

- Contracts `packages/contracts/src/reservations.ts`; shared blocks in contracts index, permissions, access, persona,
  productivity (record type, task kind `token_proof`, activity group `reservations`).
- Hold-store extension (demo-store.ts, crm-holds.ts); E.13 `documents/handlers.ts` export of its file checks;
  `workspace/records.ts` `resolveCore`; registry PROVIDERS and TYPE_ORDER; tasks; activity; wkit icon;
  RecentActivityPage "a colleague" for a withheld name.
- Fixtures `developer/selling/{state,views,handlers,records}.ts`, test kit, `holds.vectors.json`,
  `reservations.vectors.json`, `holds.vectors.test.ts`, `selling.api.test.ts`: **38/38 pass**.
- Personas, roles, roster pin, PersonaId, maker-checker pairs; shared i18n keys (common, workspace) EN/UR;
  `reservations` namespace EN/UR registered in resources.ts.
- Frontend: `pages/developer/selling/skit.tsx` only (pages not written yet).
- Typecheck was clean before skit.tsx (not re-run since).

## Known failing (to fix next; found by the fixtures/contracts run, 1,390/1,395)

1. `foundation.test.ts` "no existing person gains a Gate E permission": extend its allowed list with the two new
   Gate E.4 permissions only for the two new people (never loosen it for anyone else).
2. `registry.integration.test.ts` pinned handler registry: add SELLING_HANDLERS after E.8 (extend the pin).
3. `crm-pipeline.api.test.ts` lead assignment: the assignee picker now includes Areeba (lead.view + lead.manage);
   check what it pins and extend it, do not loosen it.
4. `workspace.api.test.ts` HOME-005 groups: the activity group list now includes `reservations` for lead readers.
5. `rentals.integration.test.ts` "nothing outside tests writes RentalsState.settled": a source scan; check whether
   it matched new text (likely a timeout under load: rerun alone).

## Next

1. Fix the five above; typecheck; commit "Gate E.4 (WIP 2): backend green".
2. Frontend pages: routes.tsx (selling area), HoldListPage (CRM-015 + CRM-016 route), HoldDrawer, ReservationPages
   (CRM-017/018 + token-proof form), tour.ts (HOLDS-TOUR-001, registered in RootLayout), DEVELOPER_AREAS entry,
   UnitQuickView link to the hold drawer.
3. Register rows (139 / 103 / 120) + `register:sync`.
4. e2e, evidence, smoke specs; mutation checks; full runs on AC under the lock; docs; push; hand-off; STOP.
