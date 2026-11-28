import type { ProcOverview } from '@repo/contracts';
import { Button, ErrorState, PageHeader, Panel, StatTile, useApiQuery, useCan, useT } from '@repo/ui';
import { tourAnchor, useGuidedTour } from '@repo/ui/onboarding';
import { ClipboardList, Compass, FilePlus2, Hourglass, PackageCheck, Scale, Send, ShieldAlert, ShoppingCart, Wallet } from 'lucide-react';
import { Amount, CommitmentBoundary, EntityBar, KEEP, LinkButton, Loading, PROC, ProcHistory, ProcNav, ProvisionalNotice, ScopeLine, useEntityParam, useSocietyFormat, WRAP } from './pkit';
import { PROC_TOUR_ID } from './tour';

/**
 * Gate E.9 PROC-001 procurement overview (candidate, PARTIAL). Every figure is a count or sum of real
 * records in the reader's projects (and the header project), and every figure opens exactly those records:
 * the lists' own filters, or the reader's tasks for the work that is theirs (never their own approvals).
 * The commitment total is "Committed — not an expense".
 */
const TASKS = (kind: string) => `/backoffice/home/my-tasks?kind=${kind}`;

export default function OverviewPage() {
  const { t } = useT();
  const fmt = useSocietyFormat();
  const can = useCan();
  const tour = useGuidedTour();
  const [entity, setEntity] = useEntityParam();
  const q = useApiQuery<ProcOverview>({ method: 'GET', path: '/procurement/overview', query: entity ? { entity } : {} }, KEEP);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Loading lines={10} />;
  const d = q.data;
  const e = d.scope.entity.id;
  const tile = (testId: string, label: string, value: number, href: string, icon: typeof Hourglass, hue: 'amber' | 'sky' | 'emerald' | 'violet' | 'rose' | 'slate', context?: string) => (
    <StatTile key={testId} label={label} value={fmt.count(value)} accessibleValue={String(value)} href={href} icon={icon} hue={hue} testId={testId} {...(context ? { context } : {})} />
  );
  const mine = [
    can('purchase_request.approve') && { id: 'proc-mine-requests', label: t('procurement:overview.mine.requests'), value: d.mine.approveRequests, href: TASKS('pr_approval') },
    can('purchase_order.approve') && { id: 'proc-mine-orders', label: t('procurement:overview.mine.orders'), value: d.mine.approveOrders, href: TASKS('po_approval') },
    can('match_exception.approve') && { id: 'proc-mine-exceptions', label: t('procurement:overview.mine.exceptions'), value: d.mine.approveExceptions, href: TASKS('match_exception_approval') },
    can('goods_receipt.record') && { id: 'proc-mine-receive', label: t('procurement:overview.mine.receive'), value: d.mine.receive, href: PROC.receipts({ entity: e }) },
  ].filter((x): x is { id: string; label: string; value: number; href: string } => !!x);
  return (
    <div className="@container space-y-5" data-testid="proc-overview">
      <PageHeader
        title={t('procurement:overview.title')}
        description={t('procurement:overview.intro')}
        actions={
          <div className="flex flex-wrap gap-2">
            {can('procurement.manage') && (
              <LinkButton variant="primary" icon={FilePlus2} href={PROC.requests({ drawer: 'new' })} testId="proc-overview-new-request">
                {t('procurement:requests.new')}
              </LinkButton>
            )}
            <Button className={WRAP} variant="secondary" icon={Compass} onPress={() => tour.start(PROC_TOUR_ID)} data-testid="proc-tour-start" {...tourAnchor('proc-tour-start')}>
              {t('procurement:overview.tour')}
            </Button>
          </div>
        }
      />
      <ProcNav current="overview" />
      <ProvisionalNotice screen="overview" />
      <EntityBar scope={{ ...d.scope, scopeLimited: false }} onChange={setEntity} />
      <ScopeLine scope={d.scope} />
      {mine.length > 0 && (
        <section aria-labelledby="proc-mine-title" className="space-y-3" data-testid="proc-mine" {...tourAnchor('proc-mine')}>
          <h2 id="proc-mine-title" className="text-lg font-semibold">
            {t('procurement:overview.mine.title')}
          </h2>
          <div className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @5xl:grid-cols-4">{mine.map((m) => tile(m.id, m.label, m.value, m.href, ClipboardList, 'violet'))}</div>
        </section>
      )}
      <section aria-labelledby="proc-pipeline-title" className="space-y-3" {...tourAnchor('proc-pipeline')}>
        <h2 id="proc-pipeline-title" className="text-lg font-semibold">
          {t('procurement:overview.pipeline')}
        </h2>
        <div className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @5xl:grid-cols-4" data-testid="proc-kpis">
          {tile('proc-kpi-pr-submitted', t('procurement:overview.kpi.prSubmitted'), d.requests.submitted, PROC.requests({ state: 'submitted', entity: e }), Hourglass, 'amber')}
          {tile('proc-kpi-pr-to-source', t('procurement:overview.kpi.prToSource'), d.requests.approvedWithoutRfq, PROC.requests({ state: 'to_source', entity: e }), ClipboardList, 'sky')}
          {tile('proc-kpi-rfq-to-select', t('procurement:overview.kpi.rfqToSelect'), d.rfqs.awaitingSelection, PROC.rfqs({ state: 'to_select', entity: e }), Scale, 'sky')}
          {tile('proc-kpi-rfq-selected', t('procurement:overview.kpi.rfqSelected'), d.rfqs.selectedWithoutPo, PROC.rfqs({ state: 'selected', entity: e }), Scale, 'emerald')}
          {tile('proc-kpi-po-submitted', t('procurement:overview.kpi.poSubmitted'), d.orders.submitted, PROC.orders({ state: 'submitted', entity: e }), Hourglass, 'amber')}
          {tile('proc-kpi-po-approved', t('procurement:overview.kpi.poApproved'), d.orders.approved, PROC.orders({ state: 'approved', entity: e }), ShoppingCart, 'emerald')}
          {tile('proc-kpi-po-to-receive', t('procurement:overview.kpi.poToReceive'), d.orders.toReceive, PROC.orders({ state: 'to_receive', entity: e }), PackageCheck, 'sky')}
          {tile('proc-kpi-po-amendments', t('procurement:overview.kpi.poAmendments'), d.orders.pendingAmendments, PROC.orders({ state: 'amendment_pending', entity: e }), Send, 'amber')}
          {tile('proc-kpi-match-required', t('procurement:overview.kpi.matchRequired'), d.matches.exceptionRequired, PROC.orders({ state: 'exception_required', entity: e }), ShieldAlert, 'rose')}
          {tile('proc-kpi-match-pending', t('procurement:overview.kpi.matchPending'), d.matches.exceptionPending, PROC.orders({ state: 'exception_pending', entity: e }), ShieldAlert, 'amber')}
          {tile('proc-kpi-pr-draft', t('procurement:overview.kpi.prDraft'), d.requests.draft, PROC.requests({ state: 'draft', entity: e }), ClipboardList, 'slate')}
          {tile('proc-kpi-po-issued', t('procurement:overview.kpi.poIssued'), d.orders.issued, PROC.orders({ state: 'issued', entity: e }), Send, 'emerald')}
        </div>
      </section>
      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title={t('procurement:overview.committedTitle')} description={t('procurement:overview.committedHint')}>
          <div className="space-y-3" data-testid="proc-committed" {...tourAnchor('proc-committed')}>
            <p className="flex flex-wrap items-baseline gap-2">
              <Amount value={d.committed} className="text-2xl font-semibold" />
              <span className="text-sm text-muted">{t('procurement:committed.label')}</span>
            </p>
            <LinkButton href={PROC.orders({ state: 'open', entity: e })} icon={Wallet} testId="proc-committed-link">
              {t('procurement:overview.committedOpen')}
            </LinkButton>
            <CommitmentBoundary compact />
          </div>
        </Panel>
        <Panel title={t('procurement:overview.recent')}>
          <ProcHistory events={d.recent} testId="proc-recent" />
        </Panel>
      </div>
    </div>
  );
}
