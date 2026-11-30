import type { ActivityGroup, ActivityItem, ModuleKey, RecordRef, RelatedGroup, TaskItem, TaskKind, WorkspaceRecordType } from '@repo/contracts';
import { can, matches, type HandlerContext } from '../../handler-types';
import { developerState } from '../state';
import type { RecordProvider } from '../workspace/records';
import { constructionState, type StoredEvent } from './state';
import { CERTIFY, evidenceView, governs, hrefOf, listed, openRevision, planOf, projectRef, REVIEW, reportVisible, updateVisible, works, type Cx } from './views';

/**
 * Gate E.10 (candidate): construction records in E.13's record registry, so unified search, related records,
 * favourites, recent records, tasks and projected activity reach them.
 *
 * Kinds (each opens a screen at `?record=<id>`):
 *   milestone (`cms_`, CON-002 Milestones) · certification (`cmc_`, a progress report on CON-002) ·
 *   construction_update (`cup_`, CON-005 Customer publication preview, the update's record page).
 * Not registered: update media (`cmd_`). They have no address of their own (they live on CON-006, inside
 * their update), so nothing could open them as a record.
 *
 * Every answer uses E.10's own record rule (`views.ts`, built on E.0's canonical scope): the project named by
 * the record, construction licensed for its site (Crescent Bay Plaza is refused like another organisation's),
 * drafts for their maker only, submitted work for the people who work the project, and certified reports and
 * approved updates (and their tombstones) for every construction reader. `resolve` returns null for an id
 * never issued and for one the reader may not open alike (no oracle), worked out per request, so a revoked
 * grant hides every search hit, favourite, recent record, task and activity entry at once. A reference
 * carries the record's own facts only (reference, project, state), never a reported (uncertified) figure.
 */

const READ: HandlerContext['suspension'] = 'history_read';

/** The reader's construction records, read for a record question (reads store nothing). */
function cxOf(ctx: HandlerContext, suspension: HandlerContext['suspension'] = READ): Cx | null {
  return developerState(ctx) ? { ctx: { ...ctx, suspension }, st: constructionState(ctx) } : null;
}

const projectOf = (cx: Cx, projectId: string) => {
  const p = projectRef(cx, projectId);
  return { id: p.id, name: p.name };
};

type Kind = 'milestone' | 'certification' | 'construction_update';
const PREFIX: Record<Kind, string> = { milestone: 'cms_', certification: 'cmc_', construction_update: 'cup_' };
const kindOf = (id: string): Kind | undefined => (Object.keys(PREFIX) as Kind[]).find((k) => id.startsWith(PREFIX[k]));

const mOf = (cx: Cx, id: string) => cx.st.milestones.find((m) => m.id === id);

/** One record, as the reader may see it, or null (never issued and hidden answer alike). */
function resolveIn(cx: Cx, kind: Kind, id: string): RecordRef | null {
  if (kind === 'milestone') {
    const m = mOf(cx, id);
    if (!m || !governs(cx, m.projectId, { module: 'construction', permission: 'construction.view' })) return null;
    return { type: 'milestone', id: m.id, ref: m.ref, title: projectOf(cx, m.projectId).name, subtitleKey: `construction:milestone.${m.key}`, href: hrefOf.milestones(m.projectId, m.id), module: 'construction', project: projectOf(cx, m.projectId), favouritable: true };
  }
  if (kind === 'certification') {
    const r = cx.st.reports.find((x) => x.id === id);
    if (!r || !reportVisible(cx, r)) return null;
    const m = mOf(cx, r.milestoneId)!;
    return { type: 'certification', id: r.id, ref: r.ref, title: `${projectOf(cx, r.projectId).name} · ${m.ref}`, subtitleKey: `construction:reportState.${r.state}`, href: hrefOf.milestones(r.projectId, r.id), module: 'construction', project: projectOf(cx, r.projectId), favouritable: true };
  }
  const u = cx.st.updates.find((x) => x.id === id);
  if (!u || !updateVisible(cx, u)) return null;
  // A narrow reader's tombstone keeps its reference only (the content was withdrawn).
  const tomb = u.state === 'withdrawn' && !works(cx, u.projectId) && u.createdBy !== cx.ctx.persona?.principalId;
  return { type: 'construction_update', id: u.id, ref: u.ref, title: tomb ? u.ref : u.title, subtitleKey: `construction:updateState.${u.state}`, href: hrefOf.update(u.id), module: 'construction', project: projectOf(cx, u.projectId), favouritable: true };
}

/** A construction record for the reader (the registry's answer for these prefixes), or null. */
export function resolveConstruction(ctx: HandlerContext, id: string): RecordRef | null {
  const kind = kindOf(id);
  const cx = kind ? cxOf(ctx) : null;
  return kind && cx ? resolveIn(cx, kind, id) : null;
}

// ---- related records: each one resolved for the reader --------------------------------------------

const RELATED_LIMIT = 5;
const group = (type: WorkspaceRecordType, relation: string, refs: ReadonlyArray<RecordRef | null>): RelatedGroup[] => {
  const items = refs.filter((r): r is RecordRef => !!r);
  return items.length ? [{ type, relationKey: `workspace:hub.related.rel.${relation}`, items: items.slice(0, RELATED_LIMIT), more: items.length > RELATED_LIMIT }] : [];
};

function relatedOf(ctx: HandlerContext, id: string): RelatedGroup[] {
  const kind = kindOf(id);
  const cx = kind ? cxOf(ctx) : null;
  if (!kind || !cx || !resolveIn(cx, kind, id)) return [];
  if (kind === 'milestone') {
    const reports = [...cx.st.reports].filter((r) => r.milestoneId === id).reverse();
    const m = mOf(cx, id)!;
    const updates = [...cx.st.updates].filter((u) => u.projectId === m.projectId && u.milestoneKey === m.key).reverse();
    return [...group('certification', 'progressReports', reports.map((r) => resolveIn(cx, 'certification', r.id))), ...group('construction_update', 'constructionUpdates', updates.map((u) => resolveIn(cx, 'construction_update', u.id)))];
  }
  if (kind === 'certification') {
    const r = cx.st.reports.find((x) => x.id === id)!;
    return group('milestone', 'milestone', [resolveIn(cx, 'milestone', r.milestoneId)]);
  }
  const u = cx.st.updates.find((x) => x.id === id)!;
  const m = cx.st.milestones.find((x) => x.projectId === u.projectId && x.key === u.milestoneKey);
  return m ? group('milestone', 'milestone', [resolveIn(cx, 'milestone', m.id)]) : [];
}

// ---- the providers ----------------------------------------------------------------------------------

const readsConstruction = (ctx: HandlerContext) => can(ctx, 'construction.view', READ) && !!developerState(ctx);

function provider(type: Kind, list: (cx: Cx) => RecordRef[], terms: (cx: Cx, r: RecordRef) => Array<string | undefined>): RecordProvider {
  return {
    type,
    owns: (id) => id.startsWith(PREFIX[type]),
    resolve: (ctx, id) => {
      const cx = cxOf(ctx);
      return cx ? resolveIn(cx, type, id) : null;
    },
    searchable: readsConstruction,
    search: (ctx, q, limit) => {
      const cx = cxOf(ctx);
      return cx ? list(cx).filter((r) => matches(q, ...terms(cx, r))).slice(0, limit) : [];
    },
    related: relatedOf,
  };
}

/** Search follows the header's project as lists do (`listed`); a record named by id does not. */
const inList = (cx: Cx, projectId: string) => listed(cx, projectId);
const nonNull = (r: RecordRef | null): r is RecordRef => !!r;

export const CONSTRUCTION_RECORD_PROVIDERS: readonly RecordProvider[] = [
  provider(
    'milestone',
    (cx) => cx.st.milestones.filter((m) => inList(cx, m.projectId)).map((m) => resolveIn(cx, 'milestone', m.id)).filter(nonNull),
    (cx, r) => {
      const m = mOf(cx, r.id)!;
      return [m.ref, m.key, r.title];
    },
  ),
  provider(
    'certification',
    (cx) => [...cx.st.reports].reverse().filter((x) => inList(cx, x.projectId)).map((x) => resolveIn(cx, 'certification', x.id)).filter(nonNull),
    (_cx, r) => [r.ref, r.title],
  ),
  provider(
    'construction_update',
    (cx) => [...cx.st.updates].reverse().filter((u) => inList(cx, u.projectId)).map((u) => resolveIn(cx, 'construction_update', u.id)).filter(nonNull),
    (_cx, r) => [r.ref, r.title],
  ),
];

// ---- tasks (HOME-002 / HOME-004): reviews waiting for someone other than the maker ----------------

type Scope = 'mine' | 'team';
interface ConstructionTaskProvider {
  kind: TaskKind;
  module: ModuleKey;
  available: (ctx: HandlerContext) => boolean;
  collect: (ctx: HandlerContext, scope: Scope) => TaskItem[];
}

/**
 * E.10's reviews as tasks, for the people who may decide them (the checker's permission over the record's
 * project, as the endpoint asks). "Mine" is work the reader may decide: never their own report, revision or
 * update (maker ≠ checker by principal, as the endpoints refuse it), and for a report only when the reader can
 * open its evidence (the certify endpoint asks the same). The team queue lists the same work for every decider
 * in scope, with `mine: false` on one's own. Lists follow the header's project. Reviews have no due date: "soon".
 */
export function constructionTaskProviders(): readonly ConstructionTaskProvider[] {
  const who = (ctx: HandlerContext) => ctx.persona?.principalId ?? '';
  return [
    {
      kind: 'certification_review',
      module: 'construction',
      available: (ctx) => can(ctx, 'construction.certify', 'operational') && readsConstruction(ctx),
      collect: (ctx, scope) => {
        const cx = cxOf(ctx, 'operational');
        if (!cx) return [];
        return cx.st.reports.flatMap((r): TaskItem[] => {
          if (r.state !== 'submitted' || !inList(cx, r.projectId) || !reportVisible(cx, r, CERTIFY)) return [];
          const mine = r.createdBy !== who(ctx) && r.submittedBy !== who(ctx) && !!evidenceView(cx, r).document;
          if (scope === 'mine' && !mine) return [];
          const record = resolveIn(cx, 'certification', r.id);
          if (!record) return [];
          return [{ id: `certification_review:${r.id}`, kind: 'certification_review', module: 'construction', urgency: 'soon', record, actionHref: record.href, owner: { name: r.submittedByName ?? r.createdByName, mine }, detail: { progress: String(r.progress) } }];
        });
      },
    },
    {
      kind: 'plan_review',
      module: 'construction',
      available: (ctx) => can(ctx, 'construction.certify', 'operational') && readsConstruction(ctx),
      collect: (ctx, scope) => {
        const cx = cxOf(ctx, 'operational');
        if (!cx) return [];
        return cx.st.plans.flatMap((plan): TaskItem[] => {
          const v = openRevision(plan);
          if (!v || !inList(cx, plan.projectId) || !governs(cx, plan.projectId, CERTIFY)) return [];
          const mine = v.preparedBy !== who(ctx);
          if (scope === 'mine' && !mine) return [];
          const p = projectRef(cx, plan.projectId);
          return [{ id: `plan_review:${plan.projectId}:v${v.n}`, kind: 'plan_review', module: 'construction', urgency: 'soon', actionHref: `/backoffice/con/milestones?project=${plan.projectId}&tab=plan`, owner: { name: v.preparedByName ?? '', mine }, titleKey: 'construction:tasks.planTitle', params: { project: p.name, version: String(v.n) }, detail: { version: String(v.n) } }];
        });
      },
    },
    {
      kind: 'update_review',
      module: 'construction',
      available: (ctx) => can(ctx, 'construction.publication.approve', 'operational') && readsConstruction(ctx),
      collect: (ctx, scope) => {
        const cx = cxOf(ctx, 'operational');
        if (!cx) return [];
        return cx.st.updates.flatMap((u): TaskItem[] => {
          if (u.state !== 'in_review' || !inList(cx, u.projectId) || !updateVisible(cx, u, REVIEW)) return [];
          const mine = u.createdBy !== who(ctx) && u.submittedBy !== who(ctx);
          if (scope === 'mine' && !mine) return [];
          const record = resolveIn(cx, 'construction_update', u.id);
          if (!record) return [];
          return [{ id: `update_review:${u.id}`, kind: 'update_review', module: 'construction', urgency: 'soon', record, actionHref: record.href, owner: { name: u.submittedByName ?? u.createdByName, mine } }];
        });
      },
    },
  ];
}

// ---- activity (HOME-005): each record's own history, projected by the reader's scope -------------

interface ConstructionActivitySource {
  group: ActivityGroup;
  available: (ctx: HandlerContext) => boolean;
  collect: (ctx: HandlerContext, from: string) => ActivityItem[];
}

/**
 * Each event is listed once, on the record it is about (a milestone's certified progress, a report's steps,
 * an update's steps). An entry exists only for a record the reader may open now, and carries only declared-safe
 * values (a percent, a version number, a reference) and, for the people who work the project, its note; never
 * a value of another record. Plan revisions belong to the project's plan, which is not a record of its own:
 * they are on CON-002's plan history and in the certifying engineer's tasks.
 */
export const CONSTRUCTION_ACTIVITY_SOURCE: ConstructionActivitySource = {
  group: 'construction',
  available: readsConstruction,
  collect: (ctx, from) => {
    const cx = cxOf(ctx);
    if (!cx) return [];
    const me = ctx.persona?.principalId;
    const entries = (kind: Kind, id: string, projectId: string, events: readonly StoredEvent[]): ActivityItem[] => {
      if (!inList(cx, projectId)) return [];
      const record = resolveIn(cx, kind, id);
      if (!record) return [];
      const full = works(cx, projectId);
      return events.flatMap((e, i): ActivityItem[] =>
        e.at.slice(0, 10) >= from
          ? [
              {
                id: `con:${id}:${i}`,
                at: e.at,
                actorName: e.byName ?? '',
                mine: !!me && e.by === me,
                group: 'construction',
                messageKey: `construction:history.${e.action}`,
                params: Object.fromEntries(Object.entries(full ? (e.values ?? {}) : Object.fromEntries(Object.entries(e.values ?? {}).filter(([k]) => ['progress', 'n', 'ref'].includes(k)))).map(([k, v]) => [k, String(v)])),
                record,
              },
            ]
          : [],
      );
    };
    return [
      ...cx.st.milestones.flatMap((m) => entries('milestone', m.id, m.projectId, m.history)),
      ...cx.st.reports.flatMap((r) => entries('certification', r.id, r.projectId, r.history)),
      ...cx.st.updates.flatMap((u) => entries('construction_update', u.id, u.projectId, u.history)),
    ];
  },
};

/** Whether a project has an open plan revision the reader may decide (used by the screens' badges). */
export const revisionOpenFor = (ctx: HandlerContext, projectId: string) => {
  const cx = cxOf(ctx, 'operational');
  return !!cx && !!openRevision(planOf(cx, projectId)) && governs(cx, projectId, CERTIFY);
};
