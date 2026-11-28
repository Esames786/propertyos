# Gate E.9 Procurement — security findings and notes

No vulnerability was found in the base (`b9fdffa`). The points below are design decisions and notes for review.

## Controls built (each tested; the security and money rules are mutation-checked)

| Control | Where | Test |
|---|---|---|
| §4.2 order of checks in every changing handler | `procurement/handlers.ts` | `procurement.api.test.ts` (every refusal compares the whole store byte for byte) |
| No id oracle: hidden = never issued (404), for paths, query filters (`project`), pickers (`/rfqs/options?pr=`) and body ids (supplier, bill: the same field problem) | `views.ts` `finder`, `handlers.ts` `projectFor`/`projectFilter` | "out of scope answers exactly like never issued…", "the supplier picker…", "a bill the matcher may not see…" |
| Legal entity + project scope; lists follow the header project, named ids do not | `views.ts` `inScope`/`listed` | "out of scope…" (header part) |
| `cross_entity_forbidden` for RFQ suppliers, the order's supplier and matched bills; nothing changes | `handlers.ts` | "an RFQ needs an approved request…", "billing more than was received…" |
| Maker ≠ checker by principal (request, order, amendment, exception), even for one person holding both permissions | `handlers.ts` (`ownPr`, `ownPo`, `preparedBy`, `raisedBy`) | API "never approves (even holding both permissions)"; browser test-only both-hats principal |
| Zero tolerance: a difference holds the E.8 bill until a second person approves the exception — for every approver, whatever their procurement access | `bridge.ts` `matchHoldsBill`; E.8 `billAction` and `billView` | "a difference holds the bill…" |
| Over-receipt never: per line, atomically (one of two concurrent receipts wins); closed/cancelled orders receive nothing | `rules.ts` `receiptProblems`; `createReceipt` | vectors + API "duplicate… one wins", "receipts need an issued order…" |
| Immutable once approved (409 `po_immutable`); amendments re-approved, never below received/billed | `rules.ts` `PO_FROM.edit`; `createAmendment`, `amendmentAction` | "only a draft is edited…", "an amendment changes nothing until…" |
| Bound idempotency (`replayOf` + `stillAuthorized`, `remember`, `keyReused`) on every create (request, RFQ, quote, order, amendment, receipt, match) | `handlers.ts` | "a create replays only the identical request…", "a duplicate with the same key…", "the match is bound idempotent…" |
| Nested-history projection: an order's events about a bill the reader may not see keep only action and time (`…_limited`); match lines, bill reference and exception reason/history only to readers who may see the bill | `views.ts` `projectOrderHistory`, `matchView`, `exceptionView` | "order history, matches, exceptions, activity…: narrow vs full" (`compareProjection`: no leaks, nothing unexercised) |
| E.13 records answer by E.9's rule; a match exception only to readers who may see its bill; revocation hides at once | `records.ts` | "search finds…; hidden and unknown resolve alike; revocation" |
| Commitments in budget vs actual only to readers who may see the cost centre's orders | `bridge.ts` `commitmentsFor` | "a budget reader with procurement.view…; E.8's readers without it see E.8's answer unchanged" |

## Notes for review

1. **Existing readers.** Nadia (administration) and Mehwish (project management) already held `procurement.view` from their
   starter sets; they now read the procurement screens (read-only, no action, the "not part of your role" note). Crescent
   Bay's manager holds it too, but the module is not licensed there (`module_not_licensed`).
2. **Supplier names on procurement records.** A procurement reader without `supplier.view` (the storekeeper) sees the
   supplier's *name* on an order or receipt, never Supplier 360, bank data or bills. The name is part of the order.
3. **Amounts to the storekeeper.** `procurement.view` shows order prices. A "blind" receipt (quantities only) is a possible
   later policy; not invented here.
4. **Bills stay E.8's.** Nothing in procurement writes `developer.payables`. The match lives in procurement's section; the
   only E.8 behaviour change is the approval hold (and the `procurementHold` flag on the bill view).
5. **Test principal scan.** `scripts/check-test-principals.mjs` no longer scans a sourcemap's VLQ `mappings` string: E.9's
   build produced chance hits (`…cAAe3qa,CAAI…`, `…cAAe9qa,CAAI…`) that are not code. Every other field of a map
   (sources, sourcesContent, names) is still scanned, so a principal compiled in is still found (the test build's
   `--expect-present` passes).
6. **Practice mode and suspension.** Practice mode refuses every procurement change; a suspended organisation reads only.
7. **No posting, payment or settlement route.** `POST /purchase-orders/:id/{post,pay,settle}` do not exist (404).
