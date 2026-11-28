# Gate E.10 Construction — manual verification

How to see each rule in the running prototype (office app, `/backoffice`). Switch people from the demo sign-in
(or "Switch person"). The demo's business date is Monday 26 October 2026. Everything is fictional.

Open items that need a person (not claimed): NVDA and VoiceOver passes, real phones, a native Urdu reader's
review of the construction namespace. No WCAG conformance is claimed.

## 1. Certified progress, evidence and maker ≠ checker (CON-002, CON-001)

1. As **Adeel Shafiq** (site engineer), open *Construction → Milestones*. Progress reads 0 % certified; the
   land and foundation milestones show "Draft report … (not submitted)".
2. Open the land draft. "Submit for certification" is absent and the drawer says to attach evidence first.
3. In *Evidence document*, give a title, choose any small PDF, image or text file, press *Upload to the project*
   (E.13 stores it with Larkspur Heights' documents), then *Attach this document* and *Submit for
   certification*. The milestone shows "Reported 100 %, awaiting certification"; progress still reads 0 %.
4. Open *My tasks*: Adeel has no certification task.
5. As **Rabia Siddiq** (certifying engineer), open *My tasks*: "Progress report waiting for certification
   (100 %)". Open it. The drawer states that certifying creates or changes no instalment, demand, invoice or
   due date (E-20). Press *Certify progress*. Land is "Complete (certified)" and progress reads 10 %.
6. As **Nadia Rahman** (manager, reader), the dashboard shows 10 % certified and who certified land; she sees no
   report in progress, no "Report progress" button and no revision reasons.

## 2. The plan (CON-002 → Plan)

1. As Adeel, the plan tab shows revision 2 (facade moved to 31 Aug 2027) awaiting approval; only *Withdraw my
   revision* is offered to him.
2. As Rabia, *Approve revision*: version 2 is the plan in force; version 1 reads "Superseded".
3. As Nadia, the versions show without their reasons ("Reason shown to the people who work this project's
   milestones").

## 3. Updates and the publication preview (CON-003…006), E-21

1. As Adeel, *New update*: press *Save and submit for review* with nothing filled in: each field shows its
   problem and nothing is created. Fill milestone *Structure*, *Buyers of one tower* → Tower A, a title, a
   message and one library photo; submit. The preview opens "In review"; there is no approve button for the
   author.
2. *Publish to buyers* is disabled for everyone and reads "Not enabled — owner decision E-21 pending."
3. As **Kamil Hashmi** (communications reviewer), open the update from *My tasks* or the list. The framed buyer
   view is the buyer portal's own page (PORTAL-012); the audience panel lists the rules and a count, and names
   nobody. *Approve for publication*: the badge reads "Approved for publication — not published".
4. Open the buyer portal as the resident (*/customer/portal/construction-updates*): it still shows 64 % and its
   own updates; the approved update is not there.
5. As Kamil, *Withdraw* needs a note; after it, the media timeline shows a tombstone with the reason for Kamil
   and without it for Nadia.
6. As Nadia, the update list shows only "Approved for publication" and "Withdrawn"; Adeel's draft opens as
   "not found" for Kamil and Nadia.

## 4. Scope and roles

1. As Adeel (Heights only), open `/backoffice/con/milestones?project=prj_gardens`: "not found", the same as an
   invented project.
2. As **Zain Abbasi** (Crescent Bay), the dashboard shows Crescent Bay Towers only;
   `/backoffice/con/milestones?project=prj_cb_plaza` is "not found" (construction is not licensed for the Plaza).
3. As **Hamza Rashid** (sales manager: project.view, no construction.view), PRJ-008 for Larkspur Heights says
   "Not part of your role". As **Mehwish Kazmi** (project manager), Project 360 shows "Construction overview of
   this project", and PRJ-008 is live. As Nadia (no project.view), PRJ-008 is the access outcome.
4. The *Construction* menu item appears for Adeel, Rabia and Kamil only (existing readers reach the area from
   Project 360, the management dashboard's site report and links).

## 5. Layout, languages, keyboard

1. Switch to Urdu: every construction screen is right to left, with references, percents and dates kept left to
   right.
2. Set text size to 200 % and the window to 320 px: lists replace the chart; nothing scrolls sideways; codes such
   as E-21 and references stay whole. The framed buyer view shows PORTAL-012 as it is, including its own
   clipping at this width (finding F-E10-01).
3. Tab through the dashboard, milestones, the editor and the preview: focus is always visible and never under the
   header or the bottom bar.
4. *Take the tour* on the dashboard walks the project choice, the figures, certified progress, the screens and the
   two owner decisions; it can be replayed from Help.
