import type { PortalConstruction, PortalHome } from '@repo/contracts';
import { dynamicT, ErrorState, PageHeader, PortalConstructionView, useApiQuery, useT } from '@repo/ui';
import { PortalSkeleton, usePortalFormat } from './shared';

/**
 * PORTAL-012 construction updates: overall progress, milestones and the site-update timeline.
 *
 * Gate E.10 (candidate): the body is `PortalConstructionView` (packages/ui), extracted from this page with the
 * same markup, so the office's customer publication preview (CON-005) shows exactly what buyers see. This page
 * still reads only `/portal/construction` and `/portal/home`; nothing the office drafts or approves reaches it
 * (publication is not enabled, owner decision E-21).
 */
export default function ConstructionPage() {
  const { t } = useT();
  const query = useApiQuery<PortalConstruction>({ method: 'GET', path: '/portal/construction' });
  // The home read model carries the owner's tower and possession date for the "your tower" note.
  const home = useApiQuery<PortalHome>({ method: 'GET', path: '/portal/home' });
  if (query.isPending) return <PortalSkeleton title={t('portal:construction.title')} />;
  if (query.isError)
    return (
      <>
        <PageHeader title={t('portal:construction.title')} />
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </>
    );
  return <ConstructionView data={query.data} home={home.data} />;
}

function ConstructionView({ data, home }: { data: PortalConstruction; home?: PortalHome }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const fmt = usePortalFormat(home?.asOf ?? data.updates[0]?.at ?? new Date().toISOString());
  const property = home?.property;
  return (
    <PortalConstructionView
      fmt={fmt}
      header={<PageHeader title={t('portal:construction.title')} description={t('portal:construction.description', { project: data.projectName, date: fmt.monthYear(data.completion) })} />}
      {...(property?.towerName && property.possessionOn ? { yourTower: { tower: property.towerName, date: fmt.date(property.possessionOn) } } : {})}
      data={{
        projectName: data.projectName,
        progress: data.progress,
        milestones: data.milestones,
        updates: data.updates.map((u) => ({ id: u.id, at: u.at, title: dt(u.titleKey, u.params), body: dt(u.bodyKey, u.params), ...(u.imageKey ? { imageKey: u.imageKey } : {}), milestone: u.milestone })),
      }}
    />
  );
}
