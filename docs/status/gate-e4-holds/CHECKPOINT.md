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

## Done (local commits f359cef, 42298dd, d1bcafe, cf11f69 and later; all labelled WIP until the final checkpoint)

- Backend: contracts, the hold-store extension, the selling API, E.13 provider/task/activity, personas and roles.
- Frontend: hold list (CRM-015), hold unit drawer (CRM-016), reservation list (CRM-017) and workspace (CRM-018),
  token-proof form, tour HOLDS-TOUR-001, UnitQuickView link, `selling` area registered.
- Register 139 / 103 / 120.
- Tests: selling Vitest 39/39; existing pins extended (never loosened); e2e e4h-holds 12/12 (1 worker);
  evidence gatee4h (1 worker); smoke e4h (FF + WK, 1 worker).
- Docs: QUOTATION_INTERFACE, SECURITY_FINDINGS, FUNCTION_MATRIX, MANUAL_VERIFICATION, GATE_E4_HOLDS_REPORT (draft).
- Scripts: test-results-e4h/scratch (env, build, preview, serve-check, stop-previews, power, lock-power, final).
- Mutations: test-results-e4h/mut/e4h.json (35 Vitest mutants) + mutate.cjs.

## State (28 Nov, ~19:40Z)

- Candidate code head **35caba9** (typecheck, lint clean; normal build 0 test-principal hits).
- Vitest mutations 34/35 caught (I01 equivalent). Full Vitest 2,212/2,213 under load (finance.api timeout; alone 17/17).
- Final complete run started 19:32Z under the lock (`test-results-e4h/final-run.log`, `final-e2e.log`; 900 Chromium
  tests), then the C.2 videos, the evidence restore, Firefox + WebKit smoke, the two intermittents.

## Next

1. When FINAL-DONE: read final-e2e.json / final-smoke.json (axe-count.cjs for axe), fill test-results.md.
2. Browser mutants (`node test-results-e4h/mut/bmut.cjs test-results-e4h/mut/e4h-browser.json test-results-e4h/mut/e4h-browser.out.json`, 1 worker).
3. A third full Vitest if the machine is quieter.
4. Commit docs + screenshots (only gate-e4-holds); push without force; `git ls-remote origin feature/gate-e4-holds-reservations-claude`.
5. Stop previews; hand-off; STOP.
