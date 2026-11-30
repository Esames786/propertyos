import type { ActivityGroup, ActivityItem, ModuleKey, RecordRef, RelatedGroup, TaskItem, TaskKind, TaskUrgency } from '@repo/contracts';
import { can, matches, type HandlerContext } from '../../handler-types';
import { resolveCore, type RecordProvider } from '../workspace/records';
import type { StoredReservation } from './state';
import { actor, leadFor, namesShown, nowOf, reservationsOf, reservationState, reservationVisible } from './views';

/**
 * Gate E.4 (candidate): reservations in E.13's record registry, so unified search, related records, favourites,
 * recent records, tasks and projected activity reach them (plan §6 E.13; the canonical registry, not a copy).
 *
 * Every answer uses E.4's own record rule (`views.ts` `reservationVisible`: the unit open to the reader through
 * E.2's inventory scope and the CRM scope of its project, AND its lead visible to the reader through the canonical
 * CRM record rule `leadOpenTo`). `resolve` returns null for an id never issued and for one the reader may not open
 * alike (no oracle); it is worked out per request, so a revoked grant, a narrowed scope or a reassigned lead hides
 * every search hit, favourite, recent record, task and activity entry at once.
 *
 * Holds are not separate E.13 records: a hold is a state of a unit (E.13's unit record, E.0's hold view and E.13's
 * existing hold-expiry task). A token proof is an E.13 document linked to its reservation (`SELLING_LINKED_PROVIDERS`
 * lets the document module resolve that link with this same rule); DOC-003's generic upload still refuses the kind.
 *
 * A reference names the reservation's own facts only: its reference, the customer's name (the reader may see the
 * lead) and its state. Never an amount, a reason or a staff name.
 */

const READ: HandlerContext['suspension'] = 'operational';
const HREF = (id: string) => `/backoffice/crm/reservation-workspace?record=${id}`;
const reads = (ctx: HandlerContext) => can(ctx, 'lead.view', READ);
const as = (ctx: HandlerContext): HandlerContext => ({ ...ctx, suspension: READ });

function reservationRef(ctx: HandlerContext, r: StoredReservation): RecordRef {
  const lead = leadFor(ctx, r.leadId);
  const project = ctx.data.projects.find((p) => p.id === r.projectId);
  return {
    type: 'reservation',
    id: r.id,
    ref: r.ref,
    title: lead?.name ?? r.ref,
    subtitleKey: `reservations:state.${reservationState(r, nowOf(ctx))}`,
    href: HREF(r.id),
    module: 'crm',
    ...(project ? { project: { id: project.id, name: project.name } } : {}),
    favouritable: true,
  };
}

/** A reservation for the reader (the registry's answer for `rsv_`), or null: never issued and hidden alike. */
export function resolveReservation(ctx: HandlerContext, id: string): RecordRef | null {
  if (!id.startsWith('rsv_') || !reads(ctx)) return null;
  const c = as(ctx);
  const r = reservationsOf(c).find((x) => x.id === id);
  return r && reservationVisible(c, r) ? reservationRef(c, r) : null;
}

const RELATED_LIMIT = 5;
function related(ctx: HandlerContext, id: string): RelatedGroup[] {
  const c = as(ctx);
  const r = reservationsOf(c).find((x) => x.id === id);
  if (!r || !reads(ctx) || !reservationVisible(c, r)) return [];
  const group = (type: RecordRef['type'], relation: string, ref: RecordRef | null): RelatedGroup[] => (ref ? [{ type, relationKey: `workspace:hub.related.rel.${relation}`, items: [ref].slice(0, RELATED_LIMIT), more: false }] : []);
  // Each card resolved by its own kind's rule (E.13's core providers): a unit, lead or project the reader may not open is absent.
  return [...group('unit', 'unit', resolveCore(ctx, r.unitId)), ...group('lead', 'lead', resolveCore(ctx, r.leadId)), ...group('project', 'project', resolveCore(ctx, r.projectId))];
}

const reservationProvider: RecordProvider = {
  type: 'reservation',
  owns: (id) => id.startsWith('rsv_'),
  resolve: resolveReservation,
  searchable: reads,
  search: (ctx, q, limit) => {
    const c = as(ctx);
    return reservationsOf(c)
      .filter((r) => ctx.allowsProject(r.projectId) && reservationVisible(c, r))
      .filter((r) => {
        const lead = leadFor(c, r.leadId);
        const unit = c.data.units.find((u) => u.id === r.unitId);
        return matches(q, r.ref, unit?.ref, lead?.ref, lead?.name);
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((r) => reservationRef(c, r));
  },
  related,
};

/** E.4's record kinds in the registry (`registry.ts` PROVIDERS). */
export const SELLING_RECORD_PROVIDERS: readonly RecordProvider[] = [reservationProvider];

/** Records a document may be linked to beyond E.13's core kinds (the token proof's reservation), same rule. */
export const SELLING_LINKED_PROVIDERS: readonly RecordProvider[] = [reservationProvider];

// ---- tasks (HOME-002 / HOME-004): a token proof awaiting bank evidence ---------------------------

type Scope = 'mine' | 'team';
interface SellingTaskProvider {
  kind: TaskKind;
  module: ModuleKey;
  available: (ctx: HandlerContext) => boolean;
  collect: (ctx: HandlerContext, scope: Scope) => TaskItem[];
}
type UrgencyOf = (today: string, due: string | undefined) => TaskUrgency;

/**
 * A reservation whose token proof awaits bank evidence, until its deadline: the reservation's maker follows it up
 * ("mine"); the team queue lists it for everyone who may see the reservation. Nobody can confirm it in this wave
 * (E-12; E.6 verifies evidence), so the work is to chase the evidence or cancel before the deadline. The hold-expiry
 * task (E.13's) is not duplicated. `urgencyOf` is E.13's (passed in, so this module does not import the task registry).
 */
export function sellingTaskProviders(urgencyOf: UrgencyOf): readonly SellingTaskProvider[] {
  return [
    {
      kind: 'token_proof',
      module: 'crm',
      available: reads,
      collect: (ctx, scope) => {
        const c = as(ctx);
        const now = nowOf(c);
        return reservationsOf(c).flatMap((r): TaskItem[] => {
          if (reservationState(r, now) !== 'proof_received' || !ctx.allowsProject(r.projectId) || !reservationVisible(c, r)) return [];
          const by = actor(c, r.createdBy, namesShown(c, r.unitId, now, r.holdId));
          if (scope === 'mine' && !by.mine) return [];
          const record = reservationRef(c, r);
          return [{ id: `token_proof:${r.id}`, kind: 'token_proof', module: 'crm', urgency: urgencyOf(ctx.at, r.until), due: r.until, record, actionHref: record.href, owner: by.name ? { name: by.name, mine: by.mine } : null }];
        });
      },
    },
  ];
}

// ---- activity (HOME-005): each reservation's own history, projected by the reader's scope ---------

interface SellingActivitySource {
  group: ActivityGroup;
  available: (ctx: HandlerContext) => boolean;
  collect: (ctx: HandlerContext, from: string) => ActivityItem[];
}

/**
 * An entry exists only for a reservation the reader may open now, carries only that reservation's own values
 * (reference, unit, deadline, the declared token amount and date) and never a reason; another person's name only
 * per D-INT-05 (`namesShown`), else none. Hold events stay on the lead's activity (E.0's CRM source), not repeated.
 */
export const SELLING_ACTIVITY_SOURCE: SellingActivitySource = {
  group: 'reservations',
  available: reads,
  collect: (ctx, from) => {
    const c = as(ctx);
    const now = nowOf(c);
    return reservationsOf(c).flatMap((r): ActivityItem[] => {
      if (!reservationVisible(c, r)) return [];
      const record = reservationRef(c, r);
      const shown = namesShown(c, r.unitId, now, r.holdId);
      const events = [...r.history.map((e) => ({ at: e.at, action: e.action, by: e.by, values: e.values ?? {} }))];
      if (reservationState(r, now) === 'expired') events.push({ at: r.until, action: 'expired', by: undefined, values: {} });
      return events
        .filter((e) => e.at.slice(0, 10) >= from)
        .map((e, i): ActivityItem => {
          const by = actor(c, e.by, shown);
          return { id: `rsv:${r.id}:${i}`, at: e.at, actorName: by.name ?? '', mine: by.mine, group: 'reservations', messageKey: `reservations:history.${e.action}`, params: { ref: r.ref, ...e.values }, record };
        });
    });
  },
};
