# Wave 3 combined integration: manual QA checklist

For a person with the production build of `integration/e-wave3`. Every person below is fictional; sign in from the
demo sign-in page. Automated runs cover most of this ([test-results.md](test-results.md)); the items marked
**person** need a human. No WCAG conformance is claimed, and the buyer portal is **not** declared accessible at 320 px
(F-E10-01, [PORTAL_012_320_CLIPPING.md](PORTAL_012_320_CLIPPING.md)).

## 1. One roster

- [ ] Larkspur's sign-in list adds nine people to Wave 2's: Adeel Shafiq, Rabia Siddiq, Kamil Hashmi (construction);
      **Sidra Farooq**, **Taimur Rafiq**, Yasir Nawaz, Sobia Hanif (procurement); Areeba Shaikh, Danish Malik (holds and
      reservations). No two Larkspur people share a first name.
- [ ] Sidra (procurement officer) and Taimur (procurement approver) appear under those names everywhere: the four
      seeded purchase requests ("raised by Sidra Farooq"), history lines, My tasks, the approver's name on an order.
- [ ] Nadia and Mehwish see Procurement and Construction read-only ("not part of your role"), as before (open item).

## 2. The three layout fixes at 320 px with 200 % text

- [ ] **N1, Urdu**: a purchase order's lines read "2,400 بوریاں ×" then "Rs 1,235.00" on the next line when it does
      not fit; "Rs" never ends a line alone.
- [ ] **N2, English**: the comparison's "Selected quote" card shows "Ravi Cement Traders (Demo)", then
      "· LSP-SQ-2026-…" and "· Rs …"; no "·" stands on a line of its own. The select-quote options likewise.
- [ ] **F-E10-07, Urdu**: on CON-001 and PRJ-008 the ring shows only the percentage; "تصدیق شدہ" sits under the ring,
      never on its arc. English: "Certified" under the ring.

## 3. Gates together in the connected workspace

- [ ] The universal search "LSP-" as Nadia lists suppliers, bills and purchase requests; "Heights" lists milestones.
      As Bilal, none of them.
- [ ] Rabia's My tasks lists progress reports to certify; Taimur's lists requests and orders others prepared;
      Areeba's lists token proofs awaiting bank evidence. Nobody sees their own work as a task to approve.
- [ ] A bill matched with a difference is held in E.8 (Zubair cannot approve it) until Taimur approves the exception.
- [ ] Publishing an approved construction update says "Not enabled — owner decision E-21 pending"; the buyer portal
      still shows the Stage 1 illustrative 64 %.
- [ ] A reservation reads "Reserved — token not verified"; after a proof, "Proof received — awaiting bank evidence";
      Confirm and Extend are disabled with their owner decisions named.

## 4. Person-only checks

- [ ] **person** NVDA and VoiceOver on the order workspace, the comparison, the construction dashboard ring (its
      accessible name "… certified"), the hold drawer and the reservation workspace.
- [ ] **person** A real phone in Urdu at the largest text size on the three fixed screens and on PORTAL-012.
- [ ] **person** A native Urdu reader checks the new labels of the three gates, and the renamed people's names.
- [ ] **person** The owner confirms or replaces the provisional names (E-06) and the permission names (E-07).
