import {
  CONSTRUCTION_IMAGE_KEYS,
  CONSTRUCTION_LIMITS as LIM,
  type ConKpiId,
  type ConstructionDashboard,
  type ConstructionImageKey,
  type ConstructionProjects,
  type MediaItem,
  type MediaTimeline,
  type MediaTombstone,
  type MilestonesView,
  type MilestoneView,
  type Permission,
  type ProjectConstructionOverview,
  type PublicationPreview,
  type ReportView,
  type UpdateOptions,
  type UpdatesList,
  type UpdateState,
  type UpdateView,
} from '@repo/contracts';
import { UPDATE_STATES } from '@repo/contracts';
import { can as holds, decideRecord, matches, notFound, projectRecord, refused, requires, type Handler, type HandlerContext } from '../../handler-types';
import { remember, replayOf } from '../../idempotency';
import { problem, stamp } from '../../society/handlers';
import { documentsStateForRead } from '../documents/state';
import { visibleDoc } from '../documents/views';
import { projectGoverned } from '../scope';
import { AUDIENCE_RULES_FOR, holdingsOf, publicationAudience } from './audience';
import { completionOf, isDate, may, REPORT_FROM, REVISION_FROM, UPDATE_FROM, weightsValid } from './rules';
import { nextId, nextRef, type StoredAudience, type StoredEvent, type StoredMedia, type StoredReport, type StoredUpdate } from './state';
import {
  CERTIFY,
  currentVersion,
  findMilestone,
  findReport,
  findUpdate,
  governs,
  listed,
  listedProjects,
  MANAGE,
  me,
  milestoneRow,
  milestonesOf,
  milestoneView,
  openRevision,
  planOf,
  planVersionsFor,
  planVersionView,
  POLICY,
  progressOf,
  projectFigures,
  projectRef,
  readCx,
  reportSummary,
  reportView,
  reportVisible,
  requireProject,
  REVIEW,
  updateSummary,
  updateView,
  updateVisible,
  VIEW,
  works,
  writeCx,
  type Cx,
} from './views';

/**
 * Gate E.10 mock API (plan §6 E.10 "Mock API"): the construction dashboard, milestones and their plan,
 * progress reports and certification, construction updates, the customer publication preview and the media
 * timeline; PRJ-008's project overview.
 *
 * The transport checks the `construction` module, the permission and the suspension class first (PRJ-008:
 * `projects` and `project.view`). Every changing handler then follows the plan §4.2 order: (1) practice
 * mode and the area's read permission (a maker sees what they make); (2) authority over the project and (4)
 * the id, together: an id out of the person's scope (another project, an unlicensed site such as Crescent
 * Bay Plaza, another organisation) answers exactly like one never issued; the person's authority over a
 * record they can see (their own draft); (3) the record's state; (5) maker ≠ checker by principal, refused
 * even for someone who holds both permissions; (6) validation of every field, all problems at once; then
 * the bound replay check (E.0 `idempotency.ts`) for creates; (7) mutate, then audit. A refusal changes
 * nothing (every negative test compares the store byte for byte).
 *
 * **Fail-closed owner decisions.** E-21: `POST /construction/updates/:id/publish` answers 409
 * `publication_not_enabled` after the scope checks, whatever the update's state; nothing here writes to the
 * buyer portal. E-20: certifying progress changes the milestone's certified figure and nothing else: no
 * instalment, demand, invoice or due date exists or changes here.
 */

type Body = Record<string, unknown>;
const body = (ctx: HandlerContext): Body => (ctx.req.body && typeof ctx.req.body === 'object' ? (ctx.req.body as Body) : {});
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const q = (ctx: HandlerContext, key: string) => {
  const v = ctx.req.query?.[key];
  return v === undefined ? '' : String(v).trim();
};
const path = (s: string) => new RegExp(`^${s.replace(':id', '(?<id>[\\w-]+)').replace(':sub', '(?<sub>[\\w-]+)')}$`);
const save = (cx: Cx) => cx.ctx.demo.save();
const who = (cx: Cx) => ({ by: me(cx).principalId, byName: me(cx).name });

// ---- refusals -----------------------------------------------------------------------------------

function refuse(ctx: HandlerContext, status: number, code: string, key: string, field?: string): never {
  problem(ctx, status, code, `construction:problems.${key}`, field ? { [field]: [{ code: `construction:problems.${key}` }] } : undefined);
}

/** Practice mode has no construction records: every change is refused (reads stay open). */
function official(ctx: HandlerContext): void {
  if (ctx.req.training) refuse(ctx, 403, 'training_not_supported', 'trainingNotSupported');
}

/** A change also needs the area's read permission: a maker sees what they make. */
function alsoNeeds(ctx: HandlerContext, ...permissions: Permission[]): void {
  for (const permission of permissions) if (!holds(ctx, permission)) refused({ allowed: false, reason: 'permission_missing' }, ctx.correlationId);
}

const stateConflict = (ctx: HandlerContext, key = 'stateConflict'): never => refuse(ctx, 409, 'state_conflict', key);
const separation = (ctx: HandlerContext, key: string): never => refuse(ctx, 403, 'separation_of_duties', key);
const notOwn = (ctx: HandlerContext): never => refuse(ctx, 403, 'not_own', 'notOwn');

/** Every field problem of a request, reported together (inline validation shows each one at its field). */
class Problems {
  readonly errors: Record<string, Array<{ code: string; params?: Record<string, string> }>> = {};
  add(field: string, code: string, params?: Record<string, string>) {
    (this.errors[field] ??= []).push({ code, ...(params ? { params } : {}) });
  }
  has(field: string) {
    return !!this.errors[field];
  }
  throwIfAny(ctx: HandlerContext) {
    if (Object.keys(this.errors).length) problem(ctx, 422, 'validation_failed', 'errors:validation.summary', this.errors);
  }
}

/** A text field: required unless optional; its length problem names the field's own limits (no parameters). */
function text(pr: Problems, field: string, raw: unknown, min: number, max: number, optional = false, length: LengthKey = 'reasonLength'): string {
  const v = str(raw);
  if (!v && optional) return '';
  if (!v) pr.add(field, 'forms:errors.required');
  else if (v.length < min || v.length > max) pr.add(field, `construction:errors.${length}`);
  return v;
}
type LengthKey = 'titleLength' | 'bodyLength' | 'altLength' | 'noteLength' | 'reasonLength';

const reasonOf = (ctx: HandlerContext, required: boolean, field = 'reason'): string => {
  const pr = new Problems();
  const v = text(pr, field, body(ctx)[field], required ? LIM.reasonMin : 0, LIM.reasonMax, !required, 'reasonLength');
  pr.throwIfAny(ctx);
  return v;
};

/** A whole percent from 1 to 100. */
function percentOf(pr: Problems, field: string, raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(str(raw));
  if (raw === undefined || raw === null || str(String(raw)) === '') pr.add(field, 'forms:errors.required');
  else if (!Number.isInteger(n) || n < 1 || n > 100) pr.add(field, 'construction:errors.percent');
  return Number.isInteger(n) ? n : 0;
}

/** An evidence document of the project the maker may open (E.13); hidden, unknown and another project's alike. */
function evidenceOf(cx: Cx, pr: Problems, raw: unknown, projectId: string, required: boolean): string | undefined {
  const id = str(raw);
  if (!id) {
    if (required) pr.add('evidenceDocumentId', 'construction:errors.evidenceRequired');
    return undefined;
  }
  const v = visibleDoc(cx.ctx, id, documentsStateForRead(cx.ctx));
  if (!v || v.doc.recordId !== projectId) {
    pr.add('evidenceDocumentId', 'construction:errors.unknownDocument');
    return undefined;
  }
  return id;
}

// ---- projects, dashboard, PRJ-008 ---------------------------------------------------------------

function projectsList(ctx: HandlerContext): ConstructionProjects {
  const cx = readCx(ctx);
  const ids = listedProjects(cx);
  return {
    projects: ids.map((id) => ({ ...projectRef(cx, id), progress: progressOf(cx, id), completion: completionOf(planOf(cx, id)) })),
    canCreate: ids.some((id) => governs(cx, id, MANAGE)),
    policy: POLICY,
  };
}

const U = (p: Record<string, string>) => `/backoffice/con/construction-update-list?${new URLSearchParams(p).toString()}`;
const M = (p: Record<string, string>) => `/backoffice/con/milestones?${new URLSearchParams(p).toString()}`;

function dashboard(ctx: HandlerContext): ConstructionDashboard {
  const cx = readCx(ctx);
  const named = q(ctx, 'project');
  const ids = listedProjects(cx);
  const selectedId = named ? requireProject(cx, named) : ids[0];
  const selected = selectedId ? projectFigures(cx, selectedId) : undefined;
  const kpis: ConstructionDashboard['kpis'] = [];
  if (selected) {
    const p = selected.project.id;
    const add = (id: ConKpiId, value: number | undefined, href: string) => {
      if (value !== undefined) kpis.push({ id, value, href });
    };
    add('complete', selected.counts.complete, M({ project: p, filter: 'complete' }));
    add('awaiting', selected.counts.awaiting, M({ project: p, filter: 'awaiting' }));
    add('plan_revision', selected.counts.planRevision, M({ project: p, tab: 'plan' }));
    add('in_review', selected.counts.inReview, U({ project: p, state: 'in_review' }));
    add('approved', selected.counts.approved, U({ project: p, state: 'approved' }));
    add('withdrawn', selected.counts.withdrawn, U({ project: p, state: 'withdrawn' }));
  }
  return {
    ...(selected ? { selected } : {}),
    portfolio: ids.map((id) => {
      const ms = milestonesOf(cx, id);
      return { project: projectRef(cx, id), progress: progressOf(cx, id), completion: completionOf(planOf(cx, id)), complete: ms.filter((m) => m.certified >= 100).length, total: ms.length };
    }),
    kpis,
    asOf: ctx.at,
    canCreate: ids.some((id) => governs(cx, id, MANAGE)),
    policy: POLICY,
  };
}

/** PRJ-008: the Projects area's view of one project's construction (the construction part checks its own module). */
function overview(ctx: HandlerContext): ProjectConstructionOverview {
  const cx = readCx(ctx);
  const id = ctx.params.id;
  const project = ctx.data.projects.find((p) => p.id === id);
  // The project itself: the Projects area's rule (unknown, hidden and another organisation's answer alike).
  if (!project || !projectGoverned(ctx, project.id, { module: 'projects', permission: 'project.view' })) notFound(ctx);
  const site = ctx.access?.tenant ? ctx.data.projects.find((p) => p.id === project.id)!.siteId : '';
  const ref = { ...projectRef(cx, project.id), siteName: site };
  const decision = decideRecord(ctx, 'construction', projectRecord(ctx, project.id), 'construction.view');
  const base = { project: ref, policy: POLICY };
  if (!decision.allowed) {
    const notInPlan = decision.reason === 'module_not_licensed' || decision.reason === 'site_not_licensed' || decision.reason === 'site_context_missing';
    return { ...base, construction: { state: notInPlan ? 'not_in_plan' : 'no_permission' } };
  }
  if (!governs(cx, project.id, VIEW)) return { ...base, construction: { state: 'no_plan' } };
  const f = projectFigures(cx, project.id);
  return {
    ...base,
    construction: { state: 'live', progress: f.progress, completion: f.completion, milestones: f.milestones, ...(f.latest ? { latest: f.latest } : {}), counts: f.counts, full: f.full, canCreate: governs(cx, project.id, MANAGE) },
  };
}

// ---- milestones and the plan --------------------------------------------------------------------

function milestonesView(cx: Cx, projectId: string): MilestonesView {
  const plan = planOf(cx, projectId);
  const full = works(cx, projectId);
  const open = full ? openRevision(plan) : undefined;
  return {
    project: projectRef(cx, projectId),
    progress: progressOf(cx, projectId),
    completion: completionOf(plan),
    plan: {
      current: currentVersion(plan).n,
      versions: planVersionsFor(cx, projectId)
        .filter((v) => v.state !== 'submitted')
        .map((v) => planVersionView(cx, projectId, v))
        .reverse(),
      ...(open ? { open: planVersionView(cx, projectId, open) } : {}),
    },
    milestones: milestonesOf(cx, projectId).map((m) => milestoneRow(cx, m)),
    reports: cx.st.reports
      .filter((r) => r.projectId === projectId && r.state !== 'draft' && r.state !== 'withdrawn' && reportVisible(cx, r))
      .sort((a, b) => (b.submittedAt ?? b.createdAt).localeCompare(a.submittedAt ?? a.createdAt))
      .map((r) => reportSummary(cx, r)),
    full,
    can: { manage: governs(cx, projectId, MANAGE), certify: governs(cx, projectId, CERTIFY) },
    policy: POLICY,
  };
}

function reviseInput(cx: Cx, projectId: string) {
  const b = body(cx.ctx);
  const pr = new Problems();
  const ids = milestonesOf(cx, projectId).map((m) => m.id);
  const raw = Array.isArray(b.lines) ? (b.lines as Body[]) : [];
  const lines = raw.slice(0, 20).map((l, i) => {
    const milestoneId = str(l?.milestoneId);
    // A milestone of another project (or one never issued) is the same field problem.
    if (!ids.includes(milestoneId)) pr.add(`lines.${i}.milestoneId`, 'construction:errors.unknownMilestone');
    const weight = typeof l?.weight === 'number' ? l.weight : Number(str(l?.weight));
    if (!Number.isInteger(weight) || weight < 1 || weight > 100) pr.add(`lines.${i}.weight`, 'construction:errors.weight');
    const plannedDate = str(l?.plannedDate);
    if (!plannedDate) pr.add(`lines.${i}.plannedDate`, 'forms:errors.required');
    else if (!isDate(plannedDate) || plannedDate < '2020-01-01' || plannedDate > '2040-12-31') pr.add(`lines.${i}.plannedDate`, 'construction:errors.date');
    return { milestoneId, weight: Number.isInteger(weight) ? weight : 0, plannedDate };
  });
  if (lines.length !== ids.length || new Set(lines.map((l) => l.milestoneId)).size !== ids.length || !ids.every((id) => lines.some((l) => l.milestoneId === id))) pr.add('lines', 'construction:errors.everyMilestone');
  else if (!weightsValid(lines.map((l) => l.weight))) pr.add('lines', 'construction:errors.weightsSum');
  const reason = text(pr, 'reason', b.reason, LIM.reasonMin, LIM.reasonMax);
  const cur = currentVersion(planOf(cx, projectId)).lines;
  if (!pr.has('lines') && lines.every((l) => cur.some((c) => c.milestoneId === l.milestoneId && c.weight === l.weight && c.plannedDate === l.plannedDate))) pr.add('lines', 'construction:errors.noChange');
  pr.throwIfAny(cx.ctx);
  const order = ids;
  return { lines: [...lines].sort((a, b2) => order.indexOf(a.milestoneId) - order.indexOf(b2.milestoneId)), reason };
}

function revisePlan(ctx: HandlerContext): MilestonesView {
  official(ctx);
  alsoNeeds(ctx, 'construction.view');
  const cx0 = readCx(ctx);
  const projectId = requireProject(cx0, ctx.params.id, MANAGE);
  const input = reviseInput(cx0, projectId);
  const again = replayOf(ctx, cx0.st.idempotency, { op: 'construction.plan.revise', target: projectId, input, stillAuthorized: () => governs(cx0, projectId, MANAGE) });
  if (again) return milestonesView(cx0, projectId);
  // One open revision per project (after the replay check: an identical replay returns the plan).
  if (openRevision(planOf(cx0, projectId))) stateConflict(ctx, 'revisionOpen');
  const cx = writeCx(cx0);
  const plan = planOf(cx, projectId);
  const at = stamp(ctx);
  const n = Math.max(...plan.versions.map((v) => v.n)) + 1;
  plan.versions.push({ n, state: 'submitted', lines: input.lines, reason: input.reason, at, preparedBy: me(cx).principalId, preparedByName: me(cx).name });
  plan.history.push({ at, ...who(cx), action: 'revision_submitted', values: { n: String(n) }, note: input.reason });
  remember(ctx, cx.st.idempotency, { op: 'construction.plan.revise', target: projectId, input }, `${projectId}:v${n}`);
  save(cx);
  return milestonesView(cx, projectId);
}

function revisionAction(action: 'approve' | 'reject' | 'withdraw') {
  return (ctx: HandlerContext): MilestonesView => {
    official(ctx);
    alsoNeeds(ctx, 'construction.view');
    const cx0 = readCx(ctx);
    const need = action === 'withdraw' ? MANAGE : CERTIFY;
    const projectId = requireProject(cx0, ctx.params.id, need);
    // The version is an id too: one the person may not see answers like one never issued.
    const n = Number(ctx.params.sub);
    const v0 = planVersionsFor(cx0, projectId).find((v) => v.n === n && v.preparedBy);
    if (!v0) notFound(ctx);
    if (action === 'withdraw' && v0.preparedBy !== me(cx0).principalId) notOwn(ctx);
    if (!may(REVISION_FROM, action, v0.state)) stateConflict(ctx);
    if (action !== 'withdraw' && v0.preparedBy === me(cx0).principalId) separation(ctx, 'ownRevision');
    const note = reasonOf(ctx, action === 'reject', 'note');
    const cx = writeCx(cx0);
    const plan = planOf(cx, projectId);
    const v = plan.versions.find((x) => x.n === n)!;
    const at = stamp(ctx);
    if (action === 'approve') {
      const before = currentVersion(plan);
      before.state = 'superseded';
      Object.assign(v, { state: 'approved', decidedBy: me(cx).principalId, decidedByName: me(cx).name, decidedAt: at, ...(note ? { decisionNote: note } : {}) });
    } else if (action === 'reject') Object.assign(v, { state: 'rejected', decidedBy: me(cx).principalId, decidedByName: me(cx).name, decidedAt: at, decisionNote: note });
    else Object.assign(v, { state: 'withdrawn' });
    plan.history.push({ at, ...who(cx), action: `revision_${action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'withdrawn'}`, values: { n: String(n) }, ...(note ? { note } : {}) });
    save(cx);
    return milestonesView(cx, projectId);
  };
}

// ---- progress reports and certification ----------------------------------------------------------

function createReport(ctx: HandlerContext): ReportView {
  official(ctx);
  alsoNeeds(ctx, 'construction.view');
  const cx0 = readCx(ctx);
  const m = findMilestone(cx0, ctx.params.id, MANAGE);
  const b = body(ctx);
  const pr = new Problems();
  const progress = percentOf(pr, 'progress', b.progress);
  if (!pr.has('progress') && progress <= m.certified) pr.add('progress', 'construction:errors.progressNotAbove');
  const note = text(pr, 'note', b.note, 0, LIM.noteMax, true, 'noteLength');
  const evidenceDocumentId = evidenceOf(cx0, pr, b.evidenceDocumentId, m.projectId, false);
  pr.throwIfAny(ctx);
  const input = { milestoneId: m.id, progress, note, evidenceDocumentId: evidenceDocumentId ?? null };
  const again = replayOf(ctx, cx0.st.idempotency, { op: 'construction.report.create', target: m.id, input, stillAuthorized: () => governs(cx0, m.projectId, MANAGE) });
  if (again) return reportView(cx0, findReport(cx0, again));
  // State that depends on other records, after the replay check (an identical replay returns its record): a
  // milestone already complete; one open report per milestone and maker.
  if (m.certified >= 100) stateConflict(ctx, 'milestoneComplete');
  const mine = me(cx0).principalId;
  if (cx0.st.reports.some((r) => r.milestoneId === m.id && r.createdBy === mine && ['draft', 'submitted', 'returned'].includes(r.state))) stateConflict(ctx, 'reportOpen');
  const cx = writeCx(cx0);
  const at = stamp(ctx);
  const r: StoredReport = {
    id: nextId(cx.st, 'cmc'),
    ref: nextRef(ctx, cx.st, m.projectId, 'report', ctx.at),
    projectId: m.projectId,
    milestoneId: m.id,
    progress,
    previous: m.certified,
    ...(evidenceDocumentId ? { evidenceDocumentId } : {}),
    ...(note ? { note } : {}),
    state: 'draft',
    createdBy: me(cx).principalId,
    createdByName: me(cx).name,
    createdAt: at,
    history: [{ at, ...who(cx), action: 'report_drafted', values: { progress: String(progress) } }, ...(evidenceDocumentId ? [{ at, ...who(cx), action: 'evidence_attached' }] : [])],
  };
  cx.st.reports.push(r);
  remember(ctx, cx.st.idempotency, { op: 'construction.report.create', target: m.id, input }, r.id);
  save(cx);
  return reportView(cx, r);
}

function reportAction(action: 'attach' | 'submit' | 'withdraw' | 'certify' | 'return') {
  return (ctx: HandlerContext): ReportView => {
    official(ctx);
    alsoNeeds(ctx, 'construction.view');
    const cx0 = readCx(ctx);
    const checker = action === 'certify' || action === 'return';
    // (2)+(4): the report must be one this person may see for this work; otherwise exactly like never issued.
    const r0 = findReport(cx0, ctx.params.id, checker ? CERTIFY : MANAGE);
    const mine = me(cx0).principalId;
    // The maker's own report only (a colleague's submitted report is visible to them, so this names nothing new).
    if (!checker && r0.createdBy !== mine) notOwn(ctx);
    // (3) state.
    if (!may(REPORT_FROM, action, r0.state)) stateConflict(ctx);
    // (5) maker ≠ checker, by principal (also for a person who holds both permissions).
    if (checker && (r0.createdBy === mine || r0.submittedBy === mine)) separation(ctx, 'ownReport');
    const m0 = cx0.st.milestones.find((x) => x.id === r0.milestoneId)!;
    // (6) validation.
    const b = body(ctx);
    const pr = new Problems();
    let documentId: string | undefined;
    let note = '';
    if (action === 'attach') documentId = evidenceOf(cx0, pr, b.documentId, r0.projectId, true);
    if (action === 'submit') evidenceOf(cx0, pr, r0.evidenceDocumentId, r0.projectId, true);
    if (action === 'certify') {
      // The certifier must be able to open the evidence (E.13: document.view and the project).
      if (!r0.evidenceDocumentId) pr.add('evidenceDocumentId', 'construction:errors.evidenceRequired');
      else {
        const v = visibleDoc(ctx, r0.evidenceDocumentId, documentsStateForRead(ctx));
        if (!v || v.doc.recordId !== r0.projectId) pr.add('evidenceDocumentId', 'construction:errors.evidenceNotVisible');
      }
    }
    if (action === 'certify') note = text(pr, 'note', b.note, 0, LIM.noteMax, true, 'noteLength');
    if (action === 'return') note = text(pr, 'note', b.note, LIM.reasonMin, LIM.reasonMax);
    if (action === 'withdraw') note = text(pr, 'note', b.note, r0.submittedAt ? LIM.reasonMin : 0, LIM.reasonMax, !r0.submittedAt);
    pr.throwIfAny(ctx);
    // State that depends on other records: one submitted report per milestone; a figure above the certified one.
    if (action === 'submit' && cx0.st.reports.some((x) => x.milestoneId === r0.milestoneId && x.id !== r0.id && x.state === 'submitted')) stateConflict(ctx, 'reportPending');
    if ((action === 'submit' || action === 'certify') && r0.progress <= m0.certified) stateConflict(ctx, 'progressStale');
    // (7) mutate, then audit.
    const cx = writeCx(cx0);
    const r = cx.st.reports.find((x) => x.id === r0.id)!;
    const at = stamp(ctx);
    const actor = who(cx);
    if (action === 'attach') {
      r.evidenceDocumentId = documentId!;
      r.history.push({ at, ...actor, action: 'evidence_attached' });
    }
    if (action === 'submit') {
      Object.assign(r, { state: 'submitted', submittedBy: actor.by, submittedByName: actor.byName, submittedAt: at });
      r.history.push({ at, ...actor, action: 'report_submitted', values: { progress: String(r.progress) } });
    }
    if (action === 'withdraw') {
      r.state = 'withdrawn';
      r.history.push({ at, ...actor, action: 'report_withdrawn', ...(note ? { note } : {}) });
    }
    if (action === 'return') {
      Object.assign(r, { state: 'returned', decidedBy: actor.by, decidedByName: actor.byName, decidedAt: at, decisionNote: note });
      r.history.push({ at, ...actor, action: 'report_returned', note });
    }
    if (action === 'certify') {
      Object.assign(r, { state: 'certified', decidedBy: actor.by, decidedByName: actor.byName, decidedAt: at, ...(note ? { decisionNote: note } : {}) });
      r.history.push({ at, ...actor, action: 'report_certified', values: { progress: String(r.progress) }, ...(note ? { note } : {}) });
      // Progress comes from certified milestones only. E-20: nothing else changes (no instalment, demand,
      // invoice or due date exists in this area, and none elsewhere is touched).
      const m = cx.st.milestones.find((x) => x.id === r.milestoneId)!;
      Object.assign(m, { certified: r.progress, certifiedAt: at, certifiedBy: actor.by, certifiedByName: actor.byName, certifiedReportId: r.id });
      m.history.push({ at, ...actor, action: 'progress_certified', values: { progress: String(r.progress), ref: r.ref } });
    }
    save(cx);
    return reportView(cx, r);
  };
}

// ---- construction updates ---------------------------------------------------------------------------

function updateOptions(ctx: HandlerContext): UpdateOptions {
  const cx = readCx(ctx);
  return {
    projects: listedProjects(cx)
      .filter((id) => governs(cx, id, MANAGE))
      .map((id) => ({ ...projectRef(cx, id), milestones: milestonesOf(cx, id).map((m) => m.key) })),
    images: [...CONSTRUCTION_IMAGE_KEYS],
  };
}

const IMAGE_NAME = /\.(jpe?g|png|webp)$/i;

/** Every field of an update (create or edit), validated together; ids out of scope answer like never issued. */
function updateInput(cx: Cx, projectId: string, b: Body) {
  const pr = new Problems();
  const a = (b.audience ?? {}) as Body;
  let audience: StoredAudience = { kind: 'project' };
  if (str(a.kind) === 'tower') {
    const towerId = str(a.towerId);
    if (!towerId) pr.add('audience.towerId', 'forms:errors.required');
    else if (!cx.ctx.data.towers.some((t) => t.id === towerId && t.projectId === projectId)) pr.add('audience.towerId', 'construction:errors.unknownTower');
    audience = { kind: 'tower', towerId };
  } else if (str(a.kind) !== 'project') pr.add('audience.kind', 'construction:errors.audience');
  const keys = milestonesOf(cx, projectId).map((m) => m.key);
  const milestoneKey = str(b.milestoneKey) as StoredUpdate['milestoneKey'];
  if (!milestoneKey) pr.add('milestoneKey', 'forms:errors.required');
  else if (!keys.includes(milestoneKey)) pr.add('milestoneKey', 'construction:errors.unknownMilestone');
  const title = text(pr, 'title', b.title, LIM.titleMin, LIM.titleMax, false, 'titleLength');
  const bodyText = text(pr, 'body', b.body, LIM.bodyMin, LIM.bodyMax, false, 'bodyLength');
  const raw = Array.isArray(b.media) ? (b.media as Body[]) : [];
  if (raw.length > LIM.mediaMax) pr.add('media', 'construction:errors.mediaMax');
  const media = raw.slice(0, LIM.mediaMax).map((m, i): Omit<StoredMedia, 'id'> => {
    const alt = text(pr, `media.${i}.alt`, m?.alt, LIM.altMin, LIM.altMax, false, 'altLength');
    if (str(m?.kind) === 'library') {
      const imageKey = str(m?.imageKey) as ConstructionImageKey;
      if (!(CONSTRUCTION_IMAGE_KEYS as readonly string[]).includes(imageKey)) pr.add(`media.${i}.imageKey`, 'construction:errors.image');
      return { kind: 'library', imageKey, alt };
    }
    if (str(m?.kind) === 'upload') {
      const name = str(m?.name);
      const sizeBytes = Number(m?.sizeBytes);
      if (!name || name.length > 120 || !IMAGE_NAME.test(name)) pr.add(`media.${i}.name`, 'construction:errors.uploadType');
      if (!Number.isInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > LIM.uploadBytes) pr.add(`media.${i}.name`, 'construction:errors.uploadSize');
      return { kind: 'upload', name, sizeBytes: Number.isInteger(sizeBytes) ? sizeBytes : 0, alt };
    }
    pr.add(`media.${i}.kind`, 'construction:errors.mediaKind');
    return { kind: 'library', alt };
  });
  pr.throwIfAny(cx.ctx);
  return { audience, milestoneKey, title, body: bodyText, media };
}

function createUpdate(ctx: HandlerContext): UpdateView {
  official(ctx);
  alsoNeeds(ctx, 'construction.view');
  const cx0 = readCx(ctx);
  const b = body(ctx);
  const projectId = requireProject(cx0, str(b.projectId) || undefined, MANAGE);
  const fields = updateInput(cx0, projectId, b);
  const submit = b.submit === true;
  const input = { projectId, ...fields, submit };
  const again = replayOf(ctx, cx0.st.idempotency, { op: 'construction.update.create', target: projectId, input, stillAuthorized: () => governs(cx0, projectId, MANAGE) });
  if (again) return updateView(cx0, findUpdate(cx0, again));
  const cx = writeCx(cx0);
  const at = stamp(ctx);
  const actor = who(cx);
  const id = nextId(cx.st, 'cup');
  const u: StoredUpdate = {
    id,
    ref: nextRef(ctx, cx.st, projectId, 'update', ctx.at),
    projectId,
    ...fields,
    media: fields.media.map((m) => ({ ...m, id: nextId(cx.st, 'cmd') })),
    state: submit ? 'in_review' : 'draft',
    createdBy: actor.by,
    createdByName: actor.byName,
    createdAt: at,
    updatedAt: at,
    ...(submit ? { submittedBy: actor.by, submittedByName: actor.byName, submittedAt: at } : {}),
    versions: [{ n: 1, at, ...actor, title: fields.title, reason: 'first_draft' }],
    history: [{ at, ...actor, action: 'update_drafted' }, ...(submit ? [{ at, ...actor, action: 'update_submitted' }] : [])],
  };
  cx.st.updates.push(u);
  remember(ctx, cx.st.idempotency, { op: 'construction.update.create', target: projectId, input }, id);
  save(cx);
  return updateView(cx, u);
}

function editUpdate(ctx: HandlerContext): UpdateView {
  official(ctx);
  alsoNeeds(ctx, 'construction.view');
  const cx0 = readCx(ctx);
  const u0 = findUpdate(cx0, ctx.params.id, MANAGE);
  if (u0.createdBy !== me(cx0).principalId) notOwn(ctx);
  if (!may(UPDATE_FROM, 'edit', u0.state)) stateConflict(ctx);
  const fields = updateInput(cx0, u0.projectId, body(ctx));
  const same = JSON.stringify({ a: u0.audience, k: u0.milestoneKey, t: u0.title, b: u0.body, m: u0.media.map(({ id: _id, ...m }) => m) }) === JSON.stringify({ a: fields.audience, k: fields.milestoneKey, t: fields.title, b: fields.body, m: fields.media });
  if (same) refuse(ctx, 422, 'validation_failed', 'noChange', 'title');
  const cx = writeCx(cx0);
  const u = cx.st.updates.find((x) => x.id === u0.id)!;
  const at = stamp(ctx);
  const actor = who(cx);
  const keep = new Map(u.media.map((m) => [JSON.stringify({ ...m, id: undefined }), m.id]));
  Object.assign(u, { ...fields, media: fields.media.map((m) => ({ ...m, id: keep.get(JSON.stringify({ ...m, id: undefined })) ?? nextId(cx.st, 'cmd') })), updatedAt: at });
  u.versions.push({ n: u.versions.length + 1, at, ...actor, title: fields.title, reason: 'edited' });
  u.history.push({ at, ...actor, action: 'update_edited', values: { n: String(u.versions.length) } });
  save(cx);
  return updateView(cx, u);
}

function updateAction(action: 'submit' | 'approve' | 'return' | 'withdraw') {
  return (ctx: HandlerContext): UpdateView => {
    official(ctx);
    alsoNeeds(ctx, 'construction.view');
    const cx0 = readCx(ctx);
    const reviewer = action === 'approve' || action === 'return';
    const u0 = findUpdate(cx0, ctx.params.id, reviewer ? REVIEW : VIEW);
    const mine = me(cx0).principalId;
    if (action === 'submit' && (u0.createdBy !== mine || !governs(cx0, u0.projectId, MANAGE))) notOwn(ctx);
    if (action === 'withdraw') {
      // The author may withdraw their own update; a reviewer may take down an approved one (it leaves a tombstone).
      const author = u0.createdBy === mine && governs(cx0, u0.projectId, MANAGE);
      const takeDown = governs(cx0, u0.projectId, REVIEW) && u0.state === 'approved';
      if (!author && !takeDown) notOwn(ctx);
    }
    if (!may(UPDATE_FROM, action, u0.state)) stateConflict(ctx);
    if (reviewer && (u0.createdBy === mine || u0.submittedBy === mine)) separation(ctx, 'ownUpdate');
    const note = action === 'return' ? reasonOf(ctx, true, 'note') : action === 'withdraw' ? reasonOf(ctx, u0.state !== 'draft', 'note') : action === 'approve' ? reasonOf(ctx, false, 'note') : '';
    const cx = writeCx(cx0);
    const u = cx.st.updates.find((x) => x.id === u0.id)!;
    const at = stamp(ctx);
    const actor = who(cx);
    const event: StoredEvent = { at, ...actor, action: `update_${action === 'submit' ? 'submitted' : action === 'approve' ? 'approved' : action === 'return' ? 'returned' : 'withdrawn'}`, ...(note ? { note } : {}) };
    if (action === 'submit') Object.assign(u, { state: 'in_review', submittedBy: actor.by, submittedByName: actor.byName, submittedAt: at });
    if (action === 'approve') Object.assign(u, { state: 'approved', decidedBy: actor.by, decidedByName: actor.byName, decidedAt: at, approvedAt: at, approvedByName: actor.byName, ...(note ? { decisionNote: note } : {}) });
    if (action === 'return') Object.assign(u, { state: 'returned', decidedBy: actor.by, decidedByName: actor.byName, decidedAt: at, decisionNote: note });
    if (action === 'withdraw') Object.assign(u, { state: 'withdrawn', withdrawnAt: at, withdrawnBy: actor.by, withdrawnByName: actor.byName, ...(note ? { withdrawReason: note } : {}) });
    u.history.push(event);
    save(cx);
    return updateView(cx, u);
  };
}

/** E-21 (fail-closed): publishing to buyers is not enabled. Refused after the scope checks; nothing changes. */
function publishUpdate(ctx: HandlerContext): never {
  official(ctx);
  alsoNeeds(ctx, 'construction.view');
  const cx = readCx(ctx);
  findUpdate(cx, ctx.params.id, REVIEW);
  refuse(ctx, 409, 'publication_not_enabled', 'publicationNotEnabled');
}

function updatesList(ctx: HandlerContext): UpdatesList {
  const cx = readCx(ctx);
  const named = q(ctx, 'project');
  const ids = named ? [requireProject(cx, named)] : listedProjects(cx);
  const term = q(ctx, 'q');
  const visible = cx.st.updates.filter((u) => ids.includes(u.projectId) && updateVisible(cx, u) && (!term || matches(term, u.ref, u.title)));
  const full = ids.some((id) => works(cx, id));
  const states: UpdateState[] = full ? [...UPDATE_STATES] : ['approved', 'withdrawn'];
  const groups: UpdatesList['groups'] = {};
  for (const s of states) {
    groups[s] = visible
      .filter((u) => u.state === s)
      .map((u) => updateSummary(cx, u))
      .sort((a, b) => b.at.localeCompare(a.at) || b.ref.localeCompare(a.ref));
  }
  return {
    projects: listedProjects(cx).map((id) => projectRef(cx, id)),
    ...(named ? { project: projectRef(cx, ids[0]!) } : {}),
    groups,
    states,
    full,
    canCreate: ids.some((id) => governs(cx, id, MANAGE)),
    policy: POLICY,
  };
}

function preview(ctx: HandlerContext): PublicationPreview {
  const cx = readCx(ctx);
  const u = findUpdate(cx, ctx.params.id);
  const view = updateView(cx, u);
  const plan = planOf(cx, u.projectId);
  const milestones = milestonesOf(cx, u.projectId).map((m) => {
    const row = milestoneRow(cx, m);
    return { key: m.key, progress: row.certified, date: row.plannedDate };
  });
  const library = u.media.filter((m) => m.kind === 'library' && m.imageKey);
  const shown = u.state !== 'withdrawn';
  const scope = { projectId: u.projectId, ...(u.audience.kind === 'tower' ? { towerId: u.audience.towerId } : {}) };
  return {
    update: view,
    buyerView: {
      projectName: projectRef(cx, u.projectId).name,
      progress: progressOf(cx, u.projectId),
      completion: completionOf(plan),
      milestones,
      updates: shown ? [{ id: u.id, at: u.approvedAt ?? u.submittedAt ?? u.updatedAt, title: u.title, body: u.body, ...(library[0]?.imageKey ? { imageKey: library[0].imageKey } : {}), milestone: u.milestoneKey }] : [],
    },
    audience: { rules: AUDIENCE_RULES_FOR(scope), scope: view.audience, count: publicationAudience(holdingsOf(ctx.data), scope, ctx.at).count, source: 'verified_links' },
    notShown: { libraryPhotos: shown ? Math.max(0, library.length - 1) : 0, uploads: shown ? u.media.filter((m) => m.kind === 'upload').length : 0 },
    policy: POLICY,
  };
}

function mediaTimeline(ctx: HandlerContext): MediaTimeline {
  const cx = readCx(ctx);
  const named = q(ctx, 'project');
  const ids = named ? [requireProject(cx, named)] : listedProjects(cx);
  const items: Array<MediaItem | MediaTombstone> = [];
  for (const u of cx.st.updates) {
    // Only media a second person approved for publication; a withdrawal leaves a tombstone in their place.
    if (!ids.includes(u.projectId) || !u.approvedAt || !updateVisible(cx, u)) continue;
    const projectName = projectRef(cx, u.projectId).name;
    const href = updateSummary(cx, u).href;
    if (u.state === 'withdrawn') {
      const full = works(cx, u.projectId);
      items.push({ kind: 'tombstone', id: `tomb_${u.id}`, updateId: u.id, updateRef: u.ref, projectId: u.projectId, projectName, withdrawnAt: u.withdrawnAt!, withdrawnByName: u.withdrawnByName!, ...(full && u.withdrawReason ? { reason: u.withdrawReason } : {}), mediaCount: u.media.length, href });
      continue;
    }
    const audience = updateSummary(cx, u).audience;
    for (const m of u.media) {
      items.push({ kind: 'media', id: m.id, updateId: u.id, updateRef: u.ref, projectId: u.projectId, projectName, milestoneKey: u.milestoneKey, audience, title: u.title, media: { id: m.id, kind: m.kind, ...(m.imageKey ? { imageKey: m.imageKey } : {}), ...(m.name ? { name: m.name } : {}), ...(m.sizeBytes ? { sizeBytes: m.sizeBytes } : {}), alt: m.alt }, approvedAt: u.approvedAt, approvedByName: u.approvedByName!, href });
    }
  }
  const dateOf = (i: MediaItem | MediaTombstone) => (i.kind === 'media' ? i.approvedAt : i.withdrawnAt);
  items.sort((a, b) => dateOf(b).localeCompare(dateOf(a)) || a.id.localeCompare(b.id));
  return {
    projects: listedProjects(cx).map((id) => projectRef(cx, id)),
    ...(named ? { project: projectRef(cx, ids[0]!) } : {}),
    items,
    full: ids.some((id) => works(cx, id)),
    policy: POLICY,
  };
}

// ---- registration -------------------------------------------------------------------------------

const read = (permission: Permission | readonly Permission[]) => requires('construction', permission, 'history_read');
const write = (permission: Permission | readonly Permission[]) => requires('construction', permission, 'operational');

export const CONSTRUCTION_HANDLERS: readonly Handler[] = [
  { method: 'GET', pattern: path('/construction/projects'), access: read('construction.view'), handle: projectsList },
  { method: 'GET', pattern: path('/construction/dashboard'), access: read('construction.view'), handle: dashboard },
  // PRJ-008 lives in the Projects area: its own module and permission; the construction part is decided inside.
  { method: 'GET', pattern: path('/construction/overview/:id'), access: requires('projects', 'project.view', 'history_read'), handle: overview },
  { method: 'GET', pattern: path('/construction/projects/:id/milestones'), access: read('construction.view'), handle: (ctx) => milestonesView(readCx(ctx), requireProject(readCx(ctx), ctx.params.id)) },
  { method: 'POST', pattern: path('/construction/projects/:id/plan'), access: write('construction.manage'), handle: revisePlan },
  { method: 'POST', pattern: path('/construction/projects/:id/plan/:sub/approve'), access: write('construction.certify'), handle: revisionAction('approve') },
  { method: 'POST', pattern: path('/construction/projects/:id/plan/:sub/reject'), access: write('construction.certify'), handle: revisionAction('reject') },
  { method: 'POST', pattern: path('/construction/projects/:id/plan/:sub/withdraw'), access: write('construction.manage'), handle: revisionAction('withdraw') },
  { method: 'GET', pattern: path('/construction/milestones/:id'), access: read('construction.view'), handle: (ctx): MilestoneView => milestoneView(readCx(ctx), findMilestone(readCx(ctx), ctx.params.id)) },
  { method: 'POST', pattern: path('/construction/milestones/:id/reports'), access: write('construction.manage'), handle: createReport },
  { method: 'GET', pattern: path('/construction/reports/:id'), access: read('construction.view'), handle: (ctx) => reportView(readCx(ctx), findReport(readCx(ctx), ctx.params.id)) },
  { method: 'POST', pattern: path('/construction/reports/:id/evidence'), access: write('construction.manage'), handle: reportAction('attach') },
  { method: 'POST', pattern: path('/construction/reports/:id/submit'), access: write('construction.manage'), handle: reportAction('submit') },
  { method: 'POST', pattern: path('/construction/reports/:id/withdraw'), access: write('construction.manage'), handle: reportAction('withdraw') },
  { method: 'POST', pattern: path('/construction/reports/:id/certify'), access: write('construction.certify'), handle: reportAction('certify') },
  { method: 'POST', pattern: path('/construction/reports/:id/return'), access: write('construction.certify'), handle: reportAction('return') },
  { method: 'GET', pattern: path('/construction/updates/options'), access: read('construction.manage'), handle: updateOptions },
  { method: 'GET', pattern: path('/construction/updates'), access: read('construction.view'), handle: updatesList },
  { method: 'POST', pattern: path('/construction/updates'), access: write('construction.manage'), handle: createUpdate },
  { method: 'GET', pattern: path('/construction/updates/:id/preview'), access: read('construction.view'), handle: preview },
  { method: 'GET', pattern: path('/construction/updates/:id'), access: read('construction.view'), handle: (ctx) => updateView(readCx(ctx), findUpdate(readCx(ctx), ctx.params.id)) },
  { method: 'POST', pattern: path('/construction/updates/:id/edit'), access: write('construction.manage'), handle: editUpdate },
  { method: 'POST', pattern: path('/construction/updates/:id/submit'), access: write('construction.manage'), handle: updateAction('submit') },
  { method: 'POST', pattern: path('/construction/updates/:id/approve'), access: write('construction.publication.approve'), handle: updateAction('approve') },
  { method: 'POST', pattern: path('/construction/updates/:id/return'), access: write('construction.publication.approve'), handle: updateAction('return') },
  { method: 'POST', pattern: path('/construction/updates/:id/withdraw'), access: write(['construction.manage', 'construction.publication.approve']), handle: updateAction('withdraw') },
  { method: 'POST', pattern: path('/construction/updates/:id/publish'), access: write('construction.publication.approve'), handle: publishUpdate },
  { method: 'GET', pattern: path('/construction/media'), access: read('construction.view'), handle: mediaTimeline },
];

/** Unused export guard: the listed-project helper is also the registry's (records.ts). */
export const CONSTRUCTION_LISTED = listed;
