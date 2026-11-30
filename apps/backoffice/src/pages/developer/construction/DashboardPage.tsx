import { ApiError, type ConDashboardProject, type ConstructionDashboard, type MilestoneRow } from '@repo/contracts';
import { Button, ChartCard, EmptyState, ErrorState, Link, NotFoundState, PageHeader, Panel, ProgressRing, StackedBarList, useApiQuery, useT, type StackSeries } from '@repo/ui';
import { useGuidedTour } from '@repo/ui/onboarding';
import { Compass, PlusCircle } from 'lucide-react';
import { Figure } from '../../society/operations/okit';
import { AudienceText, CON, ConNav, KEEP, LinkButton, Loading, MilestoneBadge, Pct, PolicyBand, ProjectPicker, ProvisionalNotice, Ref, unbroken, UpdateBadge, useConFormat, useMilestoneName, useProjectParam, WRAP } from './ckit';

/**
 * CON-001 Construction dashboard: one project at a time (`?project=`, else the reader's first), every figure
 * counted over records this reader may see and opening them, certified progress only (reported figures never
 * count), the portfolio's certified progress as a chart with its data table, and the two owner decisions kept
 * closed (E-21 publication, E-20 construction-linked instalments).
 */
export default function DashboardPage() {
  const { t } = useT();
  const [project, setProject] = useProjectParam();
  const q = useApiQuery<ConstructionDashboard>({ method: 'GET', path: '/construction/dashboard', ...(project ? { query: { project } } : {}) }, { retry: false, ...KEEP });
  const tour = useGuidedTour();
  const header = (
    <PageHeader
      title={t('construction:dashboard.title')}
      description={t('construction:dashboard.description')}
      actions={
        <div className="flex flex-wrap gap-2">
          {q.data?.canCreate && (
            <LinkButton variant="primary" icon={PlusCircle} href={CON.newUpdate(q.data.selected ? { project: q.data.selected.project.id } : {})} testId="con-dash-new-update">
              {t('construction:dashboard.newUpdate')}
            </LinkButton>
          )}
          <Button className={WRAP} variant="quiet" icon={Compass} onPress={() => tour.start('CON-TOUR-001')} data-testid="con-tour">
            {t('construction:tour.start')}
          </Button>
        </div>
      }
    />
  );
  if (q.isError) {
    return (
      <div className="@container space-y-5">
        {header}
        {q.error instanceof ApiError && q.error.problem.status === 404 ? <NotFoundState actions={<LinkButton href={CON.dashboard()}>{t('construction:dashboard.allProjects')}</LinkButton>} /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      </div>
    );
  }
  const d = q.data;
  return (
    <div className="@container space-y-5" data-testid="con-dashboard" data-project={d?.selected?.project.id}>
      {header}
      <ConNav current="dashboard" project={d?.selected?.project.id} />
      {!d ? (
        <Loading lines={10} />
      ) : !d.selected ? (
        <EmptyState title={t('construction:dashboard.noneTitle')} body={t('construction:dashboard.noneBody')} />
      ) : (
        <>
          <ProjectPicker projects={d.portfolio.map((p) => p.project)} value={d.selected.project.id} onChange={(id) => setProject(id)} />
          <Kpis d={d} />
          <div className="grid grid-cols-1 gap-5 @4xl:grid-cols-12">
            <ProjectProgress p={d.selected} className="@4xl:col-span-7" />
            <Latest p={d.selected} className="@4xl:col-span-5" />
          </div>
          <Portfolio d={d} />
          <PolicyBand policy={d.policy} />
        </>
      )}
      <ProvisionalNotice screen="dashboard" />
    </div>
  );
}

function Kpis({ d }: { d: ConstructionDashboard }) {
  const { t } = useT();
  const fmt = useConFormat();
  const total = d.selected!.counts.total;
  return (
    <section aria-labelledby="con-kpis-title" data-tour-id="con-kpis">
      <h2 id="con-kpis-title" className="sr-only">
        {t('construction:dashboard.kpisTitle')}
      </h2>
      <ul className="grid grid-cols-1 gap-3 min-[30rem]:grid-cols-2 @3xl:grid-cols-3" data-testid="con-kpis">
        {d.kpis.map((k) => (
          <li key={k.id} className="min-w-0">
            <Figure label={t(`construction:kpi.${k.id}`)} value={k.id === 'complete' ? t('construction:kpi.ofTotal', { n: fmt.count(k.value), total: fmt.count(total) }) : fmt.count(k.value)} href={k.href} tone={k.id === 'awaiting' || k.id === 'plan_revision' || k.id === 'in_review' ? (k.value ? 'warning' : 'default') : 'default'} testId={`con-kpi-${k.id}`}>
              <span className="mt-1 block text-xs text-muted">{unbroken(t(`construction:kpi.${k.id}Hint`))}</span>
            </Figure>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Certified progress of one project and its milestones, each opening its record on CON-002. */
export function ProjectProgress({ p, className, headingLevel = 2 }: { p: ConDashboardProject; className?: string; headingLevel?: 2 | 3 }) {
  const { t } = useT();
  const fmt = useConFormat();
  return (
    <Panel className={className} headingLevel={headingLevel} title={t('construction:dashboard.progressTitle', { project: p.project.name })}>
      <div className="flex flex-wrap items-center gap-5" data-tour-id="con-progress" data-testid="con-progress" data-progress={p.progress}>
        {/* Wave 3 integration (F-E10-07): the caption sits under the ring, never on it. Inside the ring it wrapped onto
            the arc in Urdu at 320 px with 200 % text. The ring's accessible name already says "… certified". */}
        <div className="flex shrink-0 flex-col items-center gap-1" data-testid="con-progress-ring">
          <ProgressRing value={p.progress} label={t('construction:dashboard.progressLabel', { project: p.project.name, percent: fmt.percent(p.progress) })}>
            <span className="leading-none">
              <Pct value={p.progress} className="block text-xl font-bold" />
            </span>
          </ProgressRing>
          <span aria-hidden className="text-center text-mini text-muted" data-testid="con-progress-caption">
            {t('construction:dashboard.certified')}
          </span>
        </div>
        <div className="min-w-0 flex-1 basis-48 space-y-1 text-sm">
          <p className="break-words text-text">{t('construction:dashboard.progressExplain')}</p>
          <p className="text-muted">{t('construction:dashboard.completion', { date: fmt.date(p.completion) })}</p>
          <Link href={CON.milestones({ project: p.project.id })} data-testid="con-open-milestones">
            {t('construction:dashboard.openMilestones')}
          </Link>
        </div>
      </div>
      <MilestoneLines milestones={p.milestones} className="mt-4" />
    </Panel>
  );
}

/** Milestones as a list (a table would not fit 320 px at 200 %): name, state in words, certified percent, planned date. */
export function MilestoneLines({ milestones, className }: { milestones: MilestoneRow[]; className?: string }) {
  const { t } = useT();
  const fmt = useConFormat();
  const name = useMilestoneName();
  return (
    <ol className={`space-y-2 ${className ?? ''}`} aria-label={t('construction:milestones.listLabel')} data-testid="con-milestone-lines">
      {milestones.map((m) => (
        <li key={m.id} className="rounded-tile border border-border/70 bg-panel p-3" data-testid="con-milestone-line" data-milestone={m.id} data-certified={m.certified}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href={m.href} className="min-w-0 font-medium break-words">
              {name(m.key)}
            </Link>
            <MilestoneBadge state={m.state} />
          </div>
          <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-pill bg-primary-soft">
            <div className={m.state === 'complete' ? 'h-full rounded-pill bg-success' : 'h-full rounded-pill bg-primary'} style={{ width: `${Math.round(m.certified * 100)}%` }} />
          </div>
          <p className="mt-1 text-xs break-words text-muted">
            <Ref value={m.ref} /> · {t('construction:milestones.certifiedShort', { percent: fmt.percent(m.certified) })} · {t('construction:milestones.weightShort', { weight: fmt.count(m.weight) })} · {t('construction:milestones.plannedShort', { date: fmt.date(m.plannedDate) })}
          </p>
          {m.open && (
            <p className="mt-1 text-xs break-words text-text" data-testid="con-open-report" data-state={m.open.state}>
              {t(`construction:milestones.open.${m.open.state}`, { percent: fmt.percent(m.open.progress) })}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}

function Latest({ p, className }: { p: ConDashboardProject; className?: string }) {
  const { t } = useT();
  const fmt = useConFormat();
  const name = useMilestoneName();
  const u = p.latest;
  return (
    <Panel className={className} headingLevel={2} title={t('construction:dashboard.latestTitle')}>
      <div data-tour-id="con-latest" data-testid="con-latest">
        {u ? (
          <div className="space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <UpdateBadge state={u.state} />
              <Ref value={u.ref} className="text-xs text-muted" />
            </div>
            <p className="font-semibold break-words text-text">
              <Link href={u.href}>
                <bdi>{unbroken(u.title ?? '')}</bdi>
              </Link>
            </p>
            <p className="break-words text-muted">
              {name(u.milestoneKey)} · <AudienceText audience={u.audience} /> · {fmt.instant(u.at)}
            </p>
            <p className="text-xs break-words text-muted">{unbroken(t('construction:dashboard.latestNotPublished'))}</p>
          </div>
        ) : (
          <p className="text-sm break-words text-muted">{t('construction:dashboard.latestNone')}</p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <LinkButton size="sm" href={CON.updates({ project: p.project.id })} testId="con-open-updates">
            {t('construction:dashboard.openUpdates')}
          </LinkButton>
          <LinkButton size="sm" variant="quiet" href={CON.media({ project: p.project.id })} testId="con-open-media">
            {t('construction:dashboard.openMedia')}
          </LinkButton>
        </div>
      </div>
    </Panel>
  );
}

function Portfolio({ d }: { d: ConstructionDashboard }) {
  const { t } = useT();
  const fmt = useConFormat();
  const series: StackSeries[] = [
    { id: 'certified', label: t('construction:chart.certified'), color: 'var(--color-data-1)', ink: 'light' },
    // The track flips with the theme (its label is the theme's text colour on it).
    { id: 'remaining', label: t('construction:chart.remaining'), color: 'var(--color-primary-soft)', ink: 'dark' },
  ];
  const pct = (r: number) => Math.round(r * 100);
  const top = [...d.portfolio].sort((a, b) => b.progress - a.progress)[0];
  return (
    <ChartCard
      testId="con-portfolio"
      title={t('construction:chart.title')}
      summary={top ? t('construction:chart.summary', { project: top.project.name, percent: fmt.percent(top.progress), count: fmt.count(d.portfolio.length) }) : t('construction:chart.none')}
      legend={series.map((s) => ({ id: s.id, label: s.label, color: s.color, shape: 'rect' as const }))}
      table={{
        caption: t('construction:chart.caption'),
        columns: [
          { id: 'project', label: t('construction:chart.project') },
          { id: 'certified', label: t('construction:chart.certified'), numeric: true },
          { id: 'complete', label: t('construction:chart.complete'), numeric: true },
          { id: 'completion', label: t('construction:chart.completion') },
        ],
        rows: d.portfolio.map((p) => ({ id: p.project.id, cells: [p.project.name, fmt.percent(p.progress), t('construction:kpi.ofTotal', { n: fmt.count(p.complete), total: fmt.count(p.total) }), fmt.date(p.completion)] })),
      }}
    >
      {() => (
        <>
        {/* A list on a narrow card (320 px with 200 % text): the bars' label column would clip project names. */}
        <ol className="space-y-3 @lg:hidden" data-testid="con-portfolio-list">
          {d.portfolio.map((p) => (
            <li key={p.project.id} className="min-w-0 text-sm">
              <Link href={CON.dashboard({ project: p.project.id })} className="font-medium break-words">
                <bdi>{p.project.name}</bdi>
              </Link>
              <div aria-hidden className="mt-1 h-2 overflow-hidden rounded-pill bg-primary-soft">
                <div className="h-full rounded-pill bg-[var(--color-data-1)]" style={{ width: `${pct(p.progress)}%` }} />
              </div>
              <p className="mt-0.5 text-xs break-words text-muted">{t('construction:chart.row', { project: p.project.name, percent: fmt.percent(p.progress), complete: fmt.count(p.complete), total: fmt.count(p.total) })}</p>
            </li>
          ))}
        </ol>
        <div className="hidden @lg:block">
        <StackedBarList
          rows={d.portfolio.map((p) => ({ id: p.project.id, label: p.project.name, href: CON.dashboard({ project: p.project.id }), values: { certified: pct(p.progress), remaining: 100 - pct(p.progress) } }))}
          series={series}
          formatCount={(n) => fmt.percent(n / 100)}
          totalLabel={t('construction:chart.totalNote')}
          describeRow={(row) => {
            const p = d.portfolio.find((x) => x.project.id === row.id)!;
            return t('construction:chart.row', { project: p.project.name, percent: fmt.percent(p.progress), complete: fmt.count(p.complete), total: fmt.count(p.total) });
          }}
        />
        </div>
        </>
      )}
    </ChartCard>
  );
}
