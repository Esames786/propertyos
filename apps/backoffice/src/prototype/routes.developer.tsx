import type { RouteObject } from 'react-router';
import { routes as crmPipelineRoutes } from '../pages/developer/crm/routes';
import { routes as ledgerRoutes } from '../pages/developer/ledger/routes';
import { INVENTORY_ROUTES, PROJECT_ROUTES } from './routes.projects';
import { DOCUMENT_ROUTES, WORKSPACE_ROUTES } from './routes.workspace';
// ---- Gate E.3 (integration candidate) ----
import { routes as pricingRoutes } from '../pages/developer/pricing/routes';
// ---- end Gate E.3 ----
// ---- Gate E.8 (integration candidate) ----
import { routes as payablesRoutes } from '../pages/developer/payables/routes';
// ---- end Gate E.8 ----
// ---- Gate E.9 (candidate) ----
import { routes as procurementRoutes } from '../pages/developer/procurement/routes';
// ---- end Gate E.9 ----
// ---- Gate E.10 (candidate) ----
import { routes as constructionRoutes } from '../pages/developer/construction/routes';
// ---- end Gate E.10 ----
// ---- Gate E.4 (candidate) ----
import { routes as holdReservationRoutes } from '../pages/developer/selling/routes';
// ---- end Gate E.4 ----

/**
 * Gate E.0 deliverable 6: the one place Gate E areas register their screens (plan §7.4: "E.0 adds one
 * route module per area … each slice then edits only its own area module").
 *
 * **How an area plugs in (B–E at Wave 1 integration).** The area owns
 * `apps/backoffice/src/pages/developer/<area>/routes.tsx`, exporting `routes: RouteObject[]` built with
 * `devRoute` and wrapped in `DevScreen` / `DevRecord` (`./dev-screen`), at the register's addresses
 * (relative to `/backoffice`, e.g. `crm/opportunities-pipeline`). It then adds one import and one entry
 * below; `routes.tsx` already spreads `DEVELOPER_ROUTES` into the shell, so it is not edited again and its
 * existing blocks are never reordered. Addresses not registered here keep resolving to the register's
 * planned page through the `*` route.
 *
 *   import { routes as crmPipelineRoutes } from '../pages/developer/crm/routes';   // E.1
 *   { area: 'crm', routes: crmPipelineRoutes },
 *
 * Moving a row from PLANNED to PARTIAL/BUILT stays the area's own register adoption (`register.spec.ts`).
 */
export type DeveloperAreaKey = 'crm' | 'projects' | 'inventory' | 'ledger' | 'workspace' | 'documents' | 'pricing' | 'selling' | 'bookings' | 'accounts' | 'payables' | 'procurement' | 'construction' | 'handover' | 'reports';

export interface DeveloperArea {
  area: DeveloperAreaKey;
  routes: readonly RouteObject[];
}

/**
 * Registered areas. Wave 1 integration (Issue #25): the four Wave 1 slices, each registered here once (their
 * provisional hooks in `routes.tsx` are gone). Each area's screens are wrapped in `DevScreen` (edition, then
 * access). `tests/e2e/register.spec.ts` opens every register address; the integration's route audit
 * (docs/status/integration-e-wave1) checks one route per address, with no duplicate or shadowed path.
 */
export const DEVELOPER_AREAS: readonly DeveloperArea[] = [
  { area: 'crm', routes: crmPipelineRoutes }, // E.1: CRM-006…009, CRM-011
  { area: 'projects', routes: PROJECT_ROUTES }, // E.2: PRJ-001…003
  { area: 'inventory', routes: INVENTORY_ROUTES }, // E.2: INV-001/002/008/010
  { area: 'ledger', routes: ledgerRoutes }, // E.7: ACC-001…010, BANK-005
  { area: 'workspace', routes: WORKSPACE_ROUTES }, // E.13: GLOBAL-002/005/006, HOME-002/004/005
  { area: 'documents', routes: DOCUMENT_ROUTES }, // E.13: DOC-002…006
  // ---- Gate E.3 (integration candidate) ----
  { area: 'pricing', routes: pricingRoutes }, // E.3: INV-006/007, COM-001…005
  // ---- end Gate E.3 ----
  // ---- Gate E.8 (integration candidate) ----
  { area: 'payables', routes: payablesRoutes }, // E.8: SUP-001…008, EXP-001…009 (DEV edition only)
  // ---- end Gate E.8 ----
  // ---- Gate E.9 (candidate) ----
  { area: 'procurement', routes: procurementRoutes }, // E.9: PROC-001…008 (DEV edition only)
  // ---- end Gate E.9 ----
  // ---- Gate E.10 (candidate) ----
  { area: 'construction', routes: constructionRoutes }, // E.10: PRJ-008, CON-001…006 (DEV edition only)
  // ---- end Gate E.10 ----
  // ---- Gate E.4 (candidate) ----
  // E.4 holds and reservations: CRM-015…018 (DEV edition only). GPT's quotations (CRM-012…014) join this entry later:
  // area 'selling' with routes [...holdReservationRoutes, ...quotationRoutes].
  { area: 'selling', routes: holdReservationRoutes },
  // ---- end Gate E.4 ----
];

/** Every registered Gate E route, spread into the backoffice shell by `routes.tsx`. */
export const DEVELOPER_ROUTES: RouteObject[] = DEVELOPER_AREAS.flatMap((a) => [...a.routes]);
