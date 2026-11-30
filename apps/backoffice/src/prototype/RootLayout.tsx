import { CRM_TOUR, GLOBAL_TOUR, GuidedTourProvider, LAB_TOUR, SOCIETY_TOUR } from '@repo/ui/onboarding';
// ---- Gate E.10 (candidate) ----
import { CONSTRUCTION_TOUR } from '@repo/ui/onboarding';
// ---- end Gate E.10 ----
import { NavigationProvider } from '@repo/ui';
import { useCallback } from 'react';
import { Outlet, ScrollRestoration, useHref, useLocation, useNavigate } from 'react-router';
import { TOUR_LINKS } from '../nav.config';
// ---- Gate E.9 (candidate) ----
import { PROC_TOUR } from '../pages/developer/procurement/tour';
// ---- end Gate E.9 ----
// ---- Gate E.4 (candidate) ----
import { HOLDS_TOUR } from '../pages/developer/selling/tour';
// ---- end Gate E.4 ----

// Gate E.4 (candidate): HOLDS_TOUR, the hold and reservation screens' replayable tour (never offered on its own).
const TOURS = [GLOBAL_TOUR, CRM_TOUR, LAB_TOUR, SOCIETY_TOUR, PROC_TOUR /* Gate E.9 (candidate): PROC-TOUR-001, procurement people only */, /* Gate E.10 (candidate): replayable, never offered automatically */ CONSTRUCTION_TOUR, /* Gate E.4 (candidate) */ HOLDS_TOUR];

/** A society's staff are welcomed with the building manager's tour (GUIDE-008); everyone else with the essentials. */
const welcomeTourFor = (personaId: string) => (SOCIETY_TOUR.applicablePersonas.includes(personaId) ? SOCIETY_TOUR.id : GLOBAL_TOUR.id);

/** Routes that run before or outside the signed-in shell (they ask about the tour themselves). */
const isEntryRoute = (pathname: string) => pathname.startsWith('/backoffice/get-started') || pathname.startsWith('/backoffice/sign-in');

/**
 * Scroll positions are kept per history entry. Every page opened by a full load starts as the entry
 * "default", so without this a page would inherit the position of the previous page loaded in the tab
 * (and undo a jump to a settings section). That entry is keyed by its own address instead: a reload
 * still returns to where you were on the same page.
 */
const scrollKey = (location: { key: string; pathname: string; search: string }) => (location.key === 'default' ? location.pathname + location.search : location.key);

/**
 * Prototype-only glue between React Router and the router-agnostic UI (ADR-0001 §2.3).
 * At the backend stage this file is replaced by the Inertia app setup; pages stay unchanged.
 */
export function RootLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const nav = useCallback((href: string, options?: { replace?: boolean }) => navigate(href, { replace: options?.replace }), [navigate]);
  return (
    <NavigationProvider navigate={nav} location={location} useHref={useHref}>
      <GuidedTourProvider tours={TOURS} welcomeTourId={welcomeTourFor} suppressWelcome={isEntryRoute(location.pathname)} links={TOUR_LINKS}>
        <Outlet />
      </GuidedTourProvider>
      <ScrollRestoration getKey={scrollKey} />
    </NavigationProvider>
  );
}
