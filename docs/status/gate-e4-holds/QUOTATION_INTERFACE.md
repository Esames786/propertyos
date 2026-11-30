# E.4 quotations ↔ holds and reservations: proposed interface (for GPT)

Agent 3 (Claude), Wave 3, branch `feature/gate-e4-holds-reservations-claude`. A **proposal**, not a contract
GPT must accept: it says what the hold and reservation side exposes, what a quotation may read, the rules that link
them, how the `selling` area combines routes, and which names are GPT's. Nothing here reads, imports or changes
GPT's branch (`origin/feature/gate-e4-quotation-gpt`, head `7764f95`, based on E.3 `c4a6f3a`, not on `b9fdffa`).

## 1. Names reserved for GPT (none used on this branch)

| Kind | GPT's | This branch uses instead |
|---|---|---|
| Contract file | `packages/contracts/src/quotation-draft.ts` (and any `quotation*.ts`) | `packages/contracts/src/reservations.ts` |
| Types | `Quotation*`, `QuotationDraft*` | `Hold*`, `Reservation*`, `TokenProof*` |
| Fixture folder | `packages/fixtures/src/developer/quotations/` | `packages/fixtures/src/developer/selling/` |
| API paths | `/quotations…`, `/opportunities/:id/quotations` | `/holds…`, `/reservations…` |
| Record prefixes | `qtn_`, `quo_` | `hld_` (derived hold id), `rsv_`, `tkp_` |
| i18n namespace | `quotations` | `reservations` |
| Screens | CRM-012 quotation list, CRM-013 builder, CRM-014 workspace | CRM-015…018 |
| Personas | none reserved; E.4-holds uses `usr_lsp_0050`/`0051` | GPT should pick ids outside `usr_lsp_0050`–`0059` |

## 2. What a quotation may read from this side

All reads are scoped for the caller exactly as the hold and reservation screens are (§3); a quotation endpoint
calls them as the same person, never as a privileged reader.

### Holds (the one hold store)

`GET /holds/units/:unitId` → `HoldUnitDetail` (contracts `reservations.ts`):

| Field | Meaning for a quotation |
|---|---|
| `unit.{id, ref, projectId, projectName, price, type, available}` | the unit and whether it may be held now |
| `current.holdId` | `hld_<unit>_<n>`: the hold now on the unit (derived; stable for that hold's life) |
| `current.state` | `active` · `converted` · `seed` (or null: free) |
| `current.until` | the hold's expiry on the one hold clock |
| `current.lead` | the lead it is held for, **only** if the caller may see that lead (absent otherwise) |
| `current.mine`, `current.releasable` | the caller placed it / may release it |
| `current.reservation` | the reservation it became, if the caller may see it |

`GET /holds?state&mine&project&q` → `HoldList` (rows with the same fields).

### Reservations

`GET /reservations/:id` → `ReservationDetail`: `id`, `ref` (`LSP-RSV-2026-0001`), `state`
(`reserved` | `proof_received` | `expired` | `cancelled`, never confirmed), `unit`, `lead`, `holdId`, `until`,
`proofReceived`, and **`quotationId: null`** (the field a quotation link will fill; always null on this branch).

`GET /reservations?state&mine&project&q` → `ReservationList`.

## 3. Rules a quote → hold → reserve link must keep

1. **Same visible lead.** A quotation, the hold and the reservation name the same lead, and every step checks it with
   the canonical CRM record rule (`developer/crm/scope.ts` `crmScopeOf` / `leadOpenTo`, F-GPT-W1-01): a hidden lead
   is answered like an id never issued (404), and a reassignment hides it on the next request.
2. **Same project and unit.** The quoted unit is the held unit, in the lead's project (`unit.projectId ===
   lead.projectId`, as E.0's hold rule), checked through E.2's `inventory/scope.ts` (`inventoryVisible`) and the CRM
   project (`projectGoverned` with `lead.view`).
3. **One active hold or reservation per unit.** A quotation never holds a unit by itself; it may ask for one only
   through E.2's canonical `POST /inventory/units/:id/hold` (bound idempotency, `hold-leads` picker). Conversion is
   only `POST /holds/units/:unitId/reserve` with `{ holdId }` (409 `hold_changed` if the hold changed).
4. **No extension by quotation.** A quote's validity never extends a hold (E-11) or a reservation (it keeps the hold's
   deadline; E-12).
5. **Never paid, never confirmed.** A quotation acceptance creates no token, payment or confirmation; a reservation
   stays "Reserved — token not verified" until E.6 verifies bank evidence.
6. **No oracle.** A quotation that names a hold, reservation, unit or lead the caller may not see gets the same 404 as
   an invented id; nothing in a validation message names a hidden record.
7. **Holder identity (D-INT-05, open).** A quotation surface shows a holder's name only where `holdViewFor` already
   gives it for that unit.

## 4. The link, when GPT adds it (proposed, not built)

- `ReserveInput` gains an optional `quotationId?: string`: the reserve endpoint then also checks that the quotation
  is visible to the caller, accepted (or whatever GPT's state machine requires), for the same lead and unit, and not
  already used; the reservation stores it in `quotationId` (today always `null`).
- A quotation may show "Hold until …" and "Reserved — token not verified" by reading §2; it never writes hold or
  reservation state except through the endpoints above.
- E.13: GPT's quotation records register their own `RecordProvider` (`qtn_`/`quo_`); a reservation's related records
  could then add the quotation group through E.13's registry (no direct import between the two areas).

## 5. One `selling` area, two route lists

`apps/backoffice/src/prototype/routes.developer.tsx` registers this branch as:

```ts
// ---- Gate E.4 (candidate) ----
{ area: 'selling', routes: holdReservationRoutes },
// ---- end Gate E.4 ----
```

At the combination it becomes one entry, holds first or quotations first (order does not matter; no path repeats):

```ts
{ area: 'selling', routes: [...holdReservationRoutes, ...quotationRoutes] }, // E.4: CRM-012…018
```

The same for the mock API: `DEVELOPER_AREA_HANDLERS` gets `[...SELLING_HANDLERS, ...QUOTATION_HANDLERS]` (or two
entries), and `registry.integration.test.ts`'s pin lists both. The selling navigation (`SellingNav` in
`pages/developer/selling/skit.tsx`) has room for a third pill ("Quotations") when GPT's screens land.
