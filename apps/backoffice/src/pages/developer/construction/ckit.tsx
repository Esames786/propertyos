import type { AccessTarget, ConEvent, ConProjectRef, ConstructionPolicy, MilestoneKey, MilestoneState, PlanVersionState, ReportState, UpdateAudience, UpdateState } from '@repo/contracts';
import { ApiError } from '@repo/contracts';
import { formatCalendarDate, formatInstant, formatNumber, formatPercent, useLocale } from '@repo/i18n';
import { Badge, cn, DateTime, dynamicT, InlineAlert, Link, useAnnounce, useApiMutation, useQueryParam, useSession, useT, useToast, type StatusTone } from '@repo/ui';
import { Ban, BadgeCheck, CheckCircle2, CircleDashed, Clock3, EyeOff, FileClock, Hourglass, Lock, PencilLine, ShieldCheck, Undo2, XCircle, type LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SearchSelect, unbroken, useProblemToast } from '../../society/hr/hkit';
import { RefSegments } from '../workspace/wkit';

export { Loading, ProblemAlert } from '../../society/kit';
export { LinkButton, SearchSelect, unbroken, useFieldError, useProblemToast } from '../../society/hr/hkit';

/**
 * Gate E.10 (candidate): shared pieces of the construction screens (PRJ-008, CON-001…006). Certified and
 * reported progress are never shown as the same thing; "approved for publication" never reads "published"
 * (E-21), and certification never reads as an instalment or a demand (E-20). Section navigation, the project
 * choice, the owner-decision notices, state badges, history and the provisional notice every screen carries
 * while its register row is PARTIAL.
 */
export const CON_TARGET: AccessTarget = { module: 'construction', permission: 'construction.view', suspension: 'history_read' };
export const PRJ_TARGET: AccessTarget = { module: 'projects', permission: 'project.view', suspension: 'history_read' };
export const MAKER_TARGET: AccessTarget = { module: 'construction', permission: 'construction.manage', suspension: 'history_read' };

/** A button label that wraps (320 px with 200 % text, long Urdu labels). */
export const WRAP = 'max-w-full whitespace-normal text-center';
/** A list keeps what it showed while a filter or search changes. */
export const KEEP = { placeholderData: <T,>(previous: T | undefined) => previous };

const withQuery = (path: string, params: Record<string, string | undefined | null> = {}) => {
  const q = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1])).toString();
  return q ? `${path}?${q}` : path;
};

export const CON = {
  dashboard: (p: { project?: string } = {}) => withQuery('/backoffice/con/construction-dashboard', p),
  milestones: (p: { project?: string; filter?: string; record?: string; tab?: string } = {}) => withQuery('/backoffice/con/milestones', p),
  updates: (p: { project?: string; state?: string; q?: string } = {}) => withQuery('/backoffice/con/construction-update-list', p),
  newUpdate: (p: { project?: string; record?: string } = {}) => withQuery('/backoffice/con/new-update', p),
  preview: (record?: string) => withQuery('/backoffice/con/customer-publication-preview', { record }),
  media: (p: { project?: string; show?: string } = {}) => withQuery('/backoffice/con/media-timeline', p),
  overview: (record?: string) => withQuery('/backoffice/prj/project-construction-overview', { record }),
  project360: (record: string) => withQuery('/backoffice/prj/project-360-workspace', { record }),
};

type Section = 'dashboard' | 'milestones' | 'updates' | 'newUpdate' | 'media';
const SECTIONS: Array<{ id: Section; href: (project?: string) => string; target: AccessTarget }> = [
  { id: 'dashboard', href: (project) => CON.dashboard({ project }), target: CON_TARGET },
  { id: 'milestones', href: (project) => CON.milestones({ project }), target: CON_TARGET },
  { id: 'updates', href: (project) => CON.updates({ project }), target: CON_TARGET },
  { id: 'newUpdate', href: (project) => CON.newUpdate({ project }), target: MAKER_TARGET },
  { id: 'media', href: (project) => CON.media({ project }), target: CON_TARGET },
];

/** Every construction screen one step from the others the person may open; a disclosure on narrow screens. */
export function ConNav({ current, project }: { current: Section | null; project?: string }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const { allows } = useSession();
  const shown = SECTIONS.filter((s) => allows(s.target));
  if (shown.length < 2) return null;
  const pills = (compact: boolean) => (
    <ul className="flex flex-wrap gap-1.5">
      {shown.map((s) => (
        <li key={s.id}>
          <Link
            href={s.href(project)}
            variant="plain"
            aria-current={s.id === current ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-9 items-center rounded-pill border px-3 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-focus',
              s.id === current ? 'border-primary bg-primary text-on-primary' : 'border-border bg-panel text-text hover:bg-raised',
            )}
            data-testid={compact ? `con-navc-${s.id}` : `con-nav-${s.id}`}
          >
            {dt(`construction:nav.${s.id}`)}
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <nav aria-label={t('construction:nav.label')} className="-mt-2 mb-5" data-testid="con-nav" data-tour-id="con-nav">
      <details className="@min-[48em]:hidden" data-testid="con-nav-compact">
        <summary className="inline-flex min-h-9 cursor-pointer items-center rounded-pill border border-border bg-panel px-3 text-sm font-medium text-text outline-none focus-visible:outline-2 focus-visible:outline-focus">
          {current ? t('construction:nav.compact', { screen: dt(`construction:nav.${current}`) }) : t('construction:nav.label')}
        </summary>
        <div className="mt-2">{pills(true)}</div>
      </details>
      <div className="hidden @min-[48em]:block">{pills(false)}</div>
    </nav>
  );
}

/** The `?project=` a screen is about. */
export const useProjectParam = () => useQueryParam('project');

/** Which project: a searchable choice when the reader has several, a plain statement otherwise. */
export function ProjectPicker({ projects, value, onChange, allowAll = false }: { projects: ConProjectRef[]; value: string | undefined; onChange: (id: string | null) => void; allowAll?: boolean }) {
  const { t } = useT();
  if (!projects.length) return null;
  if (projects.length === 1 && !allowAll) {
    return (
      <p className="text-sm" data-testid="con-project" data-tour-id="con-project" data-project={projects[0]!.id}>
        <span className="text-muted">{t('construction:project.label')}:</span> <bdi className="font-semibold">{projects[0]!.name}</bdi>
      </p>
    );
  }
  const options = [...(allowAll ? [{ id: 'all', label: t('construction:project.all') }] : []), ...projects.map((p) => ({ id: p.id, label: p.name, hint: p.city }))];
  return (
    <div className="w-full max-w-sm" data-tour-id="con-project" data-project={value ?? 'all'}>
      <SearchSelect label={t('construction:project.label')} options={options} value={value ?? (allowAll ? 'all' : null)} onChange={(id) => onChange(id === 'all' ? null : id)} testId="con-project" />
    </div>
  );
}

/** The two owner decisions this area keeps closed, in words (E-21 publication, E-20 construction-linked instalments). */
export function PolicyBand({ policy, compact = false }: { policy: ConstructionPolicy; compact?: boolean }) {
  const { t } = useT();
  return (
    <section aria-labelledby="con-policy-title" className="rounded-tile border border-warning/40 bg-warning-soft/40 p-3 text-sm text-text" data-testid="con-policy" data-tour-id="con-policy">
      <h2 id="con-policy-title" className="flex items-center gap-1.5 font-semibold">
        <Lock aria-hidden className="size-4 shrink-0" />
        {t('construction:policy.title')}
      </h2>
      <ul className="mt-1.5 space-y-1 ps-0">
        <li data-testid="con-policy-publication" data-decision={policy.publication.decision} data-enabled={String(policy.publication.enabled)}>
          {unbroken(compact ? t('construction:policy.publicationShort') : t('construction:policy.publication'))}
        </li>
        <li data-testid="con-policy-instalments" data-decision={policy.instalments.decision} data-enabled={String(policy.instalments.enabled)}>
          {unbroken(compact ? t('construction:policy.instalmentsShort') : t('construction:policy.instalments'))}
        </li>
      </ul>
    </section>
  );
}

/** E-20 in place, where a construction-linked payment would otherwise appear (certification). */
export function NoInstalmentNote() {
  const { t } = useT();
  return (
    <p className="flex items-start gap-1.5 rounded-tile border border-border bg-sunken/50 p-2.5 text-sm text-text" data-testid="con-no-instalment">
      <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
      <span className="min-w-0 break-words">{unbroken(t('construction:policy.certifyNoInstalment'))}</span>
    </p>
  );
}

export type ProvisionalScreen = 'overview' | 'dashboard' | 'milestones' | 'updates' | 'newUpdate' | 'preview' | 'media';

/** Every screen is PARTIAL in this wave: the notice names what waits and why. */
export function ProvisionalNotice({ screen }: { screen: ProvisionalScreen }) {
  const { t } = useT();
  const dt = dynamicT(t);
  return (
    <InlineAlert tone="info" title={t('construction:provisional.title')} data-testid="con-provisional">
      <p className="break-words">{unbroken(dt(`construction:provisional.${screen}`))}</p>
      <p className="mt-1 text-xs break-words text-muted">{unbroken(t('construction:provisional.fictional'))}</p>
    </InlineAlert>
  );
}

const stateBadge = <K extends string>(table: Record<K, [StatusTone, LucideIcon]>, ns: string, testId: string) =>
  function StateBadge({ state, className }: { state: K; className?: string }) {
    const { t } = useT();
    const dt = dynamicT(t);
    const [tone, icon] = table[state];
    return (
      <Badge tone={tone} icon={icon} className={className} data-testid={testId} data-state={state}>
        {dt(`construction:${ns}.${state}`)}
      </Badge>
    );
  };

export const MilestoneBadge = stateBadge<MilestoneState>({ not_started: ['neutral', CircleDashed], in_progress: ['info', Clock3], complete: ['success', CheckCircle2] }, 'milestoneState', 'milestone-state');
export const ReportBadge = stateBadge<ReportState>({ draft: ['neutral', PencilLine], submitted: ['info', Hourglass], certified: ['success', BadgeCheck], returned: ['warning', Undo2], withdrawn: ['neutral', Ban] }, 'reportState', 'report-state');
// "Approved for publication" is a warning tone on purpose: approved, never published (E-21).
export const UpdateBadge = stateBadge<UpdateState>({ draft: ['neutral', PencilLine], in_review: ['info', Hourglass], approved: ['warning', ShieldCheck], returned: ['warning', Undo2], withdrawn: ['neutral', EyeOff] }, 'updateState', 'update-state');
export const PlanBadge = stateBadge<PlanVersionState>({ baseline: ['neutral', FileClock], submitted: ['info', Hourglass], approved: ['success', BadgeCheck], rejected: ['error', XCircle], withdrawn: ['neutral', Ban], superseded: ['neutral', Undo2] }, 'planState', 'plan-state');

/** A reference: whole when it fits, else wrapping only between its segments (E.13's RefSegments). */
export function Ref({ value, className }: { value: string; className?: string }) {
  return <RefSegments value={value} className={cn('ltr-ref', className)} />;
}

/** Numbers and dates in the reader's language. */
export function useConFormat() {
  const { locale } = useLocale();
  return useMemo(() => {
    const monthYear = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return {
      locale,
      percent: (ratio: number, digits = 0) => formatPercent(ratio, locale, digits),
      count: (n: number) => formatNumber(n, locale),
      date: (calendarDate: string) => formatCalendarDate(calendarDate.slice(0, 10), locale),
      instant: (iso: string) => formatInstant(iso, locale, 'date'),
      monthYear: (calendarDate: string) => monthYear.format(new Date(`${calendarDate.slice(0, 10)}T00:00:00Z`)),
    };
  }, [locale]);
}

/** A percent kept left to right (Latin digits and sign inside Urdu). */
export function Pct({ value, className }: { value: number; className?: string }) {
  const fmt = useConFormat();
  return (
    <bdi dir="ltr" className={cn('ltr-ref whitespace-nowrap tabular-nums', className)}>
      {fmt.percent(value)}
    </bdi>
  );
}

export function useMilestoneName() {
  const { t } = useT();
  const dt = dynamicT(t);
  return (key: MilestoneKey) => dt(`construction:milestone.${key}`);
}

export function AudienceText({ audience }: { audience: UpdateAudience }) {
  const { t } = useT();
  return <span data-testid="con-audience">{audience.kind === 'tower' ? t('construction:audience.tower', { tower: audience.towerName }) : t('construction:audience.project')}</span>;
}

/** A record's history, oldest first, in the reader's language (percents formatted; references kept whole). */
export function History({ events, testId = 'con-history' }: { events: ConEvent[]; testId?: string }) {
  const { t } = useT();
  const dt = dynamicT(t);
  if (!events.length) return <p className="text-sm text-muted">{t('construction:history.none')}</p>;
  const shown = (values: Record<string, string> = {}) => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, k === 'ref' ? unbroken(v) : v]));
  return (
    <ol className="relative space-y-3 border-s border-border ps-5" aria-label={t('construction:history.title')} data-testid={testId}>
      {events.map((e, i) => (
        <li key={`${e.at}-${i}`} className="relative text-sm" data-action={e.action}>
          <span aria-hidden className="absolute -start-[1.6rem] top-1.5 size-2.5 rounded-pill bg-border-control" />
          <p className="break-words text-text">
            <bdi className="font-medium">{e.byName ?? t('construction:history.seed')}</bdi>
            {' · '}
            {dt(`construction:history.${e.action}`, { defaultValue: e.action, ...shown(e.values) })}
          </p>
          {e.note ? (
            <p className="text-xs break-words text-muted" data-testid={`${testId}-note`}>
              <bdi>{e.note}</bdi>
            </p>
          ) : null}
          <p className="text-xs text-muted">
            <DateTime value={e.at} style="dateTime" />
          </p>
        </li>
      ))}
    </ol>
  );
}

/**
 * One server action at a time: success is said (toast and live region) only after the server accepted, a
 * refusal is kept for the form (field problems) or toasted when it names no field.
 */
export function useAction<T>() {
  const { t } = useT();
  const toast = useToast();
  const problem = useProblemToast();
  const announce = useAnnounce();
  const mutation = useApiMutation<T>();
  const [error, setError] = useState<unknown>(null);
  const run = async (path: string, body: Record<string, unknown>, success: string, idempotencyKey?: string): Promise<T | null> => {
    setError(null);
    try {
      const r = await mutation.mutateAsync({ method: 'POST', path, body: idempotencyKey ? { ...body, idempotencyKey } : body, ...(idempotencyKey ? { idempotencyKey } : {}) });
      toast.success(success);
      announce(success);
      return r;
    } catch (e) {
      setError(e);
      if (!(e instanceof ApiError) || !Object.keys(e.problem.errors ?? {}).length) problem(e);
      return null;
    }
  };
  return { run, error, setError, pending: mutation.isPending, t };
}

/** "You may not decide this one" in words, never a silent missing button. */
export function BlockedNote({ reason, testId = 'con-blocked' }: { reason: string | undefined; testId?: string }) {
  const { t } = useT();
  const dt = dynamicT(t);
  if (!reason) return null;
  return (
    <p className="flex items-start gap-1.5 text-sm text-muted" data-testid={testId} data-reason={reason}>
      <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0 break-words">{unbroken(dt(`construction:blocked.${reason}`))}</span>
    </p>
  );
}

/** A field's server problem as its translation key (the shared fields take a key; ours carry no parameters). */
export function fieldKey(error: unknown, field: string): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  return error.problem.errors?.[field]?.[0]?.code;
}
