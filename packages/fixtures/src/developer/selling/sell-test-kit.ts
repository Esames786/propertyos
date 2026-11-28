import { ApiError, type EffectiveAccess, type Permission, type Persona } from '@repo/contracts';
import { DemoStore } from '../../demo-store';
import { datasetFor } from '../../datasets';
import { MockTransport } from '../../mock-transport';
import { ALL_PERSONAS } from '../../people';
import { effectiveAccessFor } from '../../tenant-directory';
import { SELLING_SECTION, type SellingState } from './state';

/**
 * Gate E.4 test helpers (test code only): one demo session through the fail-closed mock transport, as a chosen
 * person and header project, with access changes that can differ between two requests of the same session
 * (revocation, a narrower scope), extra test-only principals (never demo identities), and a snapshot of every
 * business record for "a refusal changes nothing" (the D.1 sign-in sessions, which the transport records on every
 * request, are masked, as E.2's kit does).
 */
const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};

export type AccessChange = (a: EffectiveAccess) => EffectiveAccess;
export const minus = (...permissions: Permission[]): AccessChange => (a) => ({ ...a, permissions: a.permissions.filter((x) => !permissions.includes(x)) });
export const projectsOnly = (...ids: string[]): AccessChange => (a) => ({ ...a, scopes: [{ type: 'project', ids }] });

const principal = (id: string, displayName: string, permissions: readonly Permission[], projectScope: Persona['projectScope']): Persona =>
  ({ id, tenantId: 'tnt_larkspur', principalId: `usr_${id}`, app: 'backoffice', displayName, email: `${id}@example.com`, roleKey: 'common:roles.sales_executive', permissions, projectScope }) as unknown as Persona;

/** A test-only person holding both sides (hold and override, and reservations): the server still refuses their own hold. */
export const BOTH_SIDES = principal('res_e4_both', 'E4 Test Both Sides', ['project.context.use', 'lead.view', 'lead.manage', 'lead.assign', 'unit.view', 'unit.hold', 'unit.hold.override', 'reservation.manage', 'document.view'], 'all');
/** A test-only reservation maker for Larkspur Gardens only (cross-project checks). */
export const GARDENS_EXEC = principal('res_e4_gardens_exec', 'E4 Test Gardens Executive', ['project.context.use', 'lead.view', 'lead.manage', 'unit.view', 'unit.hold', 'reservation.manage', 'document.view'], ['prj_gardens']);
/** A test-only override supervisor for Larkspur Gardens only. */
export const GARDENS_SUPERVISOR = principal('res_e4_gardens_sup', 'E4 Test Gardens Supervisor', ['project.context.use', 'lead.view', 'unit.view', 'unit.hold.override'], ['prj_gardens']);
export const E4_TEST_PERSONAS: readonly Persona[] = [BOTH_SIDES, GARDENS_EXEC, GARDENS_SUPERVISOR];

export const LARKSPUR = datasetFor('tnt_larkspur')!;
export const availableIn = (projectId: string, n = 0) => LARKSPUR.units.filter((u) => u.projectId === projectId && u.status === 'available')[n]!;
export const openLeadIn = (projectId: string, owner: string, n = 0) => LARKSPUR.leads.filter((l) => l.projectId === projectId && l.ownerPersonaId === owner && ['new', 'assigned', 'contacted', 'qualified'].includes(l.status))[n]!;
export const principalOf = (personaId: string) => [...ALL_PERSONAS, ...E4_TEST_PERSONAS].find((p) => p.id === personaId)!.principalId;

export function sellWorld() {
  const store = memory();
  const demo = new DemoStore(store);
  let personaId: string | null = 'lsp_sales_executive';
  let headerProject = 'all';
  const changes = new Map<string, AccessChange>();
  const personas = [...E4_TEST_PERSONAS, ...ALL_PERSONAS];
  const t = new MockTransport({
    getContext: () => ({ personaId, projectId: headerProject }),
    getMode: () => 'fast',
    demo,
    personas,
    accessFor: (p) => {
      const a = effectiveAccessFor(p);
      const change = changes.get(p.id);
      return a && change ? change(a) : a;
    },
  });
  const partition = () => demo.partition('tnt_larkspur');
  const w = {
    as(id: string | null) {
      personaId = id;
      return w;
    },
    header(projectId: string) {
      headerProject = projectId;
      return w;
    },
    change(who: string, change: AccessChange | null) {
      if (change) changes.set(who, change);
      else changes.delete(who);
      return w;
    },
    get: <T>(path: string, query?: Record<string, string>) => t.request<T>({ method: 'GET', path, ...(query ? { query } : {}) }),
    post: <T>(path: string, body: Record<string, unknown> = {}, key?: string) => t.request<T>({ method: 'POST', path, body: key ? { ...body, idempotencyKey: key } : body, ...(key ? { idempotencyKey: key } : {}) }),
    /** A change made in practice mode (the transport's training request). */
    practice: <T>(path: string, body: Record<string, unknown> = {}) => t.request<T>({ method: 'POST', path, body, training: true }),
    /** Gives a lead to a person (what E.1's assignment does; test set-up only). */
    assign(leadId: string, ownerPersonaId: string) {
      partition().patchLead(leadId, { ownerPersonaId: ownerPersonaId as never });
      return w;
    },
    /** E.2's canonical hold endpoint, as the current person. */
    hold: (unitId: string, leadId: string, key?: string) => w.post<{ unitId: string; until: string }>(`/inventory/units/${unitId}/hold`, { leadId }, key),
    release: (unitId: string) => w.post(`/inventory/units/${unitId}/release`),
    holds: () => partition().holds(),
    history: () => partition().holdHistory(),
    selling: () => partition().peekSection<SellingState>(SELLING_SECTION),
    snapshot: () => JSON.stringify((demo as unknown as { state: unknown }).state, (k, v: unknown) => (k === 'identity' && v && typeof v === 'object' && 'sessions' in (v as object) ? '[sessions]' : v)),
    demo,
  };
  return w;
}

export type SellWorld = ReturnType<typeof sellWorld>;

/** A refusal in a comparable form (the correlation id masked). */
export async function refusal(p: Promise<unknown>): Promise<{ status: number; code: string; errors: Record<string, Array<{ code: string }>>; text: string }> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ApiError) {
      const problem = { ...e.problem, correlationId: '<masked>' };
      return { status: e.problem.status, code: e.problem.code, errors: (e.problem.errors ?? {}) as Record<string, Array<{ code: string }>>, text: JSON.stringify(problem) };
    }
    throw e;
  }
  throw new Error('expected a refusal');
}

/** A tiny demo PNG (1×1) as the token proof file. */
export const PROOF_FILE = (() => {
  const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const size = (b64.length / 4) * 3 - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
  return { fileName: 'token-transfer-slip.png', mimeType: 'image/png', sizeBytes: size, content: `data:image/png;base64,${b64}` };
})();
