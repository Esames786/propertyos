import type {
  ConDashboardProject,
  ConEvent,
  ConProjectRef,
  ConstructionPolicy,
  EvidenceView,
  MilestoneRow,
  MilestoneView,
  OpenReport,
  Permission,
  PlanVersionView,
  ReportSummary,
  ReportView,
  UpdateAudience,
  UpdateMedia,
  UpdateSummary,
  UpdateView,
} from '@repo/contracts';
import { can as holds, notFound, type HandlerContext } from '../../handler-types';
import { projectHistory } from '../../projection';
import { documentsStateForRead } from '../documents/state';
import { docHref, visibleDoc } from '../documents/views';
import { projectGoverned, projectVisible, type ScopeNeed } from '../scope';
import { developerState } from '../state';
import { completionOf, currentVersion, milestoneState, openRevision, REPORT_FROM, UPDATE_FROM, may, weightedProgress } from './rules';
import { constructionState, constructionStateForWrite, type ConstructionState, type StoredEvent, type StoredMilestone, type StoredPlan, type StoredPlanVersion, type StoredReport, type StoredUpdate } from './state';

/**
 * Gate E.10 read models, worked out per request from the reader's current access (a revoked or narrowed
 * grant applies at once), with E.0's canonical helpers only:
 *
 * - **Scope** (`developer/scope.ts`). Every construction record belongs to one project, and the
 *   construction module is licensed per site, so E.0's `decideRecord` refuses a project of an unlicensed
 *   site (Crescent Bay Plaza) exactly like one of another organisation. A record named by id uses the
 *   person's grant (`projectGoverned`; the header project is a view, as E.2's named-id rule); lists also
 *   follow the header (`projectVisible`). Anything outside is treated as never issued (404, left out of
 *   lists and counts).
 * - **Who works a project.** A *full* reader holds a construction maker or checker permission over the
 *   project (`construction.manage`, `construction.certify` or `construction.publication.approve`). Anyone
 *   else with `construction.view` is a *narrow* reader: certified progress, the plan in force, updates
 *   approved for publication and their tombstones only.
 * - **Drafts are their maker's.** A report or update never submitted is visible to its maker only.
 * - **Projection** (`projection.ts`, plan §4.4). Narrow readers get history without notes or values
 *   other than declared-safe ones, plan versions without reasons ("changed"), no pending revision, no
 *   uncertified figure, no return note and no withdrawn content. The evidence document is named only to a
 *   reader E.13 lets open it (`document.view` and the project).
 */

export const VIEW: ScopeNeed = { module: 'construction', permission: 'construction.view' };
export const MANAGE: ScopeNeed = { module: 'construction', permission: 'construction.manage' };
export const CERTIFY: ScopeNeed = { module: 'construction', permission: 'construction.certify' };
export const REVIEW: ScopeNeed = { module: 'construction', permission: 'construction.publication.approve' };

/** The two owner decisions this area keeps closed (E-21 publication, E-20 construction-linked instalments). */
export const POLICY: ConstructionPolicy = { publication: { enabled: false, decision: 'E-21' }, instalments: { enabled: false, decision: 'E-20' } };

export interface Cx {
  ctx: HandlerContext;
  st: ConstructionState;
}

/** The reader's construction context (reads never store anything). Another kind of organisation has none: 404. */
export function readCx(ctx: HandlerContext): Cx {
  if (!developerState(ctx)) notFound(ctx);
  return { ctx, st: constructionState(ctx) };
}

/** The live section, for a handler whose every check has passed. */
export const writeCx = (cx: Cx): Cx => ({ ...cx, st: constructionStateForWrite(cx.ctx) });

export const me = (cx: Cx) => ({ principalId: cx.ctx.persona?.principalId ?? '', name: cx.ctx.persona?.displayName ?? '' });
export const may_ = (cx: Cx, permission: Permission) => holds(cx.ctx, permission);

// ---- scope ------------------------------------------------------------------------------------------

const hasPlan = (cx: Cx, projectId: string) => cx.st.plans.some((p) => p.projectId === projectId);
/** A project named by id: this organisation's, construction-licensed for its site, in the person's grant. */
export const sees = (cx: Cx, projectId: string) => hasPlan(cx, projectId) && projectGoverned(cx.ctx, projectId, VIEW);
/** A project a list shows: the same, inside the header's project as well. */
export const listed = (cx: Cx, projectId: string) => hasPlan(cx, projectId) && projectVisible(cx.ctx, projectId, VIEW);
/** The person may do `need`'s work on the project (and read it). */
export const governs = (cx: Cx, projectId: string, need: ScopeNeed) => sees(cx, projectId) && projectGoverned(cx.ctx, projectId, need);
/** A full reader: works the project's construction records as a maker or a checker. */
export const works = (cx: Cx, projectId: string) => governs(cx, projectId, MANAGE) || governs(cx, projectId, CERTIFY) || governs(cx, projectId, REVIEW);

export const listedProjects = (cx: Cx) => cx.st.plans.map((p) => p.projectId).filter((id) => listed(cx, id));

/** A project named in a query, path or body: unknown, unlicensed and out of scope answer alike (404). */
export function requireProject(cx: Cx, projectId: string | undefined, need: ScopeNeed = VIEW): string {
  if (!projectId || !governs(cx, projectId, need)) notFound(cx.ctx);
  return projectId;
}

export function projectRef(cx: Cx, projectId: string): ConProjectRef {
  const p = cx.ctx.data.projects.find((x) => x.id === projectId)!;
  return { id: p.id, ref: p.ref, name: p.name, city: p.city, kind: p.kind, towers: cx.ctx.data.towers.filter((t) => t.projectId === p.id).map((t) => ({ id: t.id, name: t.name })) };
}

const isOwn = (cx: Cx, by: string | undefined) => !!by && by === me(cx).principalId;

export function reportVisible(cx: Cx, r: StoredReport, need: ScopeNeed = VIEW): boolean {
  if (!governs(cx, r.projectId, need)) return false;
  if (!r.submittedAt) return isOwn(cx, r.createdBy);
  return r.state === 'certified' || works(cx, r.projectId);
}

export function updateVisible(cx: Cx, u: StoredUpdate, need: ScopeNeed = VIEW): boolean {
  if (!governs(cx, u.projectId, need)) return false;
  if (!u.submittedAt) return isOwn(cx, u.createdBy);
  return !!u.approvedAt || works(cx, u.projectId);
}

// ---- finders: an id out of scope answers exactly like an id never issued --------------------------

export function findMilestone(cx: Cx, id: string | undefined, need: ScopeNeed = VIEW): StoredMilestone {
  const m = id ? cx.st.milestones.find((x) => x.id === id) : undefined;
  if (!m || !governs(cx, m.projectId, need)) notFound(cx.ctx);
  return m;
}
export function findReport(cx: Cx, id: string | undefined, need: ScopeNeed = VIEW): StoredReport {
  const r = id ? cx.st.reports.find((x) => x.id === id) : undefined;
  if (!r || !reportVisible(cx, r, need)) notFound(cx.ctx);
  return r;
}
export function findUpdate(cx: Cx, id: string | undefined, need: ScopeNeed = VIEW): StoredUpdate {
  const u = id ? cx.st.updates.find((x) => x.id === id) : undefined;
  if (!u || !updateVisible(cx, u, need)) notFound(cx.ctx);
  return u;
}
export const planOf = (cx: Cx, projectId: string): StoredPlan => cx.st.plans.find((p) => p.projectId === projectId)!;

// ---- progress ---------------------------------------------------------------------------------------

const certifiedOf = (cx: Cx) => (milestoneId: string) => cx.st.milestones.find((m) => m.id === milestoneId)?.certified ?? 0;
export const progressOf = (cx: Cx, projectId: string) => weightedProgress(currentVersion(planOf(cx, projectId)).lines, certifiedOf(cx));

const HREF = {
  milestones: (projectId: string, record?: string) => `/backoffice/con/milestones?project=${projectId}${record ? `&record=${record}` : ''}`,
  update: (id: string) => `/backoffice/con/customer-publication-preview?record=${id}`,
};
export const hrefOf = HREF;

const OPEN: readonly StoredReport['state'][] = ['draft', 'submitted', 'returned'];

function openReportOf(cx: Cx, m: StoredMilestone): OpenReport | undefined {
  const r = [...cx.st.reports].reverse().find((x) => x.milestoneId === m.id && OPEN.includes(x.state) && reportVisible(cx, x) && (works(cx, m.projectId) || isOwn(cx, x.createdBy)));
  return r ? { id: r.id, ref: r.ref, state: r.state as OpenReport['state'], progress: r.progress / 100, mine: isOwn(cx, r.createdBy) } : undefined;
}

export function milestoneRow(cx: Cx, m: StoredMilestone): MilestoneRow {
  const line = currentVersion(planOf(cx, m.projectId)).lines.find((l) => l.milestoneId === m.id)!;
  const open = openReportOf(cx, m);
  return {
    id: m.id,
    ref: m.ref,
    projectId: m.projectId,
    key: m.key,
    weight: line.weight,
    plannedDate: line.plannedDate,
    certified: m.certified / 100,
    ...(m.certifiedAt ? { certifiedAt: m.certifiedAt, certifiedByName: m.certifiedByName! } : {}),
    state: milestoneState(m.certified),
    ...(open ? { open } : {}),
    href: HREF.milestones(m.projectId, m.id),
  };
}

/** The project's milestones in plan order. */
export const milestonesOf = (cx: Cx, projectId: string) => {
  const order = currentVersion(planOf(cx, projectId)).lines.map((l) => l.milestoneId);
  return cx.st.milestones.filter((m) => m.projectId === projectId).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
};

// ---- projection -------------------------------------------------------------------------------------

/** Values that never carry anything hidden: a percent, a version number, a reference. */
const SAFE = ['progress', 'n', 'ref'] as const;

export function historyFor(cx: Cx, projectId: string, events: readonly StoredEvent[]): ConEvent[] {
  return projectHistory(events, { whole: works(cx, projectId), safeValues: SAFE }).map((e) => ({
    at: e.at,
    ...(e.byName !== undefined ? { byName: e.byName } : {}),
    action: e.action,
    ...(e.values ? { values: Object.fromEntries(Object.entries(e.values).map(([k, v]) => [k, String(v)])) } : {}),
    ...(e.note ? { note: e.note } : {}),
  }));
}

export function planVersionView(cx: Cx, projectId: string, v: StoredPlanVersion): PlanVersionView {
  const full = works(cx, projectId);
  return {
    n: v.n,
    state: v.state,
    at: v.at,
    ...(v.preparedByName ? { byName: v.preparedByName } : {}),
    reason: full || v.seed ? v.reason : 'changed',
    ...(full ? { lines: v.lines.map((l) => ({ ...l, key: cx.st.milestones.find((m) => m.id === l.milestoneId)!.key })) } : {}),
    ...(v.decidedByName ? { decidedByName: v.decidedByName, decidedAt: v.decidedAt! } : {}),
    ...(full && v.decisionNote ? { decisionNote: v.decisionNote } : {}),
    ...(v.preparedBy ? { mine: isOwn(cx, v.preparedBy) } : {}),
    ...(v.seed ? { seed: true } : {}),
  };
}

/** The plan versions a reader may see: the baseline and approved ones for everyone; open, rejected and withdrawn ones for full readers. */
export function planVersionsFor(cx: Cx, projectId: string): StoredPlanVersion[] {
  const full = works(cx, projectId);
  return planOf(cx, projectId).versions.filter((v) => full || v.state === 'baseline' || v.state === 'approved' || v.state === 'superseded');
}

/** The evidence document, named only to a reader E.13 lets open it (and only when it is of the report's project). */
export function evidenceView(cx: Cx, r: StoredReport): EvidenceView {
  if (!r.evidenceDocumentId) return { attached: false };
  const v = visibleDoc(cx.ctx, r.evidenceDocumentId, documentsStateForRead(cx.ctx));
  return v && v.doc.recordId === r.projectId ? { attached: true, document: { id: v.doc.id, ref: v.doc.ref, title: v.doc.title, href: docHref(v.doc.id) } } : { attached: true };
}

/** Whether the reader can open the report's evidence (a certifier must, before certifying). */
export const evidenceVisible = (cx: Cx, r: StoredReport) => !!evidenceView(cx, r).document;

export function reportSummary(cx: Cx, r: StoredReport): ReportSummary {
  const m = cx.st.milestones.find((x) => x.id === r.milestoneId)!;
  return {
    id: r.id,
    ref: r.ref,
    milestoneId: m.id,
    milestoneKey: m.key,
    state: r.state,
    progress: r.progress / 100,
    makerName: r.createdByName,
    at: r.decidedAt ?? r.submittedAt ?? r.createdAt,
    ...(r.decidedByName ? { decidedByName: r.decidedByName } : {}),
    mine: isOwn(cx, r.createdBy),
    href: HREF.milestones(r.projectId, r.id),
  };
}

const ownReport = (cx: Cx, r: StoredReport) => isOwn(cx, r.createdBy) || isOwn(cx, r.submittedBy);

export function reportView(cx: Cx, r: StoredReport): ReportView {
  const m = cx.st.milestones.find((x) => x.id === r.milestoneId)!;
  const line = currentVersion(planOf(cx, r.projectId)).lines.find((l) => l.milestoneId === m.id)!;
  const full = works(cx, r.projectId);
  const maker = isOwn(cx, r.createdBy) && governs(cx, r.projectId, MANAGE);
  const checker = governs(cx, r.projectId, CERTIFY) && r.state === 'submitted';
  const evidence = evidenceView(cx, r);
  const blocked = checker ? (ownReport(cx, r) ? 'own_report' : !evidence.attached ? 'evidence_missing' : !evidence.document ? 'evidence_not_visible' : undefined) : undefined;
  return {
    id: r.id,
    ref: r.ref,
    project: projectRef(cx, r.projectId),
    milestone: { id: m.id, ref: m.ref, key: m.key, weight: line.weight, certified: m.certified / 100 },
    state: r.state,
    progress: r.progress / 100,
    previous: r.previous / 100,
    evidence,
    ...(full && r.note ? { note: r.note } : {}),
    makerName: r.createdByName,
    createdAt: r.createdAt,
    ...(r.submittedAt ? { submittedAt: r.submittedAt } : {}),
    ...(r.decidedByName ? { decidedByName: r.decidedByName, decidedAt: r.decidedAt! } : {}),
    ...(full && r.decisionNote ? { decisionNote: r.decisionNote } : {}),
    history: historyFor(cx, r.projectId, r.history),
    mine: isOwn(cx, r.createdBy),
    can: {
      attach: maker && may(REPORT_FROM, 'attach', r.state),
      submit: maker && may(REPORT_FROM, 'submit', r.state) && evidence.attached,
      withdraw: maker && may(REPORT_FROM, 'withdraw', r.state),
      certify: checker && !blocked,
      return: checker && !ownReport(cx, r),
    },
    ...(blocked ? { blocked } : {}),
    policy: POLICY,
  };
}

export function milestoneView(cx: Cx, m: StoredMilestone): MilestoneView {
  const full = works(cx, m.projectId);
  const reports = cx.st.reports
    .filter((r) => r.milestoneId === m.id && reportVisible(cx, r))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((r) => reportSummary(cx, r));
  return {
    project: projectRef(cx, m.projectId),
    milestone: milestoneRow(cx, m),
    reports,
    plan: planVersionsFor(cx, m.projectId).map((v) => {
      const l = v.lines.find((x) => x.milestoneId === m.id)!;
      return { n: v.n, state: v.state, weight: l.weight, plannedDate: l.plannedDate };
    }),
    history: historyFor(cx, m.projectId, m.history),
    full,
    can: { report: governs(cx, m.projectId, MANAGE) && m.certified < 100 },
    policy: POLICY,
  };
}

// ---- updates ----------------------------------------------------------------------------------------

export function audienceView(cx: Cx, u: Pick<StoredUpdate, 'audience'>): UpdateAudience {
  if (u.audience.kind === 'project') return { kind: 'project' };
  const towerId = u.audience.towerId;
  return { kind: 'tower', towerId, towerName: cx.ctx.data.towers.find((t) => t.id === towerId)?.name ?? '' };
}

/** A tombstone to a narrow reader: the update was withdrawn, so its content is gone for them. */
const tombstoneFor = (cx: Cx, u: StoredUpdate) => u.state === 'withdrawn' && !works(cx, u.projectId) && !isOwn(cx, u.createdBy);

export function updateSummary(cx: Cx, u: StoredUpdate): UpdateSummary {
  const tomb = tombstoneFor(cx, u);
  return {
    id: u.id,
    ref: u.ref,
    projectId: u.projectId,
    projectName: cx.ctx.data.projects.find((p) => p.id === u.projectId)!.name,
    state: u.state,
    title: tomb ? null : u.title,
    milestoneKey: u.milestoneKey,
    audience: audienceView(cx, u),
    authorName: u.createdByName,
    at: u.state === 'withdrawn' ? u.withdrawnAt! : u.state === 'approved' ? u.approvedAt! : u.state === 'returned' ? u.decidedAt! : u.state === 'in_review' ? u.submittedAt! : u.updatedAt,
    mediaCount: tomb ? 0 : u.media.length,
    mine: isOwn(cx, u.createdBy),
    href: HREF.update(u.id),
  };
}

const mediaView = (m: StoredUpdate['media'][number]): UpdateMedia => ({ id: m.id, kind: m.kind, ...(m.imageKey ? { imageKey: m.imageKey } : {}), ...(m.name ? { name: m.name } : {}), ...(m.sizeBytes ? { sizeBytes: m.sizeBytes } : {}), alt: m.alt });

const ownUpdate = (cx: Cx, u: StoredUpdate) => isOwn(cx, u.createdBy) || isOwn(cx, u.submittedBy);

export function updateView(cx: Cx, u: StoredUpdate): UpdateView {
  const full = works(cx, u.projectId);
  const tomb = tombstoneFor(cx, u);
  const author = isOwn(cx, u.createdBy) && governs(cx, u.projectId, MANAGE);
  const reviewer = governs(cx, u.projectId, REVIEW);
  const decides = reviewer && u.state === 'in_review';
  return {
    id: u.id,
    ref: u.ref,
    project: projectRef(cx, u.projectId),
    state: u.state,
    ...(tomb ? {} : { title: u.title, body: u.body }),
    milestoneKey: u.milestoneKey,
    audience: audienceView(cx, u),
    media: tomb ? [] : u.media.map(mediaView),
    authorName: u.createdByName,
    createdAt: u.createdAt,
    ...(u.submittedAt ? { submittedAt: u.submittedAt } : {}),
    ...(u.decidedByName ? { decidedByName: u.decidedByName, decidedAt: u.decidedAt! } : {}),
    ...(full && u.decisionNote ? { decisionNote: u.decisionNote } : {}),
    ...(u.approvedAt ? { approvedAt: u.approvedAt } : {}),
    ...(u.withdrawnAt ? { withdrawn: { at: u.withdrawnAt, byName: u.withdrawnByName!, ...(full && u.withdrawReason ? { reason: u.withdrawReason } : {}) } } : {}),
    versions: full || isOwn(cx, u.createdBy) ? u.versions.map((v) => ({ n: v.n, at: v.at, byName: v.byName, title: v.title, reason: v.reason })) : [],
    history: historyFor(cx, u.projectId, u.history),
    mine: isOwn(cx, u.createdBy),
    full,
    can: {
      edit: author && may(UPDATE_FROM, 'edit', u.state),
      submit: author && may(UPDATE_FROM, 'submit', u.state),
      approve: decides && !ownUpdate(cx, u),
      return: decides && !ownUpdate(cx, u),
      withdraw: (author && may(UPDATE_FROM, 'withdraw', u.state)) || (reviewer && u.state === 'approved'),
    },
    ...(decides && ownUpdate(cx, u) ? { blocked: 'own_update' as const } : {}),
    policy: POLICY,
  };
}

// ---- project figures --------------------------------------------------------------------------------

/** Figures of one project, each counted over the records this reader may see (never anything hidden). */
export function projectFigures(cx: Cx, projectId: string): ConDashboardProject {
  const full = works(cx, projectId);
  const plan = planOf(cx, projectId);
  const ms = milestonesOf(cx, projectId);
  const updates = cx.st.updates.filter((u) => u.projectId === projectId && updateVisible(cx, u));
  const reports = cx.st.reports.filter((r) => r.projectId === projectId && reportVisible(cx, r));
  const latest = [...updates].filter((u) => u.state === 'approved').sort((a, b) => b.approvedAt!.localeCompare(a.approvedAt!))[0];
  return {
    project: projectRef(cx, projectId),
    progress: progressOf(cx, projectId),
    completion: completionOf(plan),
    milestones: ms.map((m) => milestoneRow(cx, m)),
    counts: {
      complete: ms.filter((m) => m.certified >= 100).length,
      total: ms.length,
      ...(full ? { awaiting: reports.filter((r) => r.state === 'submitted').length, inReview: updates.filter((u) => u.state === 'in_review').length, planRevision: openRevision(plan) ? 1 : 0 } : {}),
      approved: updates.filter((u) => u.state === 'approved').length,
      withdrawn: updates.filter((u) => u.state === 'withdrawn').length,
    },
    ...(latest ? { latest: updateSummary(cx, latest) } : {}),
    full,
  };
}

export { currentVersion, openRevision };
