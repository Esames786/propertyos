# Gate E.9 Procurement — manual verification

Automated checks cover axe (EN/UR, 1440/390 px, dark), 320 px at 200 % text, keyboard reach, the procurement chain
and the boundaries. These need a person and stay **open**; no WCAG conformance is claimed.

| Check | How | State |
|---|---|---|
| NVDA (Windows, Chrome/Firefox): the comparison table's caption, headers and row headers; the list alternative at 320 px | Open PROC-005 with three quotes; read the table by cells; switch to 320 px | open |
| VoiceOver (iOS Safari): request drawer, receipt form (per-line errors announced), match drawer | Fill each with an error, then correct it | open |
| The selection radio group: no default, arrow keys move, the reason field is reachable | Keyboard only on PROC-005 | open |
| Urdu reading by a native reader: procurement vocabulary (خریداری کا آرڈر، سہ طرفہ مطابقت، وعدہ — خرچ نہیں) | PROC-001…008 in Urdu | open |
| Real phones at 200 % text (Android Chrome, iOS Safari): order workspace tabs, match lines, receipt form | Open each; nothing clipped; references whole | open |
| Tour on a phone: steps find their targets or explain without a highlight | Overview → Take the tour | open |
| Screenshots reviewed by the agent | `screenshots/` (every PNG opened: widths, Urdu spacing, references and amounts whole) | done (see test-results.md) |
