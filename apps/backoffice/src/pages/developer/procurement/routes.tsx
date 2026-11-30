import { NotFoundState, PageHeader, useQueryParam, useT } from '@repo/ui';
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { DevScreen, devRoute } from '../../../prototype/dev-screen';
import { LinkButton, PROC, PROC_TARGET, ProcNav } from './pkit';

/**
 * Gate E.9 (candidate): the eight procurement screens at the register's addresses (PROC-001…008), registered
 * once in E.0's `DEVELOPER_AREAS`. Each is wrapped in E.0's `DevScreen`: developer organisations only (the DEV
 * edition, the register's `tenant_edition`) and the register's view permission `procurement.view`; a person
 * of a served edition whom the target refuses gets the Gate B access outcome in words (`refusal="outcome"`).
 *
 * Record screens read their own `?record=` (as E.2's Project 360 and E.8's record pages): an id of another
 * kind answers exactly like a record never issued, and the server refuses an out-of-scope id the same way;
 * the bare address says to choose a record from its list. PROC-008 also takes `?order=` (the receipt form).
 */
const named = <K extends string>(loader: () => Promise<Record<K, ComponentType<never>>>, name: K) => lazy(() => loader().then((m) => ({ default: m[name] as ComponentType })));

const BACK = {
  request: { href: PROC.requests(), labelKey: 'procurement:requests.back', titleKey: 'procurement:request.title', listKey: 'procurement:requests.title', chooseKey: 'procurement:choose.request', nav: 'requests' },
  rfq: { href: PROC.rfqs(), labelKey: 'procurement:rfqs.back', titleKey: 'procurement:comparison.title', listKey: 'procurement:rfqs.title', chooseKey: 'procurement:choose.rfq', nav: 'rfqs' },
  order: { href: PROC.orders(), labelKey: 'procurement:orders.back', titleKey: 'procurement:order.title', listKey: 'procurement:orders.title', chooseKey: 'procurement:choose.order', nav: 'orders' },
} as const;
type Back = (typeof BACK)[keyof typeof BACK];

function NoRecord({ back }: { back: Back }) {
  const { t } = useT();
  return <NotFoundState headingLevel={1} actions={<LinkButton href={back.href}>{t(back.labelKey)}</LinkButton>} />;
}

function ChooseRecord({ back }: { back: Back }) {
  const { t } = useT();
  return (
    <div className="@container space-y-5" data-testid="proc-choose-record">
      <PageHeader title={t(back.titleKey)} description={t(back.chooseKey)} breadcrumbs={[{ label: t(back.listKey), href: back.href }, { label: t(back.titleKey) }]} />
      <ProcNav current={back.nav} />
      <LinkButton href={back.href} variant="primary">
        {t(back.labelKey)}
      </LinkButton>
    </div>
  );
}

const record = <K extends string>(loader: () => Promise<Record<K, ComponentType<{ id: string }>>>, name: K, prefix: string, back: Back) =>
  lazy(() =>
    loader().then((m) => {
      const Page: ComponentType<{ id: string }> = m[name];
      function RecordScreen() {
        const [id] = useQueryParam('record');
        if (!id) return <ChooseRecord back={back} />;
        return id.startsWith(prefix) ? <Page id={id} /> : <NoRecord back={back} />;
      }
      return { default: RecordScreen };
    }),
  );

const requests = () => import('./RequestPages');
const rfqs = () => import('./RfqPages');
const orders = () => import('./OrderPages');

const Overview = lazy(() => import('./OverviewPage'));
const Requests = named(requests, 'RequestsPage');
const Request = record(requests, 'RequestWorkspacePage', 'prq_', BACK.request);
const Rfqs = named(rfqs, 'RfqListPage');
const Comparison = record(rfqs, 'ComparisonPage', 'rfq_', BACK.rfq);
const Orders = named(orders, 'OrdersPage');
const Order = record(orders, 'OrderWorkspacePage', 'pco_', BACK.order);
const Receipts = lazy(() => import('./ReceiptPage'));

/** Every E.9 screen: DEV edition (E.0's default), `procurement.view`, the access outcome on refusal. */
const screen = (page: LazyExoticComponent<ComponentType>) => <DevScreen page={page} target={PROC_TARGET} refusal="outcome" />;

export const routes = [
  devRoute('proc/procurement-overview', screen(Overview), (t) => t('procurement:overview.title')),
  devRoute('proc/purchase-request-list', screen(Requests), (t) => t('procurement:requests.title')),
  devRoute('proc/purchase-request-workspace', screen(Request), (t) => t('procurement:request.title')),
  devRoute('proc/rfq-list', screen(Rfqs), (t) => t('procurement:rfqs.title')),
  devRoute('proc/supplier-quotation-comparison', screen(Comparison), (t) => t('procurement:comparison.title')),
  devRoute('proc/purchase-orders-list', screen(Orders), (t) => t('procurement:orders.title')),
  devRoute('proc/purchase-order-workspace', screen(Order), (t) => t('procurement:order.title')),
  devRoute('proc/goods-service-receipt', screen(Receipts), (t) => t('procurement:receipts.title')),
];
