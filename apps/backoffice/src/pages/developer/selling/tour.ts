import type { TourDefinition } from '@repo/ui/onboarding';
import { Hourglass, PartyPopper } from 'lucide-react';

const k = (step: string, part: 'title' | 'body') => `reservations:tour.${step}.${part}`;
const HOLDS = '/backoffice/crm/hold-list';

/**
 * Gate E.4 (candidate): HOLDS-TOUR-001, the one replayable spotlight tour of the hold and reservation screens
 * (plan §4.9; CRM-TOUR-001 is the pattern). It is never offered on its own (no module offer): it starts from the
 * hold list's "Take the tour" button and from Help → Tours, for the people who use these screens.
 */
export const HOLDS_TOUR: TourDefinition = {
  id: 'HOLDS-TOUR-001',
  version: 1,
  app: 'backoffice',
  applicablePersonas: ['manager', 'sales', 'lsp_sales_manager', 'lsp_sales_executive', 'lsp_sales_supervisor', 'lsp_records_clerk', 'cb_manager'],
  requiredPermission: 'lead.view',
  nameKey: 'reservations:tour.name',
  summaryKey: 'reservations:tour.summary',
  steps: [
    { id: 'intro', kind: 'EXPLAIN', route: HOLDS, art: { icon: Hourglass, hue: 'amber' }, titleKey: k('intro', 'title'), bodyKey: k('intro', 'body') },
    { id: 'kpis', kind: 'EXPLAIN', route: HOLDS, targetId: 'hold-kpis', fallback: 'explain', titleKey: k('kpis', 'title'), bodyKey: k('kpis', 'body') },
    { id: 'policy', kind: 'EXPLAIN', route: HOLDS, targetId: 'sell-policy', fallback: 'explain', titleKey: k('policy', 'title'), bodyKey: k('policy', 'body') },
    { id: 'filters', kind: 'EXPLAIN', route: HOLDS, targetId: 'hold-filters', fallback: 'explain', titleKey: k('filters', 'title'), bodyKey: k('filters', 'body') },
    { id: 'list', kind: 'EXPLAIN', route: HOLDS, targetId: 'hold-rows', fallback: 'explain', titleKey: k('list', 'title'), bodyKey: k('list', 'body') },
    { id: 'nav', kind: 'EXPLAIN', route: HOLDS, targetId: 'sell-nav', fallback: 'explain', titleKey: k('nav', 'title'), bodyKey: k('nav', 'body') },
    { id: 'done', kind: 'EXPLAIN', targetId: 'global-help', art: { icon: PartyPopper, hue: 'emerald' }, titleKey: k('done', 'title'), bodyKey: k('done', 'body') },
  ],
};
