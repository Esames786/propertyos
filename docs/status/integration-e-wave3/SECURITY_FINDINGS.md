# Wave 3 integration: security findings and carried-forward items

Branch `integration/e-wave3` = `integration/e-wave2@65b8bd4` + E.9 `922c1df` + E.10 `a1062e5` + E.4 holds `61aded5`.
Every rule below is the gates' own, re-checked on the combined code; the integration changed no permission check,
no scope rule and no money rule. Test outcomes: [test-results.md](test-results.md).

## 1. Found during the integration

| # | Severity | Finding | Resolution |
|---|---|---|---|
| W3-S1 | Low (identity, provisional) | **Two staff pairs shared first names.** E.9's procurement officer and approver (`usr_lsp_0040` Areeba Farooq, `usr_lsp_0041` Danish Rafiq) and E.4's sales executive and supervisor (`usr_lsp_0050` Areeba Shaikh, `usr_lsp_0051` Danish Malik). In history lines, tasks and "made by" fields that show a first name or a truncated name, two different people with different powers (an approver and a hold-override supervisor) could be taken for one another. | E.9's pair renamed (display names and fixture e-mails only): **Sidra Farooq**, **Taimur Rafiq**. Ids, persona keys and roles unchanged; nothing keys on the e-mail. A seam test now fails on any new display-name collision in an organisation and app, on any repeated given name in Larkspur, and pins the three pre-existing cross-organisation repeats. Owner decision **E-06** (provisional names) |
| W3-S2 | Info (process) | **The base catches console errors only where a test asks for them** (`consoleErrors`, about half of the tests). | A recording-only audit (`tests/support/fixtures.ts`) now notes every test's console and page errors as `console-error` annotations, for every context the test opens; it cannot change a result. Totals and each error investigated: [test-results.md](test-results.md) §6 |
| W3-S3 | Info (GPT's branch, read only) | GPT's `04bd8bd` registers `QUOTATION_HANDLERS` first in `DEVELOPER_AREA_HANDLERS` while its own registry pin lists it last (read from the source; GPT did not run its tests). No route or handler of the integrated code is duplicated or shadowed by it. | Not changed (read-only). Recorded in [QUOTATION_COMPATIBILITY.md](QUOTATION_COMPATIBILITY.md) §2 and §4 |

No vulnerability was found in the combination: no permission, scope, idempotency or money rule of one gate was
weakened by another's code (seam tests and the re-run of every gate's mutation set, test-results.md §5).

## 2. Safeguards preserved (Issue #35 §3–§5), each with its passing test

**E.9 procurement**

| Safeguard | Code | Test |
|---|---|---|
| Cross-entity boundary (supplier on an RFQ, a quote's supplier, a bill on a match) | `procurement/handlers.ts:346`, `:546`, `:822` (`crossEntityRefusal`) | `procurement.api.test.ts:244` and `:469` ("never matched: cross_entity_forbidden, nothing changes") |
| One receipt per remaining quantity (no over-receipt; atomic; replay records one) | `procurement/rules.ts:126`; `handlers.ts:765–766` | `procurement.api.test.ts:372` |
| Zero tolerance; a second person approves any exception; the raiser never does | `handlers.ts:850`, `:897`; `rules.ts:158` | `procurement.api.test.ts:430`, `:456`, `:481` |
| E.8's bill-approval hold | `payables/handlers.ts:494` (`match_exception_required`) | `procurement.api.test.ts:430` (approval refused by both readers, store unchanged); seam mutant W3-V11 |
| No posting, payment or settlement; simulated supplier payments never settled | no route exists | `procurement.api.test.ts:647`; `payables/integration.test.ts:71` ("Sent (simulated)" is not settled) |

**E.10 construction**

| Safeguard | Code | Test |
|---|---|---|
| Site and project scope (no oracle; revocation at once) | `construction/handlers.ts` (order of checks, file header) | `construction.api.test.ts:67`, `:79`, `:96`, `:102`, `:188`, `:423` |
| Evidence required; certified progress only | `handlers.ts:459` | `construction.api.test.ts:113`, `:124`, `:147`, `:179` |
| Maker ≠ checker (by principal, also for one person holding both) | `handlers.ts` | `construction.api.test.ts:163`, `:253`, `:281` |
| E-20 off: certification changes no instalment, demand, invoice or due date | `handlers.ts:86`, `:459` | `construction.api.test.ts:135` (finance and portal byte-identical) |
| E-21 off: publish refused 409 `publication_not_enabled` after the scope checks | `handlers.ts:615–622` | `construction.api.test.ts:265`; seam mutant W3-V07 |
| The portal's illustrative 64 % is never shown as certified | PORTAL-012 unchanged | `e10-construction.spec.ts:260` (portal unchanged after an approval; 64 % is the Stage 1 figure); every construction screen counts certified only (`construction.api.test.ts:113`) |

**E.4 holds and reservations**

| Safeguard | Code | Test |
|---|---|---|
| One hold store (`DemoOverlay['holds']`) | `demo-store.ts`, `crm-holds.ts` (Gate E.4 blocks) | `holds.vectors.test.ts`; `selling.api.test.ts:113` |
| A converted hold cannot be released and blocks other holds | `crm-holds.ts:53` (`releasableBy`), `:145` (`holdOpen`) | `selling.api.test.ts:40`, `:155` |
| Expiry or cancellation frees the unit | `crm-holds.ts` (`holdStateAt`), selling `cancel` | `holds.vectors.test.ts` (47:59:59.999 / 48:00), `selling.api.test.ts:40` |
| Never confirmed or paid | `selling/handlers.ts:484` (`confirmation_not_available`) | `selling.api.test.ts:40`; `reservations.vectors.json` word scan |
| A token proof is not bank verification (no C.2 adapter, E-03) | selling `tokenProof` | `selling.api.test.ts:40`, `:367` |
| E-11 extension disabled | `selling/handlers.ts:261` (`extension_not_enabled`) | `holds.vectors.test.ts`; E.4 mutant M01 |
| The override is provisional and never bypasses record scope | `selling/handlers.ts:226` | `selling.api.test.ts:137`, `:155`, `:216`, `:224` |
| E-05 assigned-lead privacy (`leadOpenTo`) | `selling/handlers.ts:190`, `:289`; `views.ts:86`, `:123` | `selling.api.test.ts:234`, `:286`, `:315` |
| D-INT-05 unresolved, `holdViewFor` unchanged | `git diff b9fdffa HEAD -- packages/fixtures/src/crm-holds.ts`: one line in `releasableBy` and an appended block; `holdViewFor`'s body is untouched | `selling.api.test.ts:271`, `:303` |

## 3. Carried forward (open; none activated)

| Item | State on this branch |
|---|---|
| **E-06** people | Nine provisional Larkspur people: E.10 Adeel Shafiq, Rabia Siddiq, Kamil Hashmi (`0030–0032`); E.9 **Sidra Farooq**, **Taimur Rafiq** (renamed here), Yasir Nawaz, Sobia Hanif (`0040–0043`); E.4 Areeba Shaikh, Danish Malik (`0050–0051`) |
| **E-07** permissions | E.9's six (`procurement`), E.10's three (`construction`), E.4's two (`sales`); conservative names; each held only by its gate's new people (seam test) |
| **E-11** hold policy | 48 h illustrative; no extension; override with a reason through a permission no existing role holds |
| **E-12** reservation confirmation | Never confirmed; "Proof received — awaiting bank evidence" |
| **E-17 / E-18** posting and settlement | No journal, posting, payment or settlement in E.9, E.10 or E.4; an order is "Committed — not an expense" |
| **E-20** construction-linked instalments | Off |
| **E-21** publication to buyers | Off; F-E10-03 (a count of one can point at a person) open |
| **E-27** thresholds | None invented; every approvable item needs a second person |
| **E-31** matching tolerance | Zero |
| **D-INT-03** (E-05) | Legacy CRM routes whole-project; E.4's surfaces use the record rule |
| **D-INT-05** | Holder names only where `holdViewFor` gives them |
| **D-INT-06** | Lead-linked documents for records staff: unchanged default |
| **D-INT-07** | E.8's payables grants to Faiza and Zubair as reviewed; not extended by any Wave 3 gate |
| **F-E10-01** | PORTAL-012 clips at 320 px: tracked in [PORTAL_012_320_CLIPPING.md](PORTAL_012_320_CLIPPING.md); the portal is **not** declared accessible at 320 px |
| **F-E10-03 / F-E10-04** | Audience count of one; HOME-001 and PORTAL-012 keep the Stage 1 illustrative 64 % (never shown as certified) |
| **E.9 storekeeper sees order prices** | `procurement.view` shows prices; a quantities-only receipt is a possible later policy, not invented |
| **Nadia and Mehwish** read procurement and construction | Through `procurement.view` and `construction.view` they already held in their starter sets; read-only ("not part of your role"). Left as it is; pinned by `wave3-seams.test.ts` so any change is visible |
| Manual checks | Real devices, native Urdu reading, NVDA/VoiceOver: open ([MANUAL_VERIFICATION.md](MANUAL_VERIFICATION.md)) |
