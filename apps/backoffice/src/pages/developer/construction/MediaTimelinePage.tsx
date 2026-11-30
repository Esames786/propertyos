import { ApiError, type ConstructionProjects, type MediaItem, type MediaTimeline, type MediaTombstone } from '@repo/contracts';
import { ErrorState, FilterPills, Link, NotFoundState, PageHeader, Photo, useApiQuery, useQueryParam, useQueryParams, useT } from '@repo/ui';
import { EyeOff, ImagePlus } from 'lucide-react';
import { AudienceText, CON, ConNav, KEEP, LinkButton, Loading, PolicyBand, ProjectPicker, ProvisionalNotice, Ref, unbroken, useConFormat, useMilestoneName } from './ckit';

/**
 * CON-006 Media timeline: every photo of an update a second person approved for publication (none is published,
 * E-21), newest first and grouped by month; a withdrawn update leaves a tombstone in place of its photos (the
 * reason only for the people who work the project). Library photos are fictional and labelled illustrative;
 * demo uploads show their description and file name (the prototype keeps no file). `?show=` narrows to photos
 * or tombstones; `?project=` to one project.
 */
type Show = 'all' | 'media' | 'tombstones';

export default function MediaTimelinePage() {
  const { t } = useT();
  const [project, setProject] = useQueryParam('project');
  const [showParam] = useQueryParam('show');
  const set = useQueryParams();
  const show: Show = showParam === 'media' || showParam === 'tombstones' ? showParam : 'all';
  const projects = useApiQuery<ConstructionProjects>({ method: 'GET', path: '/construction/projects' });
  const q = useApiQuery<MediaTimeline>({ method: 'GET', path: '/construction/media', ...(project ? { query: { project } } : {}) }, { retry: false, ...KEEP });
  const header = <PageHeader title={t('construction:media.title')} description={t('construction:media.description')} />;
  if (q.isError) {
    return (
      <div className="@container space-y-5">
        {header}
        {q.error instanceof ApiError && q.error.problem.status === 404 ? <NotFoundState actions={<LinkButton href={CON.media()}>{t('construction:updates.allProjects')}</LinkButton>} /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      </div>
    );
  }
  const d = q.data;
  const items = (d?.items ?? []).filter((i) => show === 'all' || (show === 'media' ? i.kind === 'media' : i.kind === 'tombstone'));
  const months = groupByMonth(items);
  return (
    <div className="@container space-y-5" data-testid="con-media" data-project={project ?? 'all'}>
      {header}
      <ConNav current="media" project={project ?? undefined} />
      {!d || !projects.data ? (
        <Loading lines={10} />
      ) : (
        <>
          <ProjectPicker projects={projects.data.projects} value={project ?? undefined} onChange={(id) => setProject(id)} allowAll />
          <FilterPills
            label={t('construction:media.showLabel')}
            options={(['all', 'media', 'tombstones'] as const).map((s) => ({ id: s, label: t(`construction:media.show.${s}`), count: (d.items ?? []).filter((i) => s === 'all' || (s === 'media' ? i.kind === 'media' : i.kind === 'tombstone')).length }))}
            value={show}
            onChange={(s) => set({ show: s === 'all' ? null : s })}
            testId="con-media-filter"
          />
          {!items.length ? (
            <p className="text-sm break-words text-muted" data-testid="con-media-none">
              {t('construction:media.none')}
            </p>
          ) : (
            months.map(([month, list]) => <Month key={month} month={month} items={list} />)
          )}
          <PolicyBand policy={d.policy} compact />
        </>
      )}
      <ProvisionalNotice screen="media" />
    </div>
  );
}

const dateOf = (i: MediaItem | MediaTombstone) => (i.kind === 'media' ? i.approvedAt : i.withdrawnAt);

function groupByMonth(items: Array<MediaItem | MediaTombstone>): Array<[string, Array<MediaItem | MediaTombstone>]> {
  const map = new Map<string, Array<MediaItem | MediaTombstone>>();
  for (const i of items) {
    const m = dateOf(i).slice(0, 7);
    map.set(m, [...(map.get(m) ?? []), i]);
  }
  return [...map.entries()];
}

function Month({ month, items }: { month: string; items: Array<MediaItem | MediaTombstone> }) {
  const fmt = useConFormat();
  const id = `con-month-${month}`;
  return (
    <section aria-labelledby={id} data-testid="con-media-month" data-month={month}>
      <h2 id={id} className="mb-2 text-lg font-bold text-text">
        {fmt.monthYear(`${month}-01`)}
      </h2>
      <ol className="relative space-y-3 border-s border-border ps-5">
        {items.map((i) => (
          <li key={i.id} className="relative">
            <span aria-hidden className="absolute -start-[1.6rem] top-3 size-2.5 rounded-pill bg-border-control" />
            {i.kind === 'media' ? <MediaCard i={i} /> : <Tombstone i={i} />}
          </li>
        ))}
      </ol>
    </section>
  );
}

function MediaCard({ i }: { i: MediaItem }) {
  const { t } = useT();
  const fmt = useConFormat();
  const name = useMilestoneName();
  return (
    <article className="overflow-hidden rounded-card border border-border/70 bg-panel shadow-card" data-testid="con-media-item" data-media={i.id} data-kind={i.media.kind}>
      {i.media.kind === 'library' && i.media.imageKey ? (
        <Photo imageKey={i.media.imageKey} sizes="(min-width: 1024px) 720px, 92vw" className="aspect-[16/7]" decorative />
      ) : (
        <div className="flex items-center gap-3 bg-sunken/50 p-3">
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-control bg-panel text-muted">
            <ImagePlus className="size-5" />
          </span>
          <span className="min-w-0 text-xs break-words text-muted">
            {t('construction:media.upload')} · <bdi dir="ltr">{i.media.name}</bdi>
          </span>
        </div>
      )}
      <div className="space-y-1 p-3 text-sm">
        <p className="break-words text-text">
          <bdi>{i.media.alt}</bdi>
        </p>
        <p className="font-semibold break-words">
          <Link href={i.href}>
            <bdi>{unbroken(i.title)}</bdi>
          </Link>
        </p>
        <p className="text-xs break-words text-muted">
          <Ref value={i.updateRef} /> · <bdi>{i.projectName}</bdi> · {name(i.milestoneKey)} · <AudienceText audience={i.audience} />
        </p>
        <p className="text-xs break-words text-muted">{t('construction:media.approved', { name: i.approvedByName, date: fmt.instant(i.approvedAt) })}</p>
      </div>
    </article>
  );
}

function Tombstone({ i }: { i: MediaTombstone }) {
  const { t } = useT();
  const fmt = useConFormat();
  return (
    <article className="rounded-card border border-dashed border-border-control bg-sunken/40 p-3 text-sm" data-testid="con-media-tombstone" data-update={i.updateId}>
      <p className="flex flex-wrap items-center gap-2 font-semibold text-text">
        <EyeOff aria-hidden className="size-4 shrink-0 text-muted" />
        {t('construction:media.tombstoneTitle')}
      </p>
      <p className="mt-1 text-xs break-words text-muted">
        <Link href={i.href}>
          <Ref value={i.updateRef} />
        </Link>{' '}
        · <bdi>{i.projectName}</bdi> · {t('construction:media.withdrawn', { name: i.withdrawnByName, date: fmt.instant(i.withdrawnAt), count: i.mediaCount })}
      </p>
      {i.reason && (
        <p className="mt-1 text-xs break-words text-text" data-testid="con-media-tombstone-reason">
          <bdi>{i.reason}</bdi>
        </p>
      )}
    </article>
  );
}
