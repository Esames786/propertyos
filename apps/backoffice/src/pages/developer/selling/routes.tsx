import { NotFoundState, PageHeader, useQueryParam, useT } from '@repo/ui';
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { DevScreen, devRoute } from '../../../prototype/dev-screen';
import { CRM_VIEW, LinkButton, SELL, SellingNav } from './skit';

/**
 * Gate E.4 (candidate): the hold and reservation screens at the register's addresses (CRM-015…018), registered once
 * in E.0's `DEVELOPER_AREAS` as the `selling` area. GPT's quotation routes (CRM-012…014) join the same area later
 * (`[...holdReservationRoutes, ...quotationRoutes]`, docs/status/gate-e4-holds/QUOTATION_INTERFACE.md).
 *
 * Each screen is wrapped in E.0's `DevScreen`: developer organisations only (the DEV edition) and the register's
 * permission (`crm` + `lead.view`); a person of a served edition whom it refuses gets the Gate B access outcome in
 * words (`refusal="outcome"`), never data. CRM-016 is a drawer: its address opens it over the hold list. CRM-018
 * reads its own `?record=`: an id of another kind answers exactly like a reservation never issued.
 */
const HoldList = lazy(() => import('./HoldListPage'));
const HoldDrawerRoute = lazy(() => import('./HoldListPage').then((m) => ({ default: () => <m.default drawerRoute /> })));
const named = <K extends string>(loader: () => Promise<Record<K, ComponentType<never>>>, name: K) => lazy(() => loader().then((m) => ({ default: m[name] as ComponentType })));
const reservations = () => import('./ReservationPages');
const ReservationList = named(reservations, 'ReservationListPage');

function ChooseReservation() {
  const { t } = useT();
  return (
    <div className="@container space-y-5" data-testid="rsv-choose">
      <PageHeader title={t('reservations:workspace.chooseTitle')} description={t('reservations:workspace.chooseBody')} breadcrumbs={[{ label: t('reservations:reservations.title'), href: SELL.reservations() }, { label: t('reservations:workspace.chooseTitle') }]} />
      <SellingNav current="reservations" />
      <LinkButton href={SELL.reservations()} variant="primary">
        {t('reservations:workspace.back')}
      </LinkButton>
    </div>
  );
}

const ReservationWorkspace = lazy(() =>
  reservations().then((m) => {
    function RecordScreen() {
      const { t } = useT();
      const [id] = useQueryParam('record');
      if (!id) return <ChooseReservation />;
      if (!id.startsWith('rsv_')) return <NotFoundState headingLevel={1} actions={<LinkButton href={SELL.reservations()}>{t('reservations:workspace.back')}</LinkButton>} />;
      return <m.ReservationWorkspace id={id} />;
    }
    return { default: RecordScreen };
  }),
);

const screen = (page: LazyExoticComponent<ComponentType>) => <DevScreen page={page} target={CRM_VIEW} refusal="outcome" />;

export const routes = [
  devRoute('crm/hold-list', screen(HoldList), (t) => t('reservations:holds.title')),
  devRoute('crm/hold-unit-drawer', screen(HoldDrawerRoute), (t) => t('reservations:drawer.title')),
  devRoute('crm/reservation-list', screen(ReservationList), (t) => t('reservations:reservations.title')),
  devRoute('crm/reservation-workspace', screen(ReservationWorkspace), (t) => t('reservations:workspace.chooseTitle')),
];
