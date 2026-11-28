export { GuidedTourProvider, useGuidedTour, useTourModule, type TourLinks } from './GuidedTourProvider';
export { TourInlineSlot } from './TourLayer';
export { TextOnlyTour } from './TextOnlyTour';
export { TrainingProvider, useTraining } from './TrainingProvider';
export { PracticeModeBanner } from './PracticeModeBanner';
export { PracticeLeadDrawer, PRACTICE_LEAD_DRAWER } from './PracticeLeadDrawer';
export { tourAnchor, findAnchor } from './TourAnchor';
export { emitTourEvent, useTourBusyLock, useIsTourBusy } from './tourGuard';
export { LocalTourProgressStore, type TourProgressStore, type TourScope } from './TourProgressStore';
export { resolveSteps, toursForPersona } from './TourRegistry';
export { tourReducer } from './tourMachine';
export type { TourDefinition, TourStep, TourKind } from './tourTypes';
export { GLOBAL_TOUR } from './tours/backoffice';
export { LAB_TOUR } from './tours/lab';
export { CRM_TOUR } from './tours/crm';
export { SOCIETY_TOUR } from './tours/society';
export { PORTAL_TOUR } from './tours/portal';
export { DUES_TOUR } from './tours/dues';
// ---- Gate E.10 (candidate) ----
export { CONSTRUCTION_TOUR } from './tours/construction';
// ---- end Gate E.10 ----
export { HQ_TOUR, HQ_CREATE_TOUR } from './tours/hq';
export { TourLibraryView, TextGuideView } from './TourLibraryView';
