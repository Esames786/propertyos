import { ApiError, type ProjectConstructionOverview, type ProjectsPortfolio } from '@repo/contracts';
import { Badge, dynamicT, ErrorState, Link, NotFoundState, PageHeader, Panel, useApiQuery, useQueryParam, useSession, useT } from '@repo/ui';
import { CalendarClock, Lock, PackageX } from 'lucide-react';
import { MilestoneLines, ProjectProgress } from './DashboardPage';
import { CON, CON_TARGET, LinkButton, Loading, PolicyBand, ProvisionalNotice, Ref, unbroken } from './ckit';

/**
 * PRJ-008 Project construction overview, in the Projects area (`projects` + `project.view`; `?record=<project>`).
 * The project comes from the Projects area's rule; its construction part checks the construction module for the
 * project's site itself: live (certified progress, milestones, the latest approved update and links into the
 * construction screens), "not in your plan" (Crescent Bay Plaza), "not for your role" or "no plan yet".
 */
export default function ProjectOverviewPage() {
  const { t } = useT();
  const [record] = useQueryParam('record');
  const q = useApiQuery<ProjectConstructionOverview>(record ? { method: 'GET', path: `/construction/overview/${record}` } : null, { retry: false });
  if (!record) return <ChooseProject />;
  if (q.isError) {
    if (q.error instanceof ApiError && q.error.problem.status === 404) return <NotFoundState headingLevel={1} actions={<LinkButton href="/backoffice/prj/projects-list">{t('construction:overview.back')}</LinkButton>} />;
    return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  }
  if (!q.data) return <Loading lines={10} />;
  return <Overview d={q.data} />;
}

function Overview({ d }: { d: ProjectConstructionOverview }) {
  const { t } = useT();
  const { allows } = useSession();
  const p = d.project;
  const c = d.construction;
  return (
    <div className="@container space-y-5" data-testid="con-overview" data-project={p.id} data-state={c.state}>
      <PageHeader
        title={t('construction:overview.heading', { project: p.name })}
        breadcrumbs={[{ label: t('construction:overview.projects'), href: '/backoffice/prj/projects-list' }, { label: p.name, href: CON.project360(p.id) }, { label: t('construction:overview.crumb') }]}
        description={
          <span>
            <Ref value={p.ref} /> · <bdi>{p.city}</bdi>
          </span>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <LinkButton href={CON.project360(p.id)} testId="con-overview-p360">
              {t('construction:overview.openProject360')}
            </LinkButton>
            {c.state === 'live' && allows(CON_TARGET) && (
              <LinkButton variant="primary" href={CON.dashboard({ project: p.id })} testId="con-overview-dashboard">
                {t('construction:overview.openDashboard')}
              </LinkButton>
            )}
          </div>
        }
      />
      {c.state === 'live' ? (
        <>
          <ProjectProgress
            headingLevel={2}
            p={{ project: p, progress: c.progress, completion: c.completion, milestones: c.milestones, counts: c.counts, full: c.full, ...(c.latest ? { latest: c.latest } : {}) }}
          />
          <Panel headingLevel={2} title={t('construction:overview.linksTitle')}>
            <ul className="grid grid-cols-1 gap-2 text-sm @2xl:grid-cols-2" data-testid="con-overview-links">
              <li>
                <Link href={CON.milestones({ project: p.id })}>{t('construction:overview.links.milestones')}</Link>
              </li>
              <li>
                <Link href={CON.updates({ project: p.id, state: 'approved' })}>{t('construction:overview.links.approved', { count: c.counts.approved })}</Link>
              </li>
              {c.counts.inReview !== undefined && (
                <li>
                  <Link href={CON.updates({ project: p.id, state: 'in_review' })}>{t('construction:overview.links.inReview', { count: c.counts.inReview })}</Link>
                </li>
              )}
              {c.counts.awaiting !== undefined && (
                <li>
                  <Link href={CON.milestones({ project: p.id, filter: 'awaiting' })}>{t('construction:overview.links.awaiting', { count: c.counts.awaiting })}</Link>
                </li>
              )}
              <li>
                <Link href={CON.media({ project: p.id })}>{t('construction:overview.links.media')}</Link>
              </li>
              {c.latest && (
                <li>
                  <Link href={CON.preview(c.latest.id)}>
                    {t('construction:overview.links.latest')} <bdi dir="ltr">{unbroken(c.latest.ref)}</bdi>
                  </Link>
                </li>
              )}
            </ul>
          </Panel>
          <PolicyBand policy={d.policy} compact />
        </>
      ) : (
        <Outcome state={c.state} site={p.siteName} />
      )}
      <ProvisionalNotice screen="overview" />
    </div>
  );
}

function Outcome({ state, site }: { state: 'not_in_plan' | 'no_permission' | 'no_plan'; site: string }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const icon = state === 'not_in_plan' ? PackageX : state === 'no_permission' ? Lock : CalendarClock;
  return (
    <Panel headingLevel={2} title={dt(`construction:overview.outcome.${state}Title`)}>
      <div className="flex flex-wrap items-start gap-3" data-testid="con-overview-outcome" data-state={state}>
        <Badge tone="neutral" icon={icon}>
          {dt(`construction:overview.outcome.${state}Title`)}
        </Badge>
        <p className="min-w-0 flex-1 basis-60 text-sm break-words text-text">{dt(`construction:overview.outcome.${state}`, { site })}</p>
      </div>
    </Panel>
  );
}

/** The address without a project: choose one of the projects the reader may open (the Projects area's list). */
function ChooseProject() {
  const { t } = useT();
  const q = useApiQuery<ProjectsPortfolio>({ method: 'GET', path: '/projects/portfolio' });
  return (
    <div className="space-y-5" data-testid="con-overview-choose">
      <PageHeader title={t('construction:overview.title')} description={t('construction:overview.choose')} breadcrumbs={[{ label: t('construction:overview.projects'), href: '/backoffice/prj/projects-list' }, { label: t('construction:overview.title') }]} />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.data ? (
        <Loading lines={4} />
      ) : (
        <ul className="space-y-2">
          {q.data.items.map((p) => (
            <li key={p.id}>
              <Link href={CON.overview(p.id)} className="font-medium" data-testid="con-overview-choose-project">
                <bdi>{p.name}</bdi>
              </Link>{' '}
              <span className="text-sm text-muted">
                · <Ref value={p.ref} /> · <bdi>{p.city}</bdi>
              </span>
            </li>
          ))}
        </ul>
      )}
      <ProvisionalNotice screen="overview" />
    </div>
  );
}

export { MilestoneLines };
