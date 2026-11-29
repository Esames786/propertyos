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
- Tests: selling Vitest 41/41; existing pins extended (never loosened); e2e e4h-holds 14/14 (1 worker);
  evidence gatee4h (1 worker); smoke e4h (FF + WK, 1 worker).
- Docs: QUOTATION_INTERFACE, SECURITY_FINDINGS, FUNCTION_MATRIX, MANUAL_VERIFICATION, GATE_E4_HOLDS_REPORT (draft).
- Scripts: test-results-e4h/scratch (env, build, preview, serve-check, stop-previews, power, lock-power, final).
- Mutations: test-results-e4h/mut/e4h.json (35 Vitest mutants) + mutate.cjs.

## State (28 Nov, ~21:45Z)

- Pushed **c0f22ed** (labelled backup; final code head **e71389e**).
- Run 1 (35caba9): Chromium 900/900, axe 2,029 scans / 0 violations, C.2 videos 2/2, smoke 110/110, intermittents
  10/10 and 20/20. Mutations: Vitest 34/35 (I01 equivalent), browser 3/3.
- After run 1: Urdu word order fix + light-mode axe test (e71389e); targeted E.4 e2e + evidence 19/19 on its build.
- Full Vitest 2,212/2,213 three times, each time a different known load-sensitive suite timing out under another
  agent's browser run (finance.api, community), each passing alone.
- Run 2 on e71389e waits for the shared lock (`TAG=final2 sh test-results-e4h/scratch/final-wait.sh`, logs
  `test-results-e4h/final2-*`).

## 29 Nov (~09:20Z)

- The laptop was in Modern Standby from about 22:45Z (28 Nov) to 09:10Z; run 2 never started (lock held by E.10, then
  battery). No browser run spans the standby.
- `final.sh` now re-checks AC immediately before each step (Chromium, C.2 videos, smoke, repeats) and records any
  Kernel-Power standby event during a step (`standby-since.ps1`; such a step is "NOT COUNTED"). One waiter only
  (`TAG=final2 sh test-results-e4h/scratch/final-wait.sh`), re-armed at 09:18Z; it waits for AC.

- The battery ran out: the laptop slept from 12:21:59Z to 16:04:50Z (woke on mains). Every waiter attempt in that
  window ended with exit 4 (on battery, nothing started, no lock taken), so no step overlaps it and nothing is
  discarded. At 16:05:54Z the attempt got exit 2 (E.10's final run holds the lock from 16:04:59Z); the same single
  waiter (pid 35596) keeps polling and starts run 2 by itself.

## Run 2 done (29 Nov, 17:38:16Z–19:04:21Z)

- Lock taken by the single waiter at 17:38:16Z, released by `final.sh`'s trap at 19:04:21Z. AC before every step
  (17:38:23Z, 18:53:45Z, 18:55:13Z, 19:01:50Z); 0 standby events in every step.
- Chromium 902 / 902; axe 2,049 scans / 0 violations; C.2 videos 2 / 2; smoke 110 / 110; identity:327 10 / 10;
  WebKit s2a:52 17 / 20 (known listbox intermittent). Agent 1's lock-free Vitest (17:42:55–17:45:29Z) overlapped the
  first ~7 min of Chromium; recorded in test-results.md.
- Vitest: 4th full run 2,212 / 2,213 (ran alongside Agent 1's Vitest; rentals timeout, alone 4 / 4); 5th, quiet,
  `--maxWorkers=4`: **2,213 / 2,213**.
- 39 screenshots checked (0 width mismatches); other gates' PNGs restored; 15 untracked other-gate files deleted.

## Next

1. Commit the screenshots and docs; push (no force); ls-remote; stop previews; hand-off; STOP.
