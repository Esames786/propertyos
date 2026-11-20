import type { ConstructionImageKey, MilestoneKey, PlanVersionState, ReportState, UpdateState } from '@repo/contracts';
import type { HandlerContext } from '../../handler-types';
import type { IdempotencyStore } from '../../idempotency';
import { findPersona } from '../../people';
import type { AuditEvent } from '../../projection';
import { formatRef } from '../../society/numbering';
import { developerState } from '../state';

/**
 * Gate E.10 (candidate): the construction area's own demo-store section, `developer.construction` (E.0's
 * pattern: each area keeps its mutable records in `developer.<area>`; the shared developer state stays
 * read-only).
 *
 * Reads never store anything (`constructionState` returns the seed when nothing is stored, so a read or a
 * refusal leaves the store byte-identical); the first accepted change stores the section
 * (`constructionStateForWrite`). A stored section of another version, or of another organisation, is
 * re-seeded. "Reset demo" discards it with every other partition.
 *
 * **The seed is bounded and honest (owner directive; Wave 3 rules).** Each construction-licensed project gets
 * its milestone plan baseline (the dashboard's `ProjectMilestone` keys and planned dates, labelled as a demo
 * seed, never an approval). Larkspur Heights also has a plan revision awaiting a checker, two draft progress
 * reports (no evidence yet), one update in review, one returned for changes and one draft. **Nothing is seeded
 * as certified or approved**: certified progress starts at 0 % everywhere and changes only through a real,
 * in-session maker-checker action by a second person with an evidence document. Everything is fictional.
 */

export const CONSTRUCTION_SECTION = 'developer.construction';
export const CONSTRUCTION_STATE_VERSION = 1 as const;

export interface StoredEvent extends AuditEvent {
  values?: Record<string, string>;
}

export interface StoredPlanLine {
  milestoneId: string;
  /** Whole percent; a version's weights sum to 100. */
  weight: number;
  plannedDate: string;
}

export interface StoredPlanVersion {
  n: number;
  state: PlanVersionState;
  lines: StoredPlanLine[];
  reason: string;
  at: string;
  /** Absent on the seeded baseline (recorded by nobody in this demo). */
  preparedBy?: string;
  preparedByName?: string;
  seed?: boolean;
  decidedBy?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface StoredPlan {
  projectId: string;
  versions: StoredPlanVersion[];
  history: StoredEvent[];
}

export interface StoredMilestone {
  id: string;
  ref: string;
  projectId: string;
  key: MilestoneKey;
  /** Certified progress in whole percent (0 until a report is certified). */
  certified: number;
  certifiedAt?: string;
  certifiedBy?: string;
  certifiedByName?: string;
  certifiedReportId?: string;
  history: StoredEvent[];
}

export interface StoredReport {
  id: string;
  ref: string;
  projectId: string;
  milestoneId: string;
  /** Reported progress in whole percent. */
  progress: number;
  /** The milestone's certified percent when the report was made. */
  previous: number;
  /** An E.13 document of the project (the evidence). */
  evidenceDocumentId?: string;
  note?: string;
  state: ReportState;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  submittedBy?: string;
  submittedByName?: string;
  submittedAt?: string;
  decidedBy?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
  history: StoredEvent[];
}

export interface StoredMedia {
  id: string;
  kind: 'library' | 'upload';
  imageKey?: ConstructionImageKey;
  name?: string;
  sizeBytes?: number;
  alt: string;
}

export type StoredAudience = { kind: 'project' } | { kind: 'tower'; towerId: string };

export interface StoredUpdateVersion {
  n: number;
  at: string;
  by: string;
  byName: string;
  title: string;
  reason: string;
}

export interface StoredUpdate {
  id: string;
  ref: string;
  projectId: string;
  audience: StoredAudience;
  milestoneKey: MilestoneKey;
  title: string;
  body: string;
  media: StoredMedia[];
  state: UpdateState;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  submittedBy?: string;
  submittedByName?: string;
  submittedAt?: string;
  decidedBy?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
  approvedAt?: string;
  approvedByName?: string;
  withdrawnAt?: string;
  withdrawnBy?: string;
  withdrawnByName?: string;
  withdrawReason?: string;
  versions: StoredUpdateVersion[];
  history: StoredEvent[];
}

export interface ConstructionState {
  version: typeof CONSTRUCTION_STATE_VERSION;
  tenantId: string;
  plans: StoredPlan[];
  milestones: StoredMilestone[];
  reports: StoredReport[];
  updates: StoredUpdate[];
  seq: Record<string, number>;
  /** Bound keys (E.0's shared helper, `idempotency.ts`). */
  idempotency: IdempotencyStore;
}

/** Reference patterns of this area's records (an entity's code, the year, a sequence). */
const NUMBERING = { report: '{code}-CR-{yyyy}-{seq:4}', update: '{code}-CU-{yyyy}-{seq:4}' } as const;

/** The next reference of a report or an update for the organisation's entity of the project. */
export function nextRef(ctx: Pick<HandlerContext, 'access' | 'data' | 'demo'>, st: ConstructionState, projectId: string, kind: keyof typeof NUMBERING, on: string): string {
  const dev = developerState(ctx);
  const entityId = ctx.data.projects.find((p) => p.id === projectId)?.legalEntityId;
  const entity = dev?.legalEntities.find((e) => e.id === entityId);
  if (!entity) throw new RangeError(`No entity for ${projectId}`);
  const key = `${entity.id}:${kind}:${on.slice(0, 4)}`;
  const seq = (st.seq[key] ?? 0) + 1;
  st.seq[key] = seq;
  return formatRef(NUMBERING[kind], { code: entity.code, seq, on });
}

export function nextId(st: ConstructionState, prefix: 'cmc' | 'cup' | 'cmd'): string {
  const key = `id:${prefix}`;
  const n = (st.seq[key] ?? 0) + 1;
  st.seq[key] = n;
  return `${prefix}_n${String(n).padStart(4, '0')}`;
}

// ---------------------------------------------------------------------------------------------
// Seed (fictional)
// ---------------------------------------------------------------------------------------------

/** The dashboard's milestones (dashboard.ts SHOWCASE, portal.ts HEIGHTS_MILESTONES) with plan weights. */
const BASELINES: Record<string, { refCode: string; lines: Array<[MilestoneKey, number, string]> }> = {
  prj_heights: {
    refCode: 'LH',
    lines: [
      ['land', 10, '2024-03-15'],
      ['foundation', 20, '2024-12-20'],
      ['structure', 35, '2026-12-31'],
      ['facade', 12, '2027-06-30'],
      ['interiors', 18, '2027-12-31'],
      ['handover', 5, '2028-06-30'],
    ],
  },
  prj_gardens: {
    refCode: 'LG',
    lines: [
      ['land', 15, '2024-06-30'],
      ['roads', 30, '2026-12-31'],
      ['utilities', 25, '2027-03-31'],
      ['landscaping', 20, '2027-06-30'],
      ['possession', 10, '2027-09-30'],
    ],
  },
  prj_cb_towers: {
    refCode: 'CBT',
    lines: [
      ['land', 10, '2025-02-28'],
      ['foundation', 20, '2025-11-30'],
      ['structure', 35, '2027-06-30'],
      ['facade', 12, '2028-03-31'],
      ['interiors', 18, '2028-09-30'],
      ['handover', 5, '2028-12-31'],
    ],
  },
};

export const milestoneIdOf = (projectId: string, key: MilestoneKey) => `cms_${BASELINES[projectId]?.refCode.toLowerCase() ?? projectId.replace(/^prj_/, '')}_${key}`;

const person = (personaId: string, principal: string, name: string) => ({ by: findPersona(personaId)?.principalId ?? principal, byName: findPersona(personaId)?.displayName ?? name });

const BASELINE_AT = '2026-09-01T06:00:00Z';

export function seedConstruction(tenantId: string, projects: ReadonlyArray<{ id: string; legalEntityId: string }>, code: string | undefined): ConstructionState {
  const st: ConstructionState = { version: CONSTRUCTION_STATE_VERSION, tenantId, plans: [], milestones: [], reports: [], updates: [], seq: {}, idempotency: {} };
  for (const p of projects) {
    const base = BASELINES[p.id];
    if (!base) continue;
    const lines = base.lines.map(([key, weight, plannedDate]) => ({ milestoneId: milestoneIdOf(p.id, key), weight, plannedDate }));
    st.plans.push({
      projectId: p.id,
      versions: [{ n: 1, state: 'baseline', lines, reason: 'baseline', at: BASELINE_AT, seed: true }],
      history: [{ at: BASELINE_AT, action: 'baseline_recorded', values: { n: '1' } }],
    });
    base.lines.forEach(([key], i) => {
      st.milestones.push({ id: milestoneIdOf(p.id, key), ref: `${base.refCode}-M${String(i + 1).padStart(2, '0')}`, projectId: p.id, key, certified: 0, history: [] });
    });
  }
  if (tenantId !== 'tnt_larkspur' || !code || !st.plans.some((p) => p.projectId === 'prj_heights')) return st;

  const adeel = person('lsp_site_engineer', 'usr_lsp_0030', 'Adeel Shafiq');
  const kamil = person('lsp_comms_reviewer', 'usr_lsp_0032', 'Kamil Hashmi');
  const ref = (kind: keyof typeof NUMBERING, on: string) => {
    const key = `le_larkspur:${kind}:${on.slice(0, 4)}`;
    const seq = (st.seq[key] ?? 0) + 1;
    st.seq[key] = seq;
    return formatRef(NUMBERING[kind], { code, seq, on });
  };

  // A plan revision awaiting the certifying engineer: the facade's planned date moves (weights unchanged).
  const heights = st.plans.find((p) => p.projectId === 'prj_heights')!;
  const revisedAt = '2026-10-22T09:30:00Z';
  heights.versions.push({
    n: 2,
    state: 'submitted',
    lines: heights.versions[0]!.lines.map((l) => (l.milestoneId === milestoneIdOf('prj_heights', 'facade') ? { ...l, plannedDate: '2027-08-31' } : { ...l })),
    reason: 'Facade panel delivery moved to July 2027 (demo)',
    at: revisedAt,
    preparedBy: adeel.by,
    preparedByName: adeel.byName,
  });
  heights.history.push({ at: revisedAt, ...adeel, action: 'revision_submitted', values: { n: '2' }, note: 'Facade panel delivery moved to July 2027 (demo)' });

  // Two draft progress reports of the site engineer (no evidence yet: a report is submitted only with one).
  const report = (n: number, key: MilestoneKey, progress: number, note: string, at: string) => {
    const id = `cmc_lsp_${String(n).padStart(4, '0')}`;
    st.reports.push({
      id,
      ref: ref('report', at),
      projectId: 'prj_heights',
      milestoneId: milestoneIdOf('prj_heights', key),
      progress,
      previous: 0,
      note,
      state: 'draft',
      createdBy: adeel.by,
      createdByName: adeel.byName,
      createdAt: at,
      history: [{ at, ...adeel, action: 'report_drafted', values: { progress: String(progress) } }],
    });
  };
  report(1, 'land', 100, 'Land registered and the site fenced (demo)', '2026-10-24T10:00:00Z');
  report(2, 'foundation', 100, 'Raft foundations of towers A, B and C complete (demo)', '2026-10-24T10:20:00Z');

  // Construction updates of Larkspur Heights: one in review, one returned for changes, one draft.
  const update = (n: number, u: Omit<StoredUpdate, 'id' | 'ref' | 'versions' | 'history' | 'createdBy' | 'createdByName' | 'updatedAt'>, events: StoredEvent[]) => {
    const id = `cup_lsp_${String(n).padStart(4, '0')}`;
    st.updates.push({
      id,
      ref: ref('update', u.createdAt),
      ...u,
      media: u.media.map((m, i) => ({ ...m, id: `cmd_lsp_${String(n).padStart(4, '0')}_${i + 1}` })),
      createdBy: adeel.by,
      createdByName: adeel.byName,
      updatedAt: u.createdAt,
      versions: [{ n: 1, at: u.createdAt, ...adeel, title: u.title, reason: 'first_draft' }],
      history: [{ at: u.createdAt, ...adeel, action: 'update_drafted' }, ...events],
    });
  };
  update(
    1,
    {
      projectId: 'prj_heights',
      audience: { kind: 'tower', towerId: 'twr_lh_b' },
      milestoneKey: 'structure',
      title: 'Tower B: 12th-floor slab poured',
      body: 'The concrete slab of the 12th floor of Tower B was poured this week. It cures for about 28 days before work on the next floor starts. (Demo update, fictional.)',
      media: [{ id: '', kind: 'library', imageKey: 'construction-cranes', alt: 'Tower cranes above the building frame (illustrative image)' }],
      state: 'in_review',
      createdAt: '2026-10-23T08:00:00Z',
      submittedBy: adeel.by,
      submittedByName: adeel.byName,
      submittedAt: '2026-10-23T08:40:00Z',
    },
    [{ at: '2026-10-23T08:40:00Z', ...adeel, action: 'update_submitted' }],
  );
  update(
    2,
    {
      projectId: 'prj_heights',
      audience: { kind: 'tower', towerId: 'twr_lh_c' },
      milestoneKey: 'structure',
      title: 'Tower C: sixth-floor columns complete',
      body: 'Ravi Builders (Demo) finished the sixth-floor columns of Tower C at a cost of Rs 4,200,000. Formwork for the slab starts next week. (Demo update, fictional.)',
      media: [{ id: '', kind: 'upload', name: 'tower-c-columns.jpg', sizeBytes: 412_000, alt: 'Sixth-floor columns of Tower C (demo photo, not kept)' }],
      state: 'returned',
      createdAt: '2026-10-20T07:30:00Z',
      submittedBy: adeel.by,
      submittedByName: adeel.byName,
      submittedAt: '2026-10-20T08:00:00Z',
      decidedBy: kamil.by,
      decidedByName: kamil.byName,
      decidedAt: '2026-10-21T11:00:00Z',
      decisionNote: 'Please remove the contractor’s name and the cost figure before approval (demo).',
    },
    [
      { at: '2026-10-20T08:00:00Z', ...adeel, action: 'update_submitted' },
      { at: '2026-10-21T11:00:00Z', ...kamil, action: 'update_returned', note: 'Please remove the contractor’s name and the cost figure before approval (demo).' },
    ],
  );
  update(
    3,
    {
      projectId: 'prj_heights',
      audience: { kind: 'project' },
      milestoneKey: 'facade',
      title: 'Facade panels arriving on site',
      body: 'The first facade panels for Tower A arrived on site and are stored under cover. Fixing starts once the panel inspection is complete. (Demo update, fictional.)',
      media: [{ id: '', kind: 'library', imageKey: 'heights-dusk', alt: 'The finished towers at dusk (illustrative image, not a photo of this site)' }],
      state: 'draft',
      createdAt: '2026-10-25T07:15:00Z',
    },
    [],
  );
  return st;
}

const current = (s: ConstructionState | undefined, tenantId: string): s is ConstructionState => !!s && s.version === CONSTRUCTION_STATE_VERSION && s.tenantId === tenantId;

const seedFor = (ctx: Pick<HandlerContext, 'access' | 'data' | 'demo'>) => {
  const dev = developerState(ctx);
  const code = dev?.legalEntities[0]?.code;
  return seedConstruction(ctx.data.tenantId, dev ? ctx.data.projects : [], code);
};

/** For reading: the stored section when current, else the seed (computed, never stored). */
export function constructionState(ctx: Pick<HandlerContext, 'access' | 'data' | 'demo'>): ConstructionState {
  const stored = ctx.demo.peekSection<ConstructionState>(CONSTRUCTION_SECTION);
  return current(stored, ctx.data.tenantId) ? stored : seedFor(ctx);
}

/** For a change that passed every check: stored on first use, re-seeded when stale. Call `ctx.demo.save()` after. */
export function constructionStateForWrite(ctx: Pick<HandlerContext, 'access' | 'data' | 'demo'>): ConstructionState {
  if (!current(ctx.demo.peekSection<ConstructionState>(CONSTRUCTION_SECTION), ctx.data.tenantId)) ctx.demo.resetSection(CONSTRUCTION_SECTION);
  return ctx.demo.section<ConstructionState>(CONSTRUCTION_SECTION, () => seedFor(ctx));
}
