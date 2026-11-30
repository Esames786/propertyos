import type { DevApprovalPolicyVersion, DevCollectionAccount, DevCostCentre, DevLegalEntity, DevNumberingSeries } from '@repo/contracts';
import { notFound, requires, type Handler, type HandlerContext } from '../handler-types';
import { costCentreVisible, entityVisible, requireEntity, type ScopeNeed } from './scope';
import { developerState } from './state';
import { CRM_PIPELINE_HANDLERS } from './crm/handlers';
import { DEV_INVENTORY_HANDLERS } from './inventory/handlers';
import { LEDGER_HANDLERS } from './ledger/handlers';
import { E13_HANDLERS } from './workspace/handlers';
// ---- Gate E.3 (integration candidate) ----
import { PRICING_HANDLERS } from './pricing/handlers';
// ---- end Gate E.3 ----
// ---- Gate E.8 (integration candidate) ----
import { PAYABLES_HANDLERS } from './payables/handlers';
// ---- end Gate E.8 ----
// ---- Gate E.9 (candidate) ----
import { PROCUREMENT_HANDLERS } from './procurement/handlers';
// ---- end Gate E.9 ----
// ---- Gate E.10 (candidate) ----
import { CONSTRUCTION_HANDLERS } from './construction/handlers';
// ---- end Gate E.10 ----
// ---- Gate E.4 (candidate) ----
import { SELLING_HANDLERS } from './selling/handlers';
// ---- end Gate E.4 ----

/**
 * Gate E.0 deliverable 6 (mock API): the developer ERP's handler registration point.
 *
 * **How an area plugs in (B–E at Wave 1 integration).** Each area keeps its handlers in its own folder,
 * `packages/fixtures/src/developer/<area>/handlers.ts`, exporting one `readonly Handler[]`, and adds one
 * import and one entry to `DEVELOPER_AREA_HANDLERS` below. Nothing else in `handlers.ts` changes:
 * `HANDLERS` already includes `DEVELOPER_HANDLERS`. Every handler declares `requires(...)` and follows
 * the §4.2 order of checks; use `developer/scope.ts` for record scope, `idempotency.ts` for creates and
 * `projection.ts` for embedded history.
 *
 * The core endpoints here serve the administration data seeded read-only (E-37) to whoever needs a
 * picker or a label; none changes anything. Another kind of organisation has no developer state: lists
 * come back empty, and an entity named in the query is not found.
 */

const entityQuery = (ctx: HandlerContext) => {
  const v = ctx.req.query?.entity;
  return v === undefined || v === '' ? undefined : String(v);
};

/** The entities a list covers: one named entity (404 when hidden or unknown), else every visible one. */
function entitiesFor(ctx: HandlerContext, need: ScopeNeed): string[] {
  const named = entityQuery(ctx);
  const state = developerState(ctx);
  if (named !== undefined) {
    // Hidden, unknown and another organisation's entity all answer alike.
    if (!state?.legalEntities.some((e) => e.id === named)) notFound(ctx);
    return [requireEntity(ctx, named, need)];
  }
  return state ? state.legalEntities.map((e) => e.id).filter((id) => entityVisible(ctx, id, need)) : [];
}

const LEDGER: ScopeNeed = { module: 'accounting', permission: 'gl.view' };
const BANK: ScopeNeed = { module: 'banking', permission: 'bank.view' };
const CORE: ScopeNeed = { module: 'core' };

/** Who may read the approval policies of Wave 1 subjects: their makers and checkers. */
const POLICY_READERS = ['project.manage', 'project.approve', 'gl.manage', 'gl.approve', 'journal.create', 'journal.approve', 'gl.post', 'bank.import', 'bank.import.approve', 'document_template.manage', 'document_template.approve'] as const;

export const DEVELOPER_CORE_HANDLERS: readonly Handler[] = [
  {
    // Legal entities as a picker and label (names and codes only).
    method: 'GET',
    pattern: /^\/developer\/legal-entities$/,
    access: requires('core', ['project.view', 'gl.view', 'bank.view'], 'history_read'),
    handle: (ctx): DevLegalEntity[] => {
      const state = developerState(ctx);
      return state ? state.legalEntities.filter((e) => entityVisible(ctx, e.id, CORE)) : [];
    },
  },
  {
    method: 'GET',
    pattern: /^\/developer\/cost-centres$/,
    access: requires('accounting', 'gl.view', 'history_read'),
    handle: (ctx): DevCostCentre[] => {
      const ids = entitiesFor(ctx, LEDGER);
      const state = developerState(ctx);
      return state ? state.costCentres.filter((c) => ids.includes(c.legalEntityId) && costCentreVisible(ctx, state, c.id, LEDGER)) : [];
    },
  },
  {
    method: 'GET',
    pattern: /^\/developer\/numbering$/,
    access: requires('accounting', 'gl.view', 'history_read'),
    handle: (ctx): DevNumberingSeries[] => {
      const ids = entitiesFor(ctx, LEDGER);
      return developerState(ctx)?.numbering.filter((n) => ids.includes(n.legalEntityId)) ?? [];
    },
  },
  {
    // Verified collection accounts: masked numbers only, and only for people who may see bank records.
    method: 'GET',
    pattern: /^\/developer\/collection-accounts$/,
    access: requires('banking', 'bank.view', 'history_read'),
    handle: (ctx): DevCollectionAccount[] => {
      const ids = entitiesFor(ctx, BANK);
      return developerState(ctx)?.collectionAccounts.filter((a) => ids.includes(a.legalEntityId)) ?? [];
    },
  },
  {
    method: 'GET',
    pattern: /^\/developer\/approval-policies$/,
    access: requires('core', POLICY_READERS, 'history_read'),
    handle: (ctx): DevApprovalPolicyVersion[] => {
      const ids = entitiesFor(ctx, CORE);
      return developerState(ctx)?.approvalPolicies.filter((p) => ids.includes(p.legalEntityId)) ?? [];
    },
  },
];

/**
 * One entry per Gate E area. Wave 1 integration (Issue #25): the four Wave 1 slices are registered here, once;
 * their provisional entries in `handlers.ts` are gone. Later waves add theirs the same way.
 */
export const DEVELOPER_AREA_HANDLERS: ReadonlyArray<readonly Handler[]> = [
  CRM_PIPELINE_HANDLERS, // E.1: opportunities, lead assignment, the visit calendar and visit workspace
  DEV_INVENTORY_HANDLERS, // E.2: projects, project setup, the unit matrix, holds, availability and storage
  LEDGER_HANDLERS, // E.7: the ledger and the statement import
  E13_HANDLERS, // E.13: search, favourites, recent records, tasks, activity, related records, documents, templates
  // ---- Gate E.3 (integration candidate) ----
  PRICING_HANDLERS, // E.3: price history, plan preview and the five creator-private draft families (draft-only)
  // ---- end Gate E.3 ----
  // ---- Gate E.8 (integration candidate) ----
  PAYABLES_HANDLERS, // E.8: suppliers, supplier bills, payment instructions, expenses, claims, petty cash, budgets
  // ---- end Gate E.8 ----
  // ---- Gate E.9 (candidate) ----
  PROCUREMENT_HANDLERS, // E.9: purchase requests, RFQs, supplier quotes, purchase orders, receipts, the three-way match
  // ---- end Gate E.9 ----
  // ---- Gate E.10 (candidate) ----
  CONSTRUCTION_HANDLERS, // E.10: milestones and their plan, progress certification, construction updates (publication off, E-21)
  // ---- end Gate E.10 ----
  // ---- Gate E.4 (candidate) ----
  SELLING_HANDLERS, // E.4: holds (list, unit drawer, override, conversion) and reservations (token proof, cancellation)
  // ---- end Gate E.4 ----
];

export const DEVELOPER_HANDLERS: readonly Handler[] = [...DEVELOPER_CORE_HANDLERS, ...DEVELOPER_AREA_HANDLERS.flat()];
