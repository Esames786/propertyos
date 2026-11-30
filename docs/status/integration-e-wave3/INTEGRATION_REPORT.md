# Gate E Wave 3 combined integration: E.9 + E.10 + E.4 holds

Wave 3 integration agent (alone this wave). Worktree `D:\laragon2\www\propertyos-int-e-wave3`, branch
`integration/e-wave3`, from `integration/e-wave2@65b8bd4` (tested code `b9fdffa` plus one docs commit). Owner directive
of 30 Nov 2026; GPT's mandatory checklist is GitHub Issue #35, answered item by item below (§1–§10).

**Status:** the combined Wave 3 checkpoint, pushed for GPT review and STOPPED. Nothing is promoted to BUILT, no owner
policy is activated, and no existing role or person gained a permission. Not a release.

- Test outcomes: [test-results.md](test-results.md). Security: [SECURITY_FINDINGS.md](SECURITY_FINDINGS.md).
- Manual checklist: [MANUAL_VERIFICATION.md](MANUAL_VERIFICATION.md). Resume notes: [CHECKPOINT.md](CHECKPOINT.md).
- GPT's quotations (read only): [QUOTATION_COMPATIBILITY.md](QUOTATION_COMPATIBILITY.md).
- PORTAL-012 at 320 px (tracked apart): [PORTAL_012_320_CLIPPING.md](PORTAL_012_320_CLIPPING.md).

Results at a glance: RESULTS_AT_A_GLANCE

## §1. One worktree, merge order, preserved ancestry (Issue #35 item 1)

One worktree (`propertyos-int-e-wave3`, created by the coordinator), branch `integration/e-wave3` from
`integration/e-wave2@65b8bd4366ef8985ce41eb8df3018bed7d3c0c52`. Each reviewed head came in with `git merge --no-ff`, in
the required order, so every gate commit and checkpoint stays an ancestor (checked with `git merge-base
--is-ancestor`: `922c1df`, `a1062e5` with code head `68a3d3c`, `61aded5` with code head `e71389e`). No rebase,
squash, cherry-pick or force push; nothing merged to `main`.

```
* <docs>    report, test results, checkpoint, evidence
* …         Wave 3 integration commits (roster, fixes, checks, evidence; listed in CHECKPOINT.md)
*   ab7f44e Integrate E.4 Holds & Reservations candidate (… @ 61aded5)   parents ac86f16 61aded5
*   ac86f16 Integrate E.10 Construction candidate (… @ a1062e5)          parents e6441ef a1062e5
*   e6441ef Integrate E.9 Procurement candidate (… @ 922c1df)            parents 65b8bd4 922c1df
* 65b8bd4   Wave 2 combined integration (docs) on b9fdffa
```

Conflicts, all resolved by hand (each merge message lists every file and its resolution; no `-X ours/theirs`, no
whole-file checkout, registries above all):
- **E.9** (`e6441ef`): none. Checks: typecheck 0; Vitest E.9 + seams 143/143, E.8 + E.3 pins 213/213; register
  139 / 108 / 115.
- **E.10** (`ac86f16`): 24 files. 15 were two delimited blocks at the same place (kept both, E.9's first). The one-line
  lists both gates had extended in place took the union in order (TOURS, TASK_KINDS, ACTIVITY_GROUPS, PROVIDERS,
  TYPE_ORDER), as did the pinned lists in `foundation.test.ts` (personas, SCOPE_OF, pairs) and `wave2-seams.test.ts`
  (DEVELOPER_AREAS). 4 JSON label files took both key sets (a scanner checked that no object repeats a key). Checks:
  typecheck 0; Vitest 311/311 + 133/133; register 139 / 115 / 108.
- **E.4 holds** (`ab7f44e`): 24 files, the same pattern, E.4's entries last. One deliberate exception to "append at
  the end": `TYPE_ORDER` keeps E.4's reviewed position for `reservation` (after the CRM's `visit`). Checks: typecheck 0;
  Vitest 434/434 + 139/139; register **139 / 118 / 105**.

## §2. One canonical set (Issue #35 item 2)

| Concern | After the combination | Proof |
|---|---|---|
| People (`people.ts`, `persona.ts`, `tests/support/fixtures.ts`) | Wave 2's roster + E.10 `usr_lsp_0030–0032`, E.9 `0040–0043`, E.4 `0050–0051`; each principal one person | `wave3-seams` "the nine Wave 3 people keep their gates' ids…" (the principal ranges hold exactly these nine) |
| Overlapping names | **E.9's pair renamed** (it had clearly fewer references: 18 lines in E.9's files against 45 in E.4's, first names included): `usr_lsp_0040` **Sidra Farooq** (was Areeba Farooq), `usr_lsp_0041` **Taimur Rafiq** (was Danish Rafiq). Display names and fixture e-mails only; ids, persona keys and roles unchanged; nothing keys on the e-mail. Sidra and Taimur are no other persona's first name and not in `names.ts`. **Provisional: owner decision E-06** | `wave3-seams` (below); mutants W3-V05, W3-V06 caught |
| Roles (`role-templates.ts` and its test) | E.9's 4, E.10's 3, E.4's 2 new Larkspur roles, each held by its one new person; the pinned roster lists all 9 (extended, never loosened) | `role-templates.test.ts`; `wave3-seams` "roles" |
| Permissions (`permissions.ts`, `access.ts`) | 11 new names, each once: E.9's 6 → `procurement`, E.10's 3 → `construction`, E.4's 2 → `sales`; EN/UR labels | `wave3-seams` "the eleven Wave 3 permissions…" (module and exact holders: personas, Larkspur roles, starter sets) |
| Maker-checker | `foundation.test.ts` checks `table.pairs`, E8, **E9, E10 and E4** pairs: nobody holds both sides, each side has a Larkspur holder; no Wave 3 person holds another gate's permission | `foundation.test.ts`; `wave3-seams`; W3-V02 caught |
| Resources, contracts index | `procurement`, `construction`, `reservations` namespaces (36 in all, parity OK); `./procurement`, `./construction`, `./reservations`; each gate block once, in order E.8 → E.9 → E.10 → E.4 | `wave3-seams` "the shared files carry each gate's block once, in merge order"; W3-V08 caught |
| Routes (`DEVELOPER_AREAS`) | crm, projects, inventory, ledger, workspace, documents, pricing, payables, **procurement, construction, selling**, each once | `wave2-seams` pin; route audit: 218 paths, every Wave 1 (34), E.3 (7), E.8 (17), E.9 (8), E.10 (7) and E.4 (4) screen served exactly once; the only repeat is the base's shell and root `*`; CRM-012…014 served by no Claude route; W3-V04 caught |
| API (`DEVELOPER_AREA_HANDLERS`) | …, PAYABLES, **PROCUREMENT, CONSTRUCTION, SELLING**, each once; no two endpoints share a method and pattern | `registry.integration.test.ts`; W3-V03 caught |
| E.13 registry, search, records, tasks, activity | PROVIDERS + PROCUREMENT, CONSTRUCTION, SELLING (before CORE); TYPE_ORDER lists every record type once; TASK_KINDS + 8; ACTIVITY_GROUPS + procurement, construction, reservations; one owner per record kind across every area (`sqt_ cmd_ tkp_ hld_ qtn_ quo_` none); one search across areas per reader | `wave3-seams` (record kinds, lists, search); W3-V01, W3-V09, W3-V10 caught |
| Register CSV and generated file | 449 rows, 362 screens, **139 / 118 / 105**; `register:sync --check` clean | test-results.md §1 |
| `main.tsx` and the test-principal swap | E.3's swap line unchanged; E.9's `BUILD_PERSONAS_E9` beside it (E.10 and E.4 add no test-only principal); normal build 0 hits, `sourcesContent` still scanned (proved with a planted canary) | E.9's `integration.test.ts`; test-results.md §1 |
| i18n `common.json`, `workspace.json` | both key sets per object, no repeated key | `json-dupkeys.cjs`; lint parity |

**What the name seam test asserts** (`packages/fixtures/src/developer/wave3-seams.test.ts`, as strict as the data
allows): (1) no two personas of the same organisation and app share a display name; (2) across the whole demo the only
repeated display names are exactly the base's three (Ayesha Malik, Faisal Butt, Rabia Hashmi), so a new collision
fails; each Wave 3 display name occurs once; (3) every Larkspur persona's given name is unique within Larkspur (all
apps), and Sidra, Taimur, Areeba and Danish each occur once there; (4) in the whole demo, seven of the nine Wave 3 given
names occur nowhere else, and the only two that do (E.10's Adeel and Rabia) are shared solely with people of other
organisations (pinned, so a Larkspur collision fails).

## §3. E.9 safeguards (Issue #35 item 3)

Preserved, each with a passing test (file:line in [SECURITY_FINDINGS.md](SECURITY_FINDINGS.md) §2): the cross-entity
supplier/PO/bill boundary; one receipt per remaining quantity (over-receipt refused per line, atomically); zero
tolerance with a second person's exception (the raiser never approves it); E.8's bill-approval hold
(`match_exception_required`; seam mutant W3-V11 drops it and is caught); E.8's banking, posting and settlement guards
(no procurement route posts, pays or settles; "Sent (simulated)" is never settled). Re-run on the combined code: E.9's
own mutation sets (§7).

## §4. E.10 safeguards (Issue #35 item 4)

Preserved: site and project scope (no oracle, revocation at once); evidence required and certified progress only;
maker ≠ checker by principal; E-20 off (certification changes no instalment, demand, invoice or due date: finance and
the portal byte-identical); E-21 off (publish 409 `publication_not_enabled`; seam mutant W3-V07 re-enables it and is
caught). The buyer portal's 64 % stays the Stage 1 illustrative figure and is never presented as certified (F-E10-04;
`e10-construction.spec.ts:260`); every construction screen counts certified progress only.

## §5. E.4 safeguards (Issue #35 item 5)

Preserved: one canonical hold store; a converted hold cannot be released while its reservation exists and blocks other
holds; expiry and cancellation free the unit; a reservation is never confirmed or paid; a token proof is uploaded as an
E.13 document, not bank verification and not a C.2 submission (no adapter, E-03); E-11 extension disabled; the override
permission is provisional, held by no existing role, and never bypasses record scope; E-05 assigned-lead privacy
(`leadOpenTo`); D-INT-05 unresolved with `holdViewFor` unchanged (the only change to `crm-holds.ts` is one line in
`releasableBy` and an appended block). Nadia and Mehwish still read procurement and construction through
`procurement.view` / `construction.view` from their starter sets: left as it is, listed as open, pinned by a seam test.

## §6. Visible glitches (Issue #35 item 6)

LAYOUT_SECTION

## §7. The combined regression (Issue #35 item 7)

REGRESSION_SECTION

## §8. Register (Issue #35 item 8)

`npm run register:sync -- --check`: **449 rows, 362 distinct screens: 139 BUILT, 118 PARTIAL, 105 PLANNED**, the
expected union (base 139 / 100 / 123; E.9 +8, E.10 +7, E.4 +3 PARTIAL; CRM-016 was already PARTIAL). Isolated branch
registers were not summed: the CSV rows merged and `register:sync` counted them. Nothing is BUILT.

## §9. GPT's quotations (Issue #35 item 9)

Not merged, cherry-picked, checked out, edited or pushed; not treated as tested. Read with `git show`, `git diff` and a
dry `git merge-tree` only. `feature/gate-e4-quotations-wave2-gpt@04bd8bd` (base `65b8bd4`) adds CRM-013's inert
worksheet (`POST /quotations/preview`, `crm/quotation-builder` in E.1's CRM list, `sales` namespace); it would
conflict textually in 2 shared files, duplicates or shadows no route or handler of the integrated code, and its own
registry pin disagrees with its registration order (read, not run). What a reviewed transplant needs (one order, one
home for CRM-012…014, CRM-013 PLANNED → PARTIAL, the two deliberate seam guards changed on purpose, local QA):
[QUOTATION_COMPATIBILITY.md](QUOTATION_COMPATIBILITY.md). E.4's holding routes stay apart from CRM-012…014.

## §10. Stop, push, open items (Issue #35 item 10)

PUSH_SECTION

Open, none activated: E-06, E-07, E-11, E-12, E-17, E-18, E-20, E-21, E-27, E-31; D-INT-03, D-INT-05, D-INT-06,
D-INT-07; F-E10-01 (PORTAL-012 at 320 px, its own record), F-E10-03, F-E10-04; the E.9 storekeeper sees order prices;
Nadia and Mehwish read procurement and construction; manual real-device, native Urdu and screen-reader checks. Details:
[SECURITY_FINDINGS.md](SECURITY_FINDINGS.md) §3.
