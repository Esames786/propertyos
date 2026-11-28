import { ApiError, type EffectiveAccess, type Permission, type Persona } from '@repo/contracts';
import { DEMO_STORE_KEY, DemoStore } from '../../demo-store';
import { MockTransport } from '../../mock-transport';
import { datasetFor } from '../../datasets';
import { sessionGate } from '../../identity/gate';
import { findPersona } from '../../people';
import { ACCESS_TODAY } from '../../tenant-directory';
import { multiEntityAccess, multiEntityDataset, RIVERSIDE, SECOND_ENTITY, SECOND_ENTITY_PROFILE } from '../multientity.fixture';
import { E8_PERSONAS } from '../payables/pay-test-kit';
import { DEVELOPER_SECTION, ENTITY_PROFILES, seedDeveloperState } from '../state';
import { PROCUREMENT_SECTION, type ProcurementState } from './state';

/**
 * Gate E.9 (candidate) test helpers (test code only): one browser session over E.0's test-only multi-entity
 * Larkspur (a second legal entity, LRD, with the Riverside project), through the real fail-closed mock
 * transport, with E.8's test principals and E.9's own (never demo identities). `as` switches the signed-in
 * person; `access` changes everyone's access from now on (revocation, suspension).
 */

const principal = (id: string, displayName: string, permissions: readonly Permission[], projectScope: Persona['projectScope'], roleKey = 'common:roles.procurement_officer'): Persona =>
  ({ id, tenantId: 'tnt_larkspur', principalId: `usr_${id}`, app: 'backoffice', displayName, email: `${id}@example.com`, roleKey, permissions, projectScope }) as unknown as Persona;

const ALL_E9: Permission[] = ['project.context.use', 'procurement.view', 'procurement.manage', 'purchase_request.approve', 'purchase_order.approve', 'goods_receipt.record', 'procurement.match', 'match_exception.approve', 'supplier.view'];

/** Holds every procurement permission, both sides of every pair: the server still refuses their own approvals. */
export const E9_BOTH_HATS = principal('res_e9_both_hats', 'E9 Test Both Hats', ALL_E9, 'all');
/** Reads procurement and suppliers of Larkspur Heights only (the narrow reader of the projection tests). */
export const E9_HEIGHTS_READER = principal('res_e9_heights_reader', 'E9 Test Heights Reader', ['project.context.use', 'procurement.view', 'supplier.view'], ['prj_heights']);
/** A maker for Larkspur Gardens only (project scope for makers). */
export const E9_GARDENS_OFFICER = principal('res_e9_gardens_officer', 'E9 Test Gardens Officer', ['project.context.use', 'procurement.view', 'procurement.manage', 'supplier.view'], ['prj_gardens']);
/** A second matcher, so the matcher's own exception and another's can be told apart. */
export const E9_SECOND_MATCHER = principal('res_e9_matcher_two', 'E9 Test Matcher Two', ['project.context.use', 'procurement.view', 'procurement.match', 'supplier.view'], 'all', 'common:roles.invoice_matcher');
/** A matcher for Larkspur Heights only: a Gardens bill is hidden from her (it must look like one never issued). */
export const E9_HEIGHTS_MATCHER = principal('res_e9_heights_matcher', 'E9 Test Heights Matcher', ['project.context.use', 'procurement.view', 'procurement.match', 'supplier.view'], ['prj_heights'], 'common:roles.invoice_matcher');
/** Reads budgets and purchase orders (budget vs actual with commitments). */
export const E9_BUDGET_CONTROLLER = principal('res_e9_budget_controller', 'E9 Test Budget Controller', ['project.context.use', 'procurement.view', 'expense.view', 'supplier.view'], 'all', 'common:roles.finance_controller');
/** Reads budgets of Larkspur Heights and its orders (commitments for one cost centre only). */
export const E9_HEIGHTS_BUDGET = principal('res_e9_heights_budget', 'E9 Test Heights Budget', ['project.context.use', 'procurement.view', 'expense.view'], ['prj_heights'], 'common:roles.budget_holder');
/** The second legal entity's procurement maker (its Riverside project only). */
export const E9_RIVERSIDE_OFFICER = principal('res_e9_riverside_officer', 'E9 Test Riverside Officer', ['project.context.use', 'procurement.view', 'procurement.manage', 'supplier.view'], [RIVERSIDE.id]);
/** A procurement reader with no supplier access: never sees a bill's reference or amounts. */
export const E9_NO_SUPPLIER_READER = principal('res_e9_no_supplier', 'E9 Test No Supplier Reader', ['project.context.use', 'procurement.view'], 'all');

export const E9_PERSONAS: readonly Persona[] = [...E8_PERSONAS, E9_BOTH_HATS, E9_HEIGHTS_READER, E9_GARDENS_OFFICER, E9_SECOND_MATCHER, E9_HEIGHTS_MATCHER, E9_BUDGET_CONTROLLER, E9_HEIGHTS_BUDGET, E9_RIVERSIDE_OFFICER, E9_NO_SUPPLIER_READER];

export type AccessChange = (persona: Persona, access: EffectiveAccess) => EffectiveAccess;

export function procWorld() {
  const data = multiEntityDataset();
  const mem = new Map<string, string>();
  const demo = new DemoStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) });
  demo.partition('tnt_larkspur').section(DEVELOPER_SECTION, () => seedDeveloperState(data, { ...ENTITY_PROFILES, [SECOND_ENTITY]: SECOND_ENTITY_PROFILE }));
  demo.save();
  // Every person's demo session exists before the test starts, so a "state unchanged" comparison sees only the request.
  const signedInAt = `${ACCESS_TODAY}T${new Date().toISOString().slice(11)}`;
  for (const p of E9_PERSONAS.filter((x) => x.app === 'backoffice')) sessionGate({ demo: demo.partition(p.tenantId), persona: p, sessionId: undefined, device: undefined, app: 'backoffice', stamp: signedInAt });
  demo.save();
  const context = { personaId: 'lsp_procurement_officer', projectId: 'all' };
  let change: AccessChange | null = null;
  let training = false;
  const api = new MockTransport({
    getContext: () => ({ ...context }),
    getMode: () => 'fast',
    demo,
    personas: E9_PERSONAS,
    accessFor: (p) => {
      const a = multiEntityAccess(p);
      return a && change ? change(p, a) : a;
    },
    datasetFor: (tenantId) => (tenantId === 'tnt_larkspur' ? data : datasetFor(tenantId)),
  });
  const w = {
    api,
    demo,
    data,
    as(personaId: string, projectId = 'all') {
      context.personaId = personaId;
      context.projectId = projectId;
      return w;
    },
    access(c: AccessChange | null) {
      change = c;
      return w;
    },
    practice(on: boolean) {
      training = on;
      return w;
    },
    get: <T = unknown>(path: string, query?: Record<string, string>) => api.request<T>({ method: 'GET', path, ...(query ? { query } : {}) }),
    post: <T = unknown>(path: string, body: Record<string, unknown> = {}, key?: string) => api.request<T>({ method: 'POST', path, body: key ? { ...body, idempotencyKey: key } : body, ...(key ? { idempotencyKey: key } : {}), ...(training ? { training: true } : {}) }),
    snapshot(): string {
      demo.save();
      return mem.get(DEMO_STORE_KEY) ?? '';
    },
    stored: () => demo.partition('tnt_larkspur').peekSection<ProcurementState>(PROCUREMENT_SECTION),
  };
  return w;
}

export type ProcWorld = ReturnType<typeof procWorld>;

/** A refusal in a comparable form (the correlation id masked). */
export async function refusal(p: Promise<unknown>): Promise<{ status: number; code: string; messageKey: string; errors: Record<string, Array<{ code: string; params?: Record<string, string> }>>; text: string }> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ApiError) {
      const problem = { ...e.problem, correlationId: '<masked>' };
      return { status: e.problem.status, code: e.problem.code, messageKey: e.problem.messageKey, errors: (e.problem.errors ?? {}) as Record<string, Array<{ code: string; params?: Record<string, string> }>>, text: JSON.stringify({ name: e.name, message: e.message, problem }) };
    }
    throw e;
  }
  throw new Error('expected a refusal');
}

export const principalOf = (personaId: string) => findPersona(personaId)?.principalId ?? E9_PERSONAS.find((p) => p.id === personaId)!.principalId;

export const SAMPLE_QUOTE = { name: 'Demo supplier quotation (fictional).pdf', kind: 'other', size: 1000, sample: true };
export const SAMPLE_NOTE = { name: 'Demo delivery note (fictional).pdf', kind: 'receipt', size: 1000, sample: true };
export const SAMPLE_INVOICE = { name: 'Demo invoice (fictional).pdf', kind: 'invoice', size: 1000, sample: true };
