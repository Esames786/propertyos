import { ApiError, type EffectiveAccess, type Permission, type Persona } from '@repo/contracts';
import { DEMO_STORE_KEY, DemoStore } from '../../demo-store';
import { sessionGate } from '../../identity/gate';
import { MockTransport } from '../../mock-transport';
import { ALL_PERSONAS, findPersona } from '../../people';
import { ACCESS_TODAY, effectiveAccessFor } from '../../tenant-directory';
import { CONSTRUCTION_SECTION, type ConstructionState } from './state';

/**
 * Gate E.10 test helpers (test code only): one browser session over the real fail-closed mock transport and
 * the demo datasets, as a chosen person. Extra test principals (never demo identities) and per-person access
 * changes (a revoked permission, a narrowed project scope) can be given; `as` switches the signed-in person.
 */

const principal = (id: string, displayName: string, permissions: readonly Permission[], projectScope: Persona['projectScope'], roleKey = 'common:roles.site_engineer'): Persona =>
  ({ id, tenantId: 'tnt_larkspur', principalId: `usr_${id}`, app: 'backoffice', displayName, email: `${id}@example.com`, roleKey, permissions, projectScope }) as unknown as Persona;

/** Holds every construction permission: the server still refuses to let them certify or approve their own work. */
export const BOTH_HATS = principal('res_e10_both_hats', 'E10 Test Both Hats', ['project.context.use', 'project.view', 'construction.view', 'construction.manage', 'construction.certify', 'construction.publication.approve', 'document.view', 'document.upload'], 'all');
/** May certify but cannot open documents: a report's evidence is not visible to them, so they may not certify it. */
export const NO_DOCS_CERTIFIER = principal('res_e10_no_docs', 'E10 Test Certifier Without Documents', ['project.context.use', 'construction.view', 'construction.certify'], 'all', 'common:roles.certifying_engineer');
/** Reads construction of Larkspur Heights only (a narrow, project-limited reader). */
export const HEIGHTS_VIEWER = principal('res_e10_heights_viewer', 'E10 Test Heights Viewer', ['project.context.use', 'construction.view'], ['prj_heights']);
/** A second maker for Larkspur Heights (drafts are their maker's own). */
export const SECOND_MAKER = principal('res_e10_second_maker', 'E10 Test Second Maker', ['project.context.use', 'construction.view', 'construction.manage', 'document.view', 'document.upload'], ['prj_heights']);

export const E10_PERSONAS: readonly Persona[] = [...ALL_PERSONAS, BOTH_HATS, NO_DOCS_CERTIFIER, HEIGHTS_VIEWER, SECOND_MAKER];

export const minus = (...permissions: Permission[]) => (_p: Persona, a: EffectiveAccess): EffectiveAccess => ({ ...a, permissions: a.permissions.filter((x) => !permissions.includes(x)) });
export const projectsOnly = (...ids: string[]) => (_p: Persona, a: EffectiveAccess): EffectiveAccess => ({ ...a, scopes: [{ type: 'project', ids }] });
type Change = (p: Persona, a: EffectiveAccess) => EffectiveAccess;

export function conWorld(start = 'lsp_site_engineer') {
  const mem = new Map<string, string>();
  const demo = new DemoStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) });
  // Every person's demo session exists before the test starts (D.1: a first request signs the person in,
  // which is stored), so a "state unchanged" comparison sees only what the request under test did.
  const signedInAt = `${ACCESS_TODAY}T${new Date().toISOString().slice(11)}`;
  for (const p of E10_PERSONAS.filter((x) => x.app === 'backoffice')) sessionGate({ demo: demo.partition(p.tenantId), persona: p, sessionId: undefined, device: undefined, app: 'backoffice', stamp: signedInAt });
  demo.save();
  const context = { personaId: start, projectId: 'all', app: 'backoffice' as 'backoffice' | 'customer' };
  const changes = new Map<string, Change>();
  let training = false;
  const api = new MockTransport({
    getContext: () => ({ ...context }),
    getMode: () => 'fast',
    demo,
    personas: E10_PERSONAS,
    accessFor: (p) => {
      const a = effectiveAccessFor(p);
      const c = changes.get(p.id);
      return a && c ? c(p, a) : a;
    },
  });
  const w = {
    api,
    demo,
    as(personaId: string, projectId = 'all') {
      context.personaId = personaId;
      context.projectId = projectId;
      context.app = findPersona(personaId)?.app === 'customer' ? 'customer' : 'backoffice';
      return w;
    },
    /** One person's access from now on (a revocation or a narrowed scope); `null` restores it. */
    change(personaId: string, c: Change | null) {
      if (c) changes.set(personaId, c);
      else changes.delete(personaId);
      return w;
    },
    practice(on: boolean) {
      training = on;
      return w;
    },
    get: <T = unknown>(path: string, query?: Record<string, string>) => api.request<T>({ method: 'GET', path, ...(query ? { query } : {}) }),
    post: <T = unknown>(path: string, body: Record<string, unknown> = {}, key?: string) => api.request<T>({ method: 'POST', path, body: key ? { ...body, idempotencyKey: key } : body, ...(key ? { idempotencyKey: key } : {}), ...(training ? { training: true } : {}) }),
    /** The whole store as the browser keeps it: a refusal leaves it byte-identical. */
    snapshot(): string {
      demo.save();
      return mem.get(DEMO_STORE_KEY) ?? '';
    },
    stored: (tenant = 'tnt_larkspur') => demo.partition(tenant).peekSection<ConstructionState>(CONSTRUCTION_SECTION),
  };
  return w;
}

export type ConWorld = ReturnType<typeof conWorld>;

/** A refusal in a comparable form (the correlation id masked). */
export async function refusal(p: Promise<unknown>): Promise<{ status: number; code: string; messageKey: string; errors: Record<string, Array<{ code: string }>>; text: string }> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ApiError) {
      const problem = { ...e.problem, correlationId: '<masked>' };
      return { status: e.problem.status, code: e.problem.code, messageKey: e.problem.messageKey, errors: (e.problem.errors ?? {}) as Record<string, Array<{ code: string }>>, text: JSON.stringify({ name: e.name, message: e.message, problem }) };
    }
    throw e;
  }
  throw new Error('expected a refusal');
}

/** Expect a refusal and a byte-identical store. */
export async function refusedUnchanged(w: ConWorld, p: () => Promise<unknown>) {
  const before = w.snapshot();
  const r = await refusal(p());
  if (w.snapshot() !== before) throw new Error('the store changed on a refusal');
  return r;
}

/** A tiny demo evidence file (a text file as E.13 accepts it). */
export function demoFile(name = 'evidence-land.txt', text = 'Demo evidence, fictional.') {
  const b64 = Buffer.from(text, 'utf8').toString('base64');
  return { fileName: name, mimeType: 'text/plain', sizeBytes: Buffer.byteLength(text, 'utf8'), content: `data:text/plain;base64,${b64}` };
}

/** Uploads a demo evidence document to a project through E.13 (as whoever is signed in) and returns its id. */
export async function uploadEvidence(w: ConWorld, projectId = 'prj_heights', title = 'Evidence — Land, Larkspur Heights (Demo)') {
  const d = await w.post<{ id: string }>('/documents', { recordId: projectId, title, kind: 'photo', ...demoFile() });
  return d.id;
}
