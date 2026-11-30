# PORTAL-012 at 320 px: clipping (F-E10-01), tracked apart, not fixed here

Issue #35 §6: "Separately track E.10's documented pre-existing PORTAL-012 320px clipping in its own bounded portal UX
issue/branch, do not conceal or declare the user-facing portal accessible on that basis." This file is that record.
**Nothing in PORTAL-012 is changed on `integration/e-wave3`.** No GitHub issue is opened (the repo is public; the
coordinator tells the owner).

**The buyer portal's construction page (PORTAL-012) is NOT declared accessible at 320 px**, with or without 200 %
text, on this branch or on any earlier one. Its register row says BUILT (`docs/ui/screen-register.csv`: PORTAL-012,
customer-web, `/customer/portal/construction-updates`, "axe EN/UR"): axe finds no violation, but axe does not measure
clipping, so the BUILT status is not evidence of a usable 320 px layout.

## 1. What is wrong

Found by E.10 (finding F-E10-01, `docs/status/gate-e10/SECURITY_FINDINGS.md`) on the buyer portal itself, signed in as
the demo resident at 320 px:
- the page title ("Construction progress") runs off the screen;
- milestone names ("Structure", "Final handover") are truncated;
- every "Milestone: …" chip in the updates timeline is clipped.

The office's publication preview (CON-005) renders the portal's own component (`PortalConstructionView`,
`packages/ui/src/portal/construction.tsx`), so it shows the same. E.10's layout checks set that copy aside
(`withoutPortalCopy`, `tests/e2e/e10-construction.spec.ts:64`) and check everything else; this integration keeps that
exclusion and adds nothing that hides it.

## 2. Reproduction

1. Build and serve the apps (`npm run build`, then `vite preview` per app, or `npm run dev`).
2. Open the customer app, sign in as the demo resident (Larkspur, `resident`), English or Urdu.
3. Set the viewport to 320 × 700 (device toolbar), text size 100 % and then 200 % (the app's display preference).
4. Open `/customer/portal/construction-updates`. Look at the title, the milestone list and each update's
   "Milestone: …" chip.

Automated capture (`tests/evidence/intew3.evidence.spec.ts`, test "PORTAL-012 … at 320 px, as it is"): the same page
at 320 px and 320 px / 200 %, EN and UR, viewport shots, and `layoutProblems` written as data (not asserted) to
`portal-012-320-en.json` and `portal-012-320-ur.json` in this folder.

## 3. Evidence

Measured by `intew3.evidence.spec.ts` on the integration's test build (resident, Larkspur Heights; `layoutProblems`
from `tests/support/layout.ts`; the raw data is `portal-012-320-en.json` and `portal-012-320-ur.json` in this folder,
rewritten by every run of that spec):

| Width, text | Language | Sideways scroll | Layout findings |
|---|---|---|---|
| 320 px, 100 % | EN | 0 px | none |
| 320 px, 100 % | UR | 0 px | none |
| 320 px, 200 % | EN | **15 px** | the title "Construction progress" runs off the screen (x 16–335 in 320 px); the milestone names "Structure" (125 px of text in a 117 px box) and "Final handover" (192 in 101) are clipped; every "Milestone: …" chip is clipped (206–230 px of text in a 178 px chip) |
| 320 px, 200 % | UR | 0 px | the milestone names "بیرونی حصہ" (130 in 126) and "حتمی حوالگی" (142 in 100) and the chips "سنگِ میل: بیرونی حصہ" (206 in 178) and "سنگِ میل: اندرونی کام" (197 in 178) are clipped |

So on this build the clipping shows with 200 % text at 320 px (E.10 measured it at 320 px on its own build; the
milestone chip widths are the same). Viewport shots, each EN and UR, in `screenshots/`:
`int-ew3-portal-012-a-*.png` (the top of the page), `int-ew3-portal-012-b-*.png` (the
milestone list), `int-ew3-portal-012-c-*.png` (the updates and their chips), each at `320` and `200pct-320`.

## 4. Scope of a fix (bounded) and proposed branch

- **Branch:** `fix/portal-012-320-layout` (from the accepted integration base at the time), one screen, customer-web
  only; reviewed on its own.
- **In scope:** `packages/ui/src/portal/construction.tsx` (`PortalConstructionView`, `PortalMilestoneList`,
  `HueChip` use) and `apps/customer-web/src/pages/portal/ConstructionPage.tsx`: let the title and milestone names wrap
  (no fixed widths or `truncate` on them), let the milestone chip wrap or shorten, keep the ring and its caption off
  each other at 200 % (the Wave 3 `ringOverlaps` check can be reused), lists instead of fixed rows at 320 px.
- **Tests to add there:** the portal's own 320 px / 200 % EN and UR test with `layoutProblems`, `brokenReferences`,
  `ringOverlaps`, `orphanSeparators`; then E.10's `withoutPortalCopy` exclusion can be removed from CON-005's check.
- **Out of scope:** publication to buyers (E-21 stays off), certified figures on the portal (E-20/E-21,
  F-E10-04: the portal keeps the Stage 1 illustrative 64 %), any change to what buyers see beyond layout.
- **Owner/GPT:** decide whether PORTAL-012's register status should note the 320 px limitation until the fix lands.
