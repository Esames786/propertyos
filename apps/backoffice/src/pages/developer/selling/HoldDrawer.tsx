import { ApiError, REASON_MAX, REASON_MIN, type HoldEvent, type HoldLeadOption, type HoldRow, type HoldUnitDetail, type HoldUnitOption, type ReservationDetail } from '@repo/contracts';
import { Button, ConfirmDialog, Drawer, dynamicT, Link, useAnnounce, useApiMutation, useApiQuery, useKeyedCreate, useNavigation, useSession, useT, useToast } from '@repo/ui';
import { Building2, CalendarPlus, ExternalLink, Lock, LockOpen, ShieldAlert, UserRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  BlockedNote,
  Countdown,
  HoldBadge,
  Loading,
  ProblemAlert,
  Ref,
  SearchSelect,
  SELL,
  useNow,
  useProblemToast,
  useSellFormat,
  useSocietyFormat,
  unbroken,
  useWho,
  WRAP,
} from './skit';

/**
 * CRM-016 Hold unit drawer (PARTIAL): the unit's hold over the canonical endpoints. Placing a hold and releasing
 * one's own are E.2's (`POST /inventory/units/:id/hold`, `/release`, the `hold-leads` picker, the same calls as the
 * INV-002 unit drawer); the override, the reservation and the (refused) extension are E.4's. The drawer opens over
 * the hold list, at its own address (`/backoffice/crm/hold-unit-drawer?unit=`) or from a row (`hold-list?record=`).
 * Every action is also checked by the server; a refusal is shown in words and changes nothing.
 */
export function HoldDrawer({ unitId, onClose, onUnitChange, presetLead }: { unitId: string | null; onClose: () => void; onUnitChange: (id: string) => void; presetLead?: string | null }) {
  const { t } = useT();
  const { can } = useSession();
  const detail = useApiQuery<HoldUnitDetail>(unitId ? { method: 'GET', path: `/holds/units/${unitId}` } : null, { retry: false });
  const options = useApiQuery<HoldUnitOption[]>(!unitId && can('unit.hold') ? { method: 'GET', path: '/holds/unit-options' } : null);
  const d = detail.data;
  const title = d ? t('reservations:drawer.titleUnit', { ref: d.unit.ref }) : t('reservations:drawer.title');
  return (
    <Drawer
      isOpen
      onOpenChange={(open) => !open && onClose()}
      title={title}
      heading={d ? <span>{t('reservations:drawer.titleUnit', { ref: '' }).trim()} <Ref value={d.unit.ref} /></span> : undefined}
      subtitle={d ? <span className="break-words">{d.unit.projectName}</span> : undefined}
      size="lg"
      testId="hold-drawer"
    >
      {!unitId ? (
        <div className="space-y-3" data-testid="hold-drawer-choose">
          <p className="text-sm text-muted">{t('reservations:drawer.choose')}</p>
          {can('unit.hold') ? (
            options.data ? (
              options.data.length ? (
                <SearchSelect
                  label={t('reservations:drawer.chooseUnit')}
                  description={t('reservations:drawer.chooseUnitHint')}
                  options={options.data.map((o) => ({ id: o.id, label: o.ref, hint: o.projectName }))}
                  value={null}
                  onChange={onUnitChange}
                  testId="hold-unit-select"
                />
              ) : (
                <p className="text-sm text-muted">{t('reservations:drawer.noUnits')}</p>
              )
            ) : (
              <Loading lines={2} />
            )
          ) : (
            <BlockedNote text={t('reservations:blocked.reserve.no_permission')} testId="hold-drawer-no-hold" />
          )}
        </div>
      ) : detail.isError ? (
        detail.error instanceof ApiError && detail.error.problem.status === 404 ? (
          <p className="text-sm text-muted" data-testid="hold-drawer-not-found">
            {t('reservations:drawer.notFound')}
          </p>
        ) : (
          <ProblemAlert error={detail.error} />
        )
      ) : !d ? (
        <Loading lines={8} />
      ) : (
        <Body d={d} onClose={onClose} presetLead={presetLead ?? null} />
      )}
    </Drawer>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-medium text-text">{children}</dd>
    </div>
  );
}

function Body({ d, onClose, presetLead }: { d: HoldUnitDetail; onClose: () => void; presetLead: string | null }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const fmt = useSocietyFormat();
  const now = useNow();
  const c = d.current;
  return (
    <div className="space-y-5" data-testid="hold-drawer-body" data-unit={d.unit.id} data-state={c?.state ?? 'free'}>
      <dl className="grid grid-cols-1 gap-3 @md:grid-cols-3">
        <Fact label={t('reservations:drawer.project')}>
          <bdi>{d.unit.projectName}</bdi>
        </Fact>
        <Fact label={t('reservations:drawer.type')}>{dt(`crm:types.${d.unit.type}`)}</Fact>
        <Fact label={t('reservations:drawer.price')}>
          <bdi dir="ltr" className="ltr-ref whitespace-normal">
            {fmt.money(d.unit.price).replace(/[\u00a0\u202f]/g, ' ')}
          </bdi>
        </Fact>
      </dl>
      <section aria-labelledby="hold-current" className="space-y-2 rounded-tile border border-border/70 bg-panel p-3" data-testid="hold-current">
        <h3 id="hold-current" className="text-sm font-semibold text-text">
          {t('reservations:drawer.current')}
        </h3>
        {c ? <CurrentHold row={c} now={now} /> : <p className="text-sm text-text">{d.unit.available ? t('reservations:drawer.free') : t('reservations:drawer.notAvailable')}</p>}
      </section>
      <Actions d={d} onClose={onClose} presetLead={presetLead} />
      <section aria-labelledby="hold-links" className="space-y-1.5">
        <h3 id="hold-links" className="text-sm font-semibold text-text">
          {t('reservations:drawer.links')}
        </h3>
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
          <li>
            <Link href={SELL.unit(d.unit.id)} className="inline-flex items-center gap-1.5" data-testid="hold-link-unit">
              <Building2 aria-hidden className="size-4 shrink-0" />
              {unbroken(t('reservations:drawer.openUnit'))}
            </Link>
          </li>
          {c?.lead && (
            <li>
              <Link href={SELL.lead(c.lead.id)} className="inline-flex items-center gap-1.5" data-testid="hold-link-lead">
                <UserRound aria-hidden className="size-4 shrink-0" />
                {t('reservations:drawer.openLead')}
              </Link>
            </li>
          )}
          {c?.reservation && (
            <li>
              <Link href={SELL.reservation(c.reservation.id)} className="inline-flex items-center gap-1.5" data-testid="hold-link-reservation">
                <ExternalLink aria-hidden className="size-4 shrink-0" />
                <span>
                  {t('reservations:drawer.openReservation', { ref: '' }).trim()} <Ref value={c.reservation.ref} />
                </span>
              </Link>
            </li>
          )}
        </ul>
      </section>
      <History events={d.events} />
    </div>
  );
}

/** The hold in force (or the seed's): state, expiry and countdown, the lead if the reader may see it, the holder per D-INT-05. */
export function CurrentHold({ row, now }: { row: HoldRow; now: number }) {
  const { t } = useT();
  return (
    <div className="space-y-1.5 text-sm" data-testid="hold-current-row" data-state={row.state}>
      <p className="flex flex-wrap items-center gap-2">
        <HoldBadge state={row.state} />
        {row.until && <Countdown until={row.until} now={now} testId="hold-countdown" />}
      </p>
      {row.state === 'seed' && <p className="break-words text-muted">{t('reservations:holds.seedNote')}</p>}
      {row.state !== 'seed' && (
        <p className="break-words" data-testid="hold-lead">
          {row.lead ? (
            <>
              <Ref value={row.lead.ref} /> · <bdi>{row.lead.name}</bdi>
            </>
          ) : (
            <span className="text-muted">{t('reservations:holds.leadHidden')}</span>
          )}
        </p>
      )}
      {row.state !== 'seed' && (
        <p className="break-words text-muted" data-testid="hold-holder">
          {row.mine ? t('reservations:holds.heldByYou') : row.holderName ? t('reservations:holds.heldBy', { name: row.holderName }) : t('reservations:holds.heldByColleague')}
        </p>
      )}
    </div>
  );
}

function Actions({ d, onClose, presetLead }: { d: HoldUnitDetail; onClose: () => void; presetLead: string | null }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const f = useSellFormat();
  const toast = useToast();
  const announce = useAnnounce();
  const problemToast = useProblemToast();
  const { navigate } = useNavigation();
  const { can } = useSession();
  const act = useApiMutation<unknown>();
  const [dialog, setDialog] = useState<'release' | 'reserve' | 'override' | null>(null);
  const [problem, setProblem] = useState<unknown>(null);
  const c = d.current;
  const say = (message: string) => {
    toast.success(message);
    announce(message);
  };
  const run = async <T,>(path: string, body: Record<string, unknown>, done: (r: T) => void): Promise<boolean> => {
    setProblem(null);
    try {
      const r = (await act.mutateAsync({ method: 'POST', path, body })) as T;
      done(r);
      return true;
    } catch (e) {
      setProblem(e);
      if (!(e instanceof ApiError) || !Object.keys(e.problem.errors ?? {}).length) problemToast(e);
      return false;
    }
  };
  return (
    <section aria-label={t('reservations:workspace.actions')} className="space-y-3" data-testid="hold-actions">
      {d.actions.hold && can('unit.hold') && <HoldForm d={d} presetLead={presetLead} />}
      <div className="flex flex-wrap gap-2">
        {d.actions.release && (
          <Button className={WRAP} variant="secondary" icon={LockOpen} onPress={() => setDialog('release')} data-testid="hold-release">
            {t('reservations:drawer.release')}
          </Button>
        )}
        {d.actions.reserve && (
          <Button className={WRAP} variant="primary" icon={Lock} onPress={() => setDialog('reserve')} data-testid="hold-reserve">
            {t('reservations:drawer.reserve')}
          </Button>
        )}
        {d.actions.override && (
          <Button className={WRAP} variant="secondary" icon={ShieldAlert} onPress={() => setDialog('override')} data-testid="hold-override">
            {t('reservations:drawer.override')}
          </Button>
        )}
        {c && (c.state === 'active' || c.state === 'converted') && (
          <Button className={WRAP} variant="quiet" icon={CalendarPlus} isDisabled disabledReason={t('reservations:drawer.extendDisabled')} data-testid="hold-extend">
            {t('reservations:drawer.extend')}
          </Button>
        )}
      </div>
      {c && (c.state === 'active' || c.state === 'converted') && (
        <p className="text-xs text-muted" data-testid="hold-extend-note">
          {t('reservations:drawer.extend')}: {unbroken(t('reservations:drawer.extendDisabled'))}
        </p>
      )}
      {c?.state === 'active' && !d.actions.reserve && d.blocked.reserve && d.blocked.reserve !== 'no_permission' && <BlockedNote text={dt(`reservations:blocked.reserve.${d.blocked.reserve}`)} testId="hold-reserve-blocked" />}
      {c?.state === 'active' && !d.actions.reserve && d.blocked.reserve === 'no_permission' && c.mine && <BlockedNote text={t('reservations:blocked.reserve.no_permission')} testId="hold-reserve-blocked" />}
      {c && c.state !== 'seed' && can('unit.hold.override') && !d.actions.override && d.blocked.override && <BlockedNote text={dt(`reservations:blocked.override.${d.blocked.override}`)} testId="hold-override-blocked" />}
      {problem !== null && dialog === null ? <ProblemAlert error={problem} /> : null}
      <ConfirmDialog
        isOpen={dialog === 'release'}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t('reservations:drawer.releaseTitle', { unit: d.unit.ref })}
        effect={t('reservations:drawer.releaseBody')}
        confirmLabel={t('reservations:drawer.release')}
        destructive
        problem={problem !== null ? <ProblemAlert error={problem} /> : undefined}
        onConfirm={() => run(`/inventory/units/${d.unit.id}/release`, {}, () => say(t('reservations:drawer.released', { unit: d.unit.ref })))}
      />
      <ConfirmDialog
        isOpen={dialog === 'reserve'}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t('reservations:drawer.reserveTitle', { unit: d.unit.ref })}
        effect={t('reservations:drawer.reserveBody', { until: c?.until ? f.when(c.until) : '' })}
        confirmLabel={t('reservations:drawer.reserveConfirm')}
        problem={problem !== null ? <ProblemAlert error={problem} /> : undefined}
        onConfirm={() =>
          run<ReservationDetail>(`/holds/units/${d.unit.id}/reserve`, { holdId: c?.holdId ?? '' }, (r) => {
            say(t('reservations:drawer.reservedToast', { ref: r.ref }));
            onClose();
            navigate(SELL.reservation(r.id));
          })
        }
      />
      <ConfirmDialog
        isOpen={dialog === 'override'}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t('reservations:drawer.overrideTitle', { unit: d.unit.ref })}
        effect={`${t('reservations:drawer.overrideBody')} ${t('reservations:drawer.reasonHint', { min: REASON_MIN, max: REASON_MAX })}`}
        confirmLabel={t('reservations:drawer.overrideConfirm')}
        destructive
        reasonLabel={t('reservations:drawer.reason')}
        problem={problem !== null ? <ProblemAlert error={problem} /> : undefined}
        onConfirm={(reason) => run(`/holds/units/${d.unit.id}/override-release`, { reason: reason ?? '' }, () => say(t('reservations:drawer.overrideDone', { unit: d.unit.ref })))}
      />
    </section>
  );
}

/** Hold an available unit for one of the reader's open leads (E.2's canonical picker and hold endpoint, bound key). */
function HoldForm({ d, presetLead }: { d: HoldUnitDetail; presetLead: string | null }) {
  const { t } = useT();
  const f = useSellFormat();
  const toast = useToast();
  const announce = useAnnounce();
  const problemToast = useProblemToast();
  const leads = useApiQuery<HoldLeadOption[]>({ method: 'GET', path: `/inventory/units/${d.unit.id}/hold-leads` });
  const hold = useKeyedCreate<{ unitRef: string; until: string }>('e4-hold');
  const options = leads.data ?? [];
  const [leadId, setLeadId] = useState<string | null>(presetLead && options.some((o) => o.id === presetLead) ? presetLead : null);
  const [missing, setMissing] = useState(false);
  const [problem, setProblem] = useState<unknown>(null);
  const chosen = leadId ?? (presetLead && options.some((o) => o.id === presetLead) ? presetLead : null);
  const submit = async () => {
    setProblem(null);
    if (!chosen) {
      setMissing(true);
      return;
    }
    try {
      const r = await hold.send({ method: 'POST', path: `/inventory/units/${d.unit.id}/hold`, body: { leadId: chosen } });
      const message = t('reservations:drawer.holdDone', { unit: r.unitRef, until: f.when(r.until) });
      toast.success(message);
      announce(message);
    } catch (e) {
      setProblem(e);
      if (!(e instanceof ApiError) || !Object.keys(e.problem.errors ?? {}).length) problemToast(e);
    }
  };
  if (!leads.data) return <Loading lines={2} />;
  return (
    <div className="space-y-3 rounded-tile border border-border/70 bg-sunken/50 p-3" data-testid="hold-form">
      {options.length === 0 ? (
        <p className="text-sm text-muted" data-testid="hold-no-leads">
          {t('reservations:drawer.noLeads')}
        </p>
      ) : (
        <SearchSelect
          label={t('reservations:drawer.lead')}
          description={t('reservations:drawer.leadHint')}
          options={options.map((o) => ({ id: o.id, label: o.name, hint: o.ref }))}
          value={chosen}
          onChange={(id) => {
            setLeadId(id);
            setMissing(false);
          }}
          errorText={missing ? t('reservations:drawer.leadRequired') : undefined}
          testId="hold-lead-select"
        />
      )}
      {problem !== null && <ProblemAlert error={problem} />}
      <Button className={WRAP} variant="primary" icon={Lock} onPress={() => void submit()} isPending={hold.isPending} isDisabled={options.length === 0} data-testid="hold-submit">
        {t('reservations:drawer.hold', { hours: f.count(48) })}
      </Button>
    </div>
  );
}

function History({ events }: { events: HoldEvent[] }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const who = useWho();
  const f = useSellFormat();
  return (
    <section aria-labelledby="hold-history" className="space-y-2" data-testid="hold-history">
      <h3 id="hold-history" className="text-sm font-semibold text-text">
        {t('reservations:drawer.history')}
      </h3>
      {events.length === 0 ? (
        <p className="text-sm text-muted">{t('reservations:drawer.historyNone')}</p>
      ) : (
        <ol className="relative space-y-3 border-s border-border ps-5" aria-label={t('reservations:drawer.history')}>
          {events.map((e, i) => (
            <li key={`${e.holdId}-${e.action}-${i}`} className="relative text-sm" data-testid="hold-event" data-action={e.action}>
              <span aria-hidden className="absolute -start-[1.6rem] top-1.5 size-2.5 rounded-pill bg-border-control" />
              <p className="break-words text-text">
                <bdi className="font-medium">{e.system ? t('reservations:who.clock') : who(e.actorName, e.mine)}</bdi>
                {' · '}
                {dt(`reservations:events.${e.action}`)}
                {e.reservation && (
                  <>
                    {' '}
                    <Link href={SELL.reservation(e.reservation.id)}>
                      <Ref value={e.reservation.ref} />
                    </Link>
                  </>
                )}
              </p>
              {e.lead && (
                <p className="break-words text-xs text-muted">
                  <Ref value={e.lead.ref} /> · <bdi>{e.lead.name}</bdi>
                </p>
              )}
              {e.reason && (
                <p className="break-words text-xs text-muted" data-testid="hold-event-reason">
                  {t('reservations:events.reasonLabel')}: <bdi>{e.reason}</bdi>
                </p>
              )}
              <p className="text-xs text-muted">
                <bdi>{f.when(e.at)}</bdi>
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
