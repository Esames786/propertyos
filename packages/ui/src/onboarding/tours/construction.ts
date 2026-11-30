import { HardHat, PartyPopper } from 'lucide-react';
import type { TourDefinition } from '../tourTypes';

const k = (step: string, part: 'title' | 'body') => `construction:tour.${step}.${part}`;
const DASHBOARD = '/backoffice/con/construction-dashboard';

/**
 * Gate E.10 (candidate): CON-TOUR-001, the construction area's spotlight tour. Never offered automatically (no
 * `moduleId`); replayable from the dashboard's "Take the tour" button, the help menu's tour library and its
 * text-only guide. Every step frames a real control of CON-001: the project, the KPIs that open their records,
 * certified progress, the milestones, the latest approved update and the two owner decisions kept closed.
 */
export const CONSTRUCTION_TOUR: TourDefinition = {
  id: 'CON-TOUR-001',
  version: 1,
  app: 'backoffice',
  applicablePersonas: '*',
  requiredPermission: 'construction.view',
  nameKey: 'construction:tour.name',
  summaryKey: 'construction:tour.summary',
  steps: [
    { id: 'intro', kind: 'EXPLAIN', route: DASHBOARD, art: { icon: HardHat, hue: 'amber' }, titleKey: k('intro', 'title'), bodyKey: k('intro', 'body') },
    { id: 'project', kind: 'EXPLAIN', route: DASHBOARD, targetId: 'con-project', fallback: 'explain', titleKey: k('project', 'title'), bodyKey: k('project', 'body') },
    { id: 'kpis', kind: 'EXPLAIN', route: DASHBOARD, targetId: 'con-kpis', fallback: 'explain', titleKey: k('kpis', 'title'), bodyKey: k('kpis', 'body') },
    { id: 'progress', kind: 'EXPLAIN', route: DASHBOARD, targetId: 'con-progress', fallback: 'explain', titleKey: k('progress', 'title'), bodyKey: k('progress', 'body') },
    { id: 'navigation', kind: 'EXPLAIN', route: DASHBOARD, targetId: 'con-nav', fallback: 'explain', titleKey: k('navigation', 'title'), bodyKey: k('navigation', 'body') },
    { id: 'policy', kind: 'EXPLAIN', route: DASHBOARD, targetId: 'con-policy', fallback: 'explain', titleKey: k('policy', 'title'), bodyKey: k('policy', 'body') },
    { id: 'done', kind: 'EXPLAIN', targetId: 'global-help', fallback: 'explain', art: { icon: PartyPopper, hue: 'emerald' }, titleKey: k('done', 'title'), bodyKey: k('done', 'body') },
  ],
};
