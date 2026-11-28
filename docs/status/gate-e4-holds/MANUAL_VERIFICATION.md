# Gate E.4 holds and reservations: manual verification checklist

Run against a production build (`npm run build`, then `vite preview`), office app, Larkspur Estates (Demo). Sign in
from the demo identity picker. The hold clock is the browser's clock; "48 h" is illustrative (E-11).

Status: **automated equivalents pass** (see test-results.md); the manual items marked "person" stay open until a
person does them (no WCAG claim).

## A. Journeys

| # | Steps | Expected | Automated | Person |
|---|---|---|---|---|
| A1 | As **Hamza**, assign an open Larkspur Heights lead to Areeba (CRM-006). As **Areeba**, open *Unit holds → Hold a unit*, choose a unit, then the lead; press *Hold for 48 hours*. | Toast "… held until …"; the drawer shows Held, the expiry and "48 h 0 min left"; *Extend hold* is disabled with "Not enabled — owner decision E-11 pending". | e4h-holds journey | open |
| A2 | In the same drawer, *Make a reservation*, read the dialog, confirm. | Lands on the reservation; badge "Reserved — token not verified"; *Confirm reservation* and *Create a booking* disabled with their reasons; the evidence steps show 3 and 4 as not available. | journey | open |
| A3 | *Record token proof*: press *Save* empty, then fill amount, date, bank reference and *Use the demo slip*; save. | Field messages first; then "Token proof recorded: awaiting bank evidence"; badge "Proof received — awaiting bank evidence"; the document link opens DOC-002; the "A proof is not a payment" note is shown. | journey | open |
| A4 | *Cancel reservation* with a short reason, then a proper one. | "Write 10 to 300 characters." then cancelled; "nothing forfeited"; the hold drawer shows the unit free and "Its reservation ended". | journey | open |
| A5 | As **Danish**, open a unit Areeba holds; *Override release* with a reason. As **Areeba**, open it again. | Danish sees held, expiry and the holder, not the lead; after the override Areeba sees the reason, attributed to "A colleague". | privacy test | open |
| A6 | As **Bilal**, open *Unit holds* and search for Areeba's lead reference. | Her hold is listed with "Lead not shown: it is not assigned to you"; the search by her lead finds nothing. | privacy test, smoke | open |
| A7 | Leave the hold list open past a hold's expiry (or move the clock). | The row leaves "Active" and appears under "Expired"; nothing is announced. | expiry test | open |
| A8 | Home dashboard → Action Centre → a hold row. | Opens the hold list with that unit's drawer ("Held in the demo seed: no hold record or expiry"). | KPI/seed test | open |

## B. Accessibility and layout (person)

| # | Check | Automated | Person |
|---|---|---|---|
| B1 | Keyboard only: every control reachable on the hold list, drawer, reservation list and workspace, focus always visible, never under the header or bottom bar (320 px, 200 %). | focusWalk (list, workspace) | open |
| B2 | Screen reader (NVDA, VoiceOver): countdowns read on demand only (no announcements); badges read their words; disabled controls read their reason. | — | open |
| B3 | Urdu: right-to-left layout, references and times isolated (Latin AM/PM), decision codes not split. | 320 px EN/UR tests, axe EN/UR | open |
| B4 | Dark mode and high contrast. | axe dark 1440/390 EN/UR | open |
| B5 | Real phone (Android, iOS) at 200 % text. | — | open |

## C. Honesty

| # | Check | Automated |
|---|---|---|
| C1 | No screen says paid, received (except "Proof received — awaiting bank evidence"), confirmed, booked or settled. | reservations.vectors.json; journey text scan |
| C2 | Nothing claims a real payment, bank document or booking; the slip is labelled fictional. | journey |
| C3 | Owner decisions are named where a control is withheld (E-11, E-12, E-06/E-07). | journey, api |
