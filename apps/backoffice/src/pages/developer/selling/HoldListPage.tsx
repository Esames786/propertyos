import { HOLD_EXPIRING_HOURS, HOLD_FILTERS, type HoldFilter, type HoldList, type HoldRow } from '@repo/contracts';
import { Button, dynamicT, EmptyState, ErrorState, FilterPills, Link, PageHeader, PlainTextField, StatTile, Switch, useApiQuery, useNavigation, useQueryParam, useQueryParams, useT } from '@repo/ui';
import { useGuidedTour } from '@repo/ui/onboarding';
import { CalendarClock, Compass, Hourglass, Lock, TimerOff, UserRound } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { HoldDrawer } from './HoldDrawer';
import { HOLDS_TOUR } from './tour';
import { Countdown, HoldBadge, HoldPolicy, KEEP, LinkButton, Loading, ProvisionalNotice, Ref, SearchSelect, SELL, SellingNav, unitOfRecord, useNow, useSellFormat, useSlot, WRAP } from './skit';

/**
 * CRM-015 Hold list (PARTIAL), and the address of CRM-016 (the hold unit drawer opens over it). Every hold the reader
 * may see, from the one hold store: those in force with their countdown, the expired, released, cancelled and
 * converted ones, and units held only in the demo seed. A lead is named only to a reader who may see it; a holder's
 * name only where the canonical hold projection gives it (D-INT-05). The only person filter is "My holds". Every
 * figure opens exactly the holds it counts. `?record=` (a unit or hold id: the dashboard and the Action Centre link
 * here with a unit) opens that unit's hold drawer.
 */
export default function HoldListPage({ drawerRoute = false }: { drawerRoute?: boolean }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const set = useQueryParams();
  const { navigate } = useNavigation();
  const tour = useGuidedTour();
  const f = useSellFormat();
  const now = useNow();
  const [stateParam] = useQueryParam('state');
  const [mineParam] = useQueryParam('mine');
  const [project] = useQueryParam('project');
  const [search] = useQueryParam('q');
  const [record] = useQueryParam('record');
  const [unitParam] = useQueryParam('unit');
  const [leadParam] = useQueryParam('lead');
  const state: HoldFilter = (HOLD_FILTERS as readonly string[]).includes(stateParam ?? '') ? (stateParam as HoldFilter) : 'active';
  const mine = mineParam === '1';
  const q = useApiQuery<HoldList>({ method: 'GET', path: '/holds', query: { state, ...(mine ? { mine: '1' } : {}), ...(project ? { project } : {}), ...(search ? { q: search } : {}) } }, KEEP);
  const d = q.data;
  // A hold that runs out while the list is open: ask the server once (its clock decides), nothing is announced.
  const lapsed = !!d?.items.some((r) => r.state === 'active' && r.until && Date.parse(r.until) <= now);
  const asked = useRef(false);
  useEffect(() => {
    if (lapsed && !asked.current) {
      asked.current = true;
      void q.refetch().finally(() => (asked.current = false));
    }
  }, [lapsed, q]);
  const drawerUnit = drawerRoute ? (unitParam ?? null) : unitOfRecord(record);
  const drawerOpen = drawerRoute || !!drawerUnit;
  const closeDrawer = () => (drawerRoute ? navigate(SELL.holds()) : set({ record: null }));
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!d) return <Loading lines={10} />;
  const hours = HOLD_EXPIRING_HOURS;
  const projectOptions = [{ id: 'all', label: t('reservations:holds.allProjects') }, ...d.projects.map((p) => ({ id: p.id, label: p.name }))];
  return (
    <div className="@container space-y-5" data-testid="hold-list" data-state={state}>
      <PageHeader
        title={t('reservations:holds.title')}
        description={t('reservations:holds.intro')}
        actions={
          <div className="flex flex-wrap gap-2">
            {d.can.hold && (
              <LinkButton variant="primary" icon={Lock} href={SELL.holdDrawer()} testId="hold-new">
                {t('reservations:holds.new')}
              </LinkButton>
            )}
            <Button className={WRAP} variant="secondary" icon={Compass} onPress={() => tour.start(HOLDS_TOUR.id)} data-testid="hold-tour">
              {t('reservations:holds.tour')}
            </Button>
          </div>
        }
      />
      <SellingNav current="holds" />
      <ProvisionalNotice screen="holds" />
      <HoldPolicy hours={d.durationHours} />
      <section aria-label={t('reservations:holds.kpi.label')} data-tour-id="hold-kpis">
        <div className="grid grid-cols-1 gap-3 @md:grid-cols-2 @4xl:grid-cols-5">
          <StatTile label={t('reservations:holds.kpi.active')} value={f.count(d.kpis.active)} accessibleValue={String(d.kpis.active)} href={SELL.holds({ state: 'active' })} icon={Hourglass} hue="amber" testId="hold-kpi-active" />
          <StatTile label={t('reservations:holds.kpi.expiring', { hours })} value={f.count(d.kpis.expiring)} accessibleValue={String(d.kpis.expiring)} href={SELL.holds({ state: 'expiring' })} icon={CalendarClock} hue="rose" testId="hold-kpi-expiring" />
          <StatTile label={t('reservations:holds.kpi.mine')} value={f.count(d.kpis.mine)} accessibleValue={String(d.kpis.mine)} href={SELL.holds({ state: 'active', mine: '1' })} icon={UserRound} hue="sky" testId="hold-kpi-mine" />
          <StatTile label={t('reservations:holds.kpi.converted')} value={f.count(d.kpis.converted)} accessibleValue={String(d.kpis.converted)} href={SELL.holds({ state: 'converted' })} icon={Lock} hue="emerald" testId="hold-kpi-converted" />
          <StatTile label={t('reservations:holds.kpi.expired')} value={f.count(d.kpis.expired)} accessibleValue={String(d.kpis.expired)} href={SELL.holds({ state: 'expired' })} icon={TimerOff} hue="slate" testId="hold-kpi-expired" />
        </div>
      </section>
      <div className="space-y-3" data-tour-id="hold-filters">
        <FilterPills label={t('reservations:holds.filterLabel')} options={HOLD_FILTERS.map((s) => ({ id: s, label: dt(`reservations:holds.filter.${s}`), count: d.counts[s] }))} value={state} onChange={(v) => set({ state: v === 'active' ? null : v })} testId="hold-filter" />
        <div className="grid grid-cols-1 items-end gap-3 @2xl:grid-cols-3">
          <SearchSelect label={t('reservations:holds.project')} value={project ?? 'all'} onChange={(v) => set({ project: v === 'all' ? null : v })} options={projectOptions} testId="hold-project" />
          <PlainTextField label={t('reservations:holds.search')} description={t('reservations:holds.searchHint')} value={search ?? ''} onChange={(v) => set({ q: v.trim() ? v : null })} optional testId="hold-search" />
          <div className="pb-1">
            <Switch isSelected={mine} onChange={(on) => set({ mine: on ? '1' : null })} label={t('reservations:holds.mine')} testId="hold-mine" />
          </div>
        </div>
      </div>
      {d.items.length === 0 ? (
        <EmptyState title={t(state !== 'active' || mine || project || search ? 'reservations:holds.noneFiltered' : 'reservations:holds.none')} body={t('reservations:holds.noneHint')} />
      ) : (
        <section aria-labelledby="hold-list-title" data-tour-id="hold-rows">
          <h2 id="hold-list-title" className="sr-only">
            {t('reservations:holds.list')}
          </h2>
          <ul className="space-y-2" data-testid="hold-rows">
            {d.items.map((r) => (
              <HoldRowCard key={r.key} r={r} now={now} />
            ))}
          </ul>
        </section>
      )}
      {drawerOpen && <HoldDrawer unitId={drawerUnit} presetLead={leadParam} onClose={closeDrawer} onUnitChange={(id) => (drawerRoute ? set({ unit: id }) : set({ record: id }))} />}
    </div>
  );
}

function HoldRowCard({ r, now }: { r: HoldRow; now: number }) {
  const { t } = useT();
  const f = useSellFormat();
  const endedParts = useSlot()('reservations:countdown.endedAt', 'when');
  const ended = r.endedAt && r.state !== 'active';
  return (
    <li className="min-w-0 rounded-tile border border-border/70 bg-panel p-3 shadow-card" data-testid="hold-row" data-state={r.state} data-unit={r.unit.id} data-mine={r.mine}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2">
            <Link href={SELL.holds({ record: r.unit.id })} className="min-w-0 max-w-full font-semibold" aria-label={t('reservations:holds.open', { unit: r.unit.ref })} data-testid="hold-row-open">
              <Ref value={r.unit.ref} />
            </Link>
            <HoldBadge state={r.state} />
          </p>
          <p className="text-sm break-words text-muted">
            <bdi>{r.unit.projectName}</bdi>
          </p>
          {r.state !== 'seed' && (
            <p className="text-sm break-words" data-testid="hold-row-lead">
              {r.lead ? (
                <>
                  <Ref value={r.lead.ref} /> · <bdi>{r.lead.name}</bdi>
                </>
              ) : (
                <span className="text-muted">{t('reservations:holds.leadHidden')}</span>
              )}
            </p>
          )}
          {r.state === 'seed' ? (
            <p className="text-xs break-words text-muted">{t('reservations:holds.seedNote')}</p>
          ) : (
            <p className="text-xs break-words text-muted" data-testid="hold-row-holder">
              {r.mine ? t('reservations:holds.heldByYou') : r.holderName ? t('reservations:holds.heldBy', { name: r.holderName }) : t('reservations:holds.heldByColleague')}
            </p>
          )}
          {r.reservation && (
            <p className="text-sm">
              {t('reservations:holds.reservation')}:{' '}
              <Link href={SELL.reservation(r.reservation.id)} data-testid="hold-row-reservation">
                <Ref value={r.reservation.ref} />
              </Link>
            </p>
          )}
        </div>
        <div className="min-w-0 text-sm">
          {r.until && !ended ? (
            <Countdown until={r.until} now={now} testId="hold-row-countdown" />
          ) : r.endedAt ? (
            <span className="text-muted">
              {endedParts[0]}
              <bdi>{f.when(r.endedAt)}</bdi>
              {endedParts[1]}
            </span>
          ) : (
            <span className="text-muted">{t('reservations:countdown.noExpiry')}</span>
          )}
        </div>
      </div>
    </li>
  );
}
