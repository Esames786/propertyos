# Gate E.4 holds and reservations: function matrix

Who may do what, where it is enforced, and how it is tested. Server = the mock API (`packages/fixtures/src/developer/
selling/handlers.ts`, and E.2's canonical hold endpoints in `developer/inventory/handlers.ts`). All people are
fictional Larkspur staff. "Own lead" = assigned to them; `lead.assign` (Hamza) sees every lead of his projects.

## People

| Person | Role (scope) | Relevant permissions | New in E.4? |
|---|---|---|---|
| Areeba Shaikh `usr_lsp_0050` | sales executive (all projects) | sales starter, `lead.manage`, **`reservation.manage`**, `document.view`, `document.upload` | yes (E-06) |
| Danish Malik `usr_lsp_0051` | sales supervisor (all) | `lead.view`, `unit.view`, `customer.view`, **`unit.hold.override`** | yes (E-06) |
| Hamza Rashid `usr_lsp_0004` | sales manager (all) | sales starter, `lead.manage`, `lead.assign`, `document.view` | no change |
| Bilal Ahmed `usr_lsp_0002` | sales (Larkspur Heights) | sales starter, `lead.manage` | no change |
| Nadia Rahman `usr_lsp_0001` | administration (all) | administration starter (`unit.hold`, `lead.view`, `finance.evidence.review`), `lead.manage` | no change |
| Haroon Qadri `usr_lsp_0009` | records clerk (Heights) | `lead.view`, `unit.view`, `document.view` (no `unit.hold`) | no change |

## Functions

| # | Function | Screen | Endpoint | Areeba | Danish | Hamza | Bilal | Nadia | Haroon | Server rule | Tests |
|---|---|---|---|---|---|---|---|---|---|---|---|
| F1 | See holds (in force, converted, expired, released, cancelled, seed) | CRM-015 | `GET /holds` | ✓ | ✓ | ✓ | Heights | ✓ | Heights | crm + `lead.view`; unit open (inventory + CRM project) | api, e2e |
| F2 | See the lead of a hold | CRM-015/016 | same | own leads | — | all in projects | own | own | — | `leadOpenTo` | narrow/full |
| F3 | See the holder's name | CRM-015/016 | same | ✓ while in force | ✓ while in force | ✓ while in force | ✓ while in force | ✓ while in force | ✓ while in force | `holdViewFor` (D-INT-05, unchanged) | override test |
| F4 | Filter "My holds"; KPIs open filtered records | CRM-015 | `GET /holds?mine=1&state=` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | no holder filter exists | api, e2e |
| F5 | Choose a unit to hold (searchable) | CRM-016 | `GET /holds/unit-options` | ✓ | — (403) | ✓ | Heights | ✓ | — (403) | `unit.hold`; available, in scope | api |
| F6 | Choose the lead (searchable) | CRM-016 | `GET /inventory/units/:id/hold-leads` (E.2) | own | — | all | own | own | — | E.2 `holdLeads` (`leadOpenTo`) | E.2 + api |
| F7 | Hold 48 h | CRM-016 | `POST /inventory/units/:id/hold` (E.2) | ✓ | — | ✓ | ✓ | ✓ | — | one per unit; concurrent → unavailable; bound key | vectors |
| F8 | Release own hold | CRM-016 | `POST /inventory/units/:id/release` (E.2) | own | — | own | own | own | — | holder only; converted: nobody | vectors |
| F9 | Override release with a reason | CRM-016 | `POST /holds/units/:id/override-release` | — (403) | ✓ | — (403) | — | — | — | `unit.hold.override`; 10–300 chars; never own (403) or converted (404) | vectors |
| F10 | Extend | CRM-016 | `POST /holds/units/:id/extend` | refused 409 | — | refused 409 | refused 409 | refused 409 | — | E-11 not enabled | vectors |
| F11 | Make a reservation from own hold | CRM-016 → CRM-018 | `POST /holds/units/:id/reserve` | own hold, own open lead | — | — (403) | — | — | — | holder; `leadOpenTo`; open lead; same hold id | api |
| F12 | See reservations | CRM-017/018 | `GET /reservations`, `/:id` | own leads | — | all in projects | own leads | own leads | — | unit open AND `leadOpenTo` | narrow/full |
| F13 | Record token proof (E.13 document) | CRM-018 | `POST /reservations/:id/token-proof` | ✓ | — | — | — | — | — | `reservation.manage`; reserved, not expired; field + file checks | api, e2e |
| F14 | Open the token-proof document | CRM-018, DOC-002 | `GET /documents/:id` (E.13) | ✓ | — | ✓ | if lead hers | — (no `document.view`) | — | reservation visible + `document.view` | api |
| F15 | Cancel with a reason (nothing forfeited) | CRM-018 | `POST /reservations/:id/cancel` | ✓ | — | — | — | — | — | open, not expired; frees the unit | api, e2e |
| F16 | Confirm | CRM-018 | `POST /reservations/:id/confirm` | refused 409 | — | — | — | — | — | E-12: never (E.6) | vectors |
| F17 | Book | CRM-018 | — | disabled (E.5) | — | — | — | — | — | not built | e2e |
| F18 | E.13: search, related, favourites, recents, activity | GLOBAL-002/005/006, HOME-005 | `/workspace/*` | own | — | all in projects | own | own | — | `reservationVisible` per request | api |
| F19 | Token-proof task | HOME-002/004 | `/workspace/tasks`, `/queue` | mine | — | team queue | own | own | — | proof received, not expired | api |
| F20 | Tour HOLDS-TOUR-001 | CRM-015, Help → Tours | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | `lead.view` | e2e |

Legend: ✓ allowed; "—" not offered (the server refuses: 403 by the transport for a missing permission, 404 for an id
out of scope); "own" = the person's own leads or holds.
