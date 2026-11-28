# Gate E.9 Procurement — function matrix

Every screen is **PARTIAL** (register 139 / 108 / 115). Module `procurement`, view permission `procurement.view`,
scope **legal entity + project**, DEV edition only. People: Areeba Farooq (officer, maker), Danish Rafiq (approver),
Yasir Nawaz (storekeeper, Larkspur Heights only), Sobia Hanif (invoice matcher); E.8's Faiza Noor (bills) and
Zubair Ansari (bill approval). All fictional.

## Screens

| Screen | What works | Server endpoints | Rules on the server | Not built (why) |
|---|---|---|---|---|
| PROC-001 Overview | "Waiting for you" (the reader's own approvals and receipts; never their own work); 12 pipeline figures; committed total; recent activity; tour | `GET /procurement/overview` | Counts over the reader's projects and the header project; nothing hidden is counted | — |
| PROC-002 Requests | State filter (incl. "approved, to source"), project picker, search; new request drawer with 1–20 lines, live total | `GET/POST /purchase-requests`, `GET /purchase-requests/options` | Project from the maker's scope (else 404); all field problems at once; bound idempotency | — |
| PROC-003 Request workspace | Submit; approve/reject (reason) by someone else; cancel; raise an RFQ (drawer); next step in words; related records; history | `GET /purchase-requests/:id`, `POST …/{submit,approve,reject,cancel}` | Requester ≠ approver by principal (403 even with both permissions); state machine (409) | APR thresholds (E-27) |
| PROC-004 RFQs | Filters (incl. "quotes to compare"); new RFQ from an approved request: suppliers from E.8's scoped list, response date | `GET/POST /rfqs`, `GET /rfqs/options?pr=` | Approved request only; 1–6 suppliers; another entity's supplier → `cross_entity_forbidden`; picker no oracle | Sending invitations (recorded, not sent) |
| PROC-005 Comparison | Invited suppliers; record a quote (document required); comparison table (wide) and list (narrow, 320 px); lowest marked, not chosen; selection with a reason (no default); withdraw; create the order; cancel | `GET /rfqs/:id`, `POST /rfqs/:id/{quotes,select,cancel}`, `POST /rfqs/:id/quotes/:sub/withdraw`, `POST /purchase-orders` | One live quote per supplier; lapsed/withdrawn not selectable; reason ≥ 10 characters; the order takes the selected quote's prices | — |
| PROC-006 Orders | Commitments by cost centre ("Committed — not an expense") with a link to budget vs actual for budget readers; filters (committed, to receive, amendment pending, match difference, exception pending, states) | `GET /purchase-orders` | Commitment = approved/issued order lines − approved matched bills | — |
| PROC-007 Order workspace | Edit (draft only); submit; approve/reject; issue (recorded); amend (re-approved); receive (link); match a bill (drawer); raise/approve/reject an exception; remove a match; close; cancel; tabs: lines, receipts, match, amendments, budget, history | `GET /purchase-orders/:id`, `POST …/{edit,submit,approve,reject,issue,close,cancel}`, `POST …/amendments`, `POST …/amendments/:sub/{approve,reject,withdraw}`, `GET …/match`, `GET …/match-options`, `POST …/matches`, `POST …/matches/:sub/{remove,exception}`, `POST /match-exceptions/:id/{approve,reject}` | Approved/issued immutable (409 `po_immutable`); amendment ≥ received/billed; one open amendment; maker ≠ approver; exception raiser ≠ approver; bill of the same supplier, entity and cost centre, adding up exactly; zero tolerance | Posting, payment, settlement (E-17, E-18) |
| PROC-008 Receipts | Orders to receive; receipt form (`?order=`) with per-line remaining; receipt record (`?record=`); delivery note required | `GET /goods-receipts`, `GET /goods-receipts/:id`, `POST /purchase-orders/:id/receipts` | Issued orders only (409 `po_not_receivable`); cumulative received ≤ ordered per line, atomically; bound idempotency | Receipt reversal (not modelled) |

## Connections

| With | What | How |
|---|---|---|
| E.8 suppliers | The RFQ supplier picker is E.8's scoped list (`supplierVisible`, `supplier.view`), the request's legal entity only | `procurement/handlers.ts` `rfqOptions`, `createRfq` |
| E.8 Supplier 360 | "Purchase orders" tab: the supplier's RFQs, quotes and orders in the reader's projects, committed total, activity | `GET /suppliers/:id/procurement`; `procurement/connect.tsx` `SupplierProcurementPanel` |
| E.8 bill workspace | The matched order, its receipts and the line results; a held bill says why to every approver; Approve withheld | `GET /supplier-bills/:id/procurement`; `BillView.procurementHold`; E.8 approve refused 409 `match_exception_required` |
| E.8 budget vs actual | "Committed — not an expense" under each budget, for readers who may see the cost centre's orders | `bridge.ts` `withCommitments` / `commitmentsFor`; `BvaRow.committed`, `BvaBudget.commitmentsIncluded/committedTotal`, `commitments: 'included'` |
| E.13 | Search, related records, favourites, recents, tasks (approvals for the checker only; receipts due), projected activity | `procurement/records.ts` in `PROVIDERS`, `AREA_PROVIDERS`, `SOURCES` |
| Tours | PROC-TOUR-001 (procurement's people only), replayable | `procurement/tour.ts`, `RootLayout.tsx` |

## UX checklist

| Item | Where |
|---|---|
| Searchable selectors | project, supplier, bill and request pickers (`SearchSelect`); supplier checkboxes |
| Inline validation | every form; server field codes shown at their field; a missing project said before sending |
| Loading skeletons, success/error feedback | `Loading`; toasts only after the server accepted (`useAction`, `useKeyedCreate`) |
| EN/UR RTL, dark mode | full namespace parity; Urdu vocabulary aligned with E.8 |
| 320 px at 200 % | lists instead of tables (comparison), references whole (breadcrumbs with word joiners, `Ref`), quantities never split |
| Keyboard | focus walk on the order workspace, comparison, receipt form and overview |
| Figures open records | every overview tile opens the list filtered to exactly its records, or the reader's tasks |
