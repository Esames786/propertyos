import type { TourDefinition } from '@repo/ui/onboarding';
import { PartyPopper, ShoppingCart } from 'lucide-react';

/**
 * Gate E.9 (candidate): PROC-TOUR-001, the procurement tour (plan §4.9: one replayable spotlight tour per area,
 * CRM-TOUR-001's pattern). Started from the overview's "Take the tour" and replayable from the tour library.
 * It is offered to procurement's own people only (no existing person's tour list changes) and never starts by
 * itself (no `moduleId`). Every step explains a real control; none changes anything.
 */
export const PROC_TOUR_ID = 'PROC-TOUR-001';
const OVERVIEW = '/backoffice/proc/procurement-overview';
const REQUESTS = '/backoffice/proc/purchase-request-list';
const k = (step: string, part: 'title' | 'body') => `procurement:tour.${step}.${part}`;

export const PROC_TOUR: TourDefinition = {
  id: PROC_TOUR_ID,
  version: 1,
  app: 'backoffice',
  applicablePersonas: ['lsp_procurement_officer', 'lsp_procurement_approver', 'lsp_storekeeper', 'lsp_invoice_matcher'],
  requiredPermission: 'procurement.view',
  nameKey: 'procurement:tour.name',
  summaryKey: 'procurement:tour.summary',
  steps: [
    { id: 'intro', kind: 'EXPLAIN', route: OVERVIEW, art: { icon: ShoppingCart, hue: 'orange' }, titleKey: k('intro', 'title'), bodyKey: k('intro', 'body') },
    { id: 'mine', kind: 'EXPLAIN', route: OVERVIEW, targetId: 'proc-mine', fallback: 'skip', titleKey: k('mine', 'title'), bodyKey: k('mine', 'body') },
    { id: 'pipeline', kind: 'EXPLAIN', route: OVERVIEW, targetId: 'proc-pipeline', fallback: 'explain', titleKey: k('pipeline', 'title'), bodyKey: k('pipeline', 'body') },
    { id: 'committed', kind: 'EXPLAIN', route: OVERVIEW, targetId: 'proc-committed', fallback: 'explain', titleKey: k('committed', 'title'), bodyKey: k('committed', 'body') },
    { id: 'requests', kind: 'EXPLAIN', route: REQUESTS, targetId: 'proc-request-filters', fallback: 'explain', titleKey: k('requests', 'title'), bodyKey: k('requests', 'body') },
    { id: 'done', kind: 'EXPLAIN', targetId: 'global-help', art: { icon: PartyPopper, hue: 'emerald' }, titleKey: k('done', 'title'), bodyKey: k('done', 'body') },
  ],
};
