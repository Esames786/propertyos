import { ApiError, HOLD_EXPIRING_HOURS, REASON_MAX, REASON_MIN, RESERVATION_FILTERS, type ReservationDetail, type ReservationFilter, type ReservationList, type ReservationSummary } from '@repo/contracts';
import {
  Button,
  ConfirmDialog,
  Drawer,
  dynamicT,
  EmptyState,
  ErrorState,
  FilterPills,
  InlineAlert,
  Link,
  NotFoundState,
  PageHeader,
  PlainTextField,
  StatTile,
  Switch,
  useAnnounce,
  useApiMutation,
  useApiQuery,
  useKeyedCreate,
  useQueryParam,
  useQueryParams,
  useT,
  useToast,
  WorkspaceHeader,
} from '@repo/ui';
import { BadgeCheck, Ban, Building2, CalendarClock, FileClock, FileText, Lock, Paperclip, TimerOff, UserRound, XCircle } from 'lucide-react';
import { useState } from 'react';
import { FileTrigger } from 'react-aria-components';
import { RelatedRecords } from '../workspace/RelatedRecords';
import { FavouriteButton, useFavourites } from '../workspace/wkit';
import {
  BlockedNote,
  Countdown,
  DateInput,
  EvidenceSteps,
  KEEP,
  LinkButton,
  Loading,
  ProblemAlert,
  ProvisionalNotice,
  Ref,
  ReservationBadge,
  SearchSelect,
  SELL,
  SellingNav,
  useFieldError,
  useNow,
  useProblemToast,
  useSellFormat,
  useSocietyFormat,
  unbroken,
  useWho,
  WRAP,
} from './skit';

/**
 * CRM-017 Reservation list and CRM-018 Reservation workspace (PARTIAL). A reservation is made from its holder's own
 * active hold (CRM-016) and keeps that hold's deadline. It reads "Reserved — token not verified"; a token proof reads
 * "Proof received — awaiting bank evidence". Staff verification of bank evidence is Gate E.6's, so nothing here is
 * ever confirmed, paid or booked (owner decision E-12): the confirm and booking controls are shown, disabled, with
 * the reason in words.
 */

export function ReservationListPage() {
  const { t } = useT();
  const dt = dynamicT(t);
  const set = useQueryParams();
  const f = useSellFormat();
  const now = useNow();
  const [stateParam] = useQueryParam('state');
  const [mineParam] = useQueryParam('mine');
  const [project] = useQueryParam('project');
  const [search] = useQueryParam('q');
  const state: ReservationFilter = (RESERVATION_FILTERS as readonly string[]).includes(stateParam ?? '') ? (stateParam as ReservationFilter) : 'open';
  const mine = mineParam === '1';
  const q = useApiQuery<ReservationList>({ method: 'GET', path: '/reservations', query: { state, ...(mine ? { mine: '1' } : {}), ...(project ? { project } : {}), ...(search ? { q: search } : {}) } }, KEEP);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Loading lines={10} />;
  const d = q.data;
  const hours = HOLD_EXPIRING_HOURS;
  const projectOptions = [{ id: 'all', label: t('reservations:holds.allProjects') }, ...d.projects.map((p) => ({ id: p.id, label: p.name }))];
  return (
    <div className="@container space-y-5" data-testid="reservation-list" data-state={state}>
      <PageHeader title={t('reservations:reservations.title')} description={t('reservations:reservations.intro')} />
      <SellingNav current="reservations" />
      <ProvisionalNotice screen="reservations" />
      <EvidenceSteps state={null} />
      <section aria-label={t('reservations:reservations.kpi.label')}>
        <div className="grid grid-cols-1 gap-3 @md:grid-cols-2 @4xl:grid-cols-5">
          <StatTile label={t('reservations:reservations.kpi.open')} value={f.count(d.kpis.open)} accessibleValue={String(d.kpis.open)} href={SELL.reservations({ state: 'open' })} icon={Lock} hue="amber" testId="rsv-kpi-open" />
          <StatTile label={t('reservations:reservations.kpi.awaitingEvidence')} value={f.count(d.kpis.awaitingEvidence)} accessibleValue={String(d.kpis.awaitingEvidence)} href={SELL.reservations({ state: 'proof_received' })} icon={FileClock} hue="sky" testId="rsv-kpi-evidence" />
          <StatTile label={t('reservations:reservations.kpi.expiring', { hours })} value={f.count(d.kpis.expiring)} accessibleValue={String(d.kpis.expiring)} href={SELL.reservations({ state: 'expiring' })} icon={CalendarClock} hue="rose" testId="rsv-kpi-expiring" />
          <StatTile label={t('reservations:reservations.kpi.expired')} value={f.count(d.kpis.expired)} accessibleValue={String(d.kpis.expired)} href={SELL.reservations({ state: 'expired' })} icon={TimerOff} hue="slate" testId="rsv-kpi-expired" />
          <StatTile label={t('reservations:reservations.kpi.cancelled')} value={f.count(d.kpis.cancelled)} accessibleValue={String(d.kpis.cancelled)} href={SELL.reservations({ state: 'cancelled' })} icon={XCircle} hue="slate" testId="rsv-kpi-cancelled" />
        </div>
      </section>
      <div className="space-y-3">
        <FilterPills label={t('reservations:reservations.filterLabel')} options={RESERVATION_FILTERS.map((s) => ({ id: s, label: dt(`reservations:reservations.filter.${s}`), count: d.counts[s] }))} value={state} onChange={(v) => set({ state: v === 'open' ? null : v })} testId="rsv-filter" />
        <div className="grid grid-cols-1 items-end gap-3 @2xl:grid-cols-3">
          <SearchSelect label={t('reservations:holds.project')} value={project ?? 'all'} onChange={(v) => set({ project: v === 'all' ? null : v })} options={projectOptions} testId="rsv-project" />
          <PlainTextField label={t('reservations:reservations.search')} description={t('reservations:reservations.searchHint')} value={search ?? ''} onChange={(v) => set({ q: v.trim() ? v : null })} optional testId="rsv-search" />
          <div className="pb-1">
            <Switch isSelected={mine} onChange={(on) => set({ mine: on ? '1' : null })} label={t('reservations:reservations.mine')} testId="rsv-mine" />
          </div>
        </div>
      </div>
      {d.items.length === 0 ? (
        <EmptyState
          title={t(state !== 'open' || mine || project || search ? 'reservations:reservations.noneFiltered' : 'reservations:reservations.none')}
          body={t('reservations:reservations.noneHint')}
          actions={
            <LinkButton href={SELL.holds()} testId="rsv-to-holds">
              {t('reservations:reservations.toHolds')}
            </LinkButton>
          }
        />
      ) : (
        <section aria-labelledby="rsv-list-title">
          <h2 id="rsv-list-title" className="sr-only">
            {t('reservations:reservations.list')}
          </h2>
          <ul className="space-y-2" data-testid="rsv-rows">
            {d.items.map((r) => (
              <ReservationRow key={r.id} r={r} now={now} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ReservationRow({ r, now }: { r: ReservationSummary; now: number }) {
  const { t } = useT();
  const open = r.state === 'reserved' || r.state === 'proof_received';
  return (
    <li className="min-w-0 rounded-tile border border-border/70 bg-panel p-3 shadow-card" data-testid="rsv-row" data-id={r.id} data-state={r.state}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2">
            <Link href={SELL.reservation(r.id)} className="min-w-0 max-w-full font-semibold" aria-label={t('reservations:reservations.open', { ref: r.ref })} data-testid="rsv-row-open">
              <Ref value={r.ref} />
            </Link>
          </p>
          <p>
            <ReservationBadge state={r.state} />
          </p>
          <p className="text-sm break-words">
            <bdi className="font-medium">{r.lead.name}</bdi> · <Ref value={r.lead.ref} />
          </p>
          <p className="text-sm break-words text-muted">
            <Ref value={r.unit.ref} /> · <bdi>{r.unit.projectName}</bdi>
          </p>
          <p className="flex items-center gap-1.5 text-xs text-muted" data-testid="rsv-row-proof">
            {r.proofReceived ? <FileClock aria-hidden className="size-3.5 shrink-0" /> : <FileText aria-hidden className="size-3.5 shrink-0" />}
            {r.proofReceived ? t('reservations:reservations.proofOnFile') : t('reservations:reservations.noProof')}
          </p>
        </div>
        <div className="min-w-0 text-sm">{open ? <Countdown until={r.until} now={now} kind="deadline" testId="rsv-row-countdown" /> : null}</div>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------------------------
// CRM-018 workspace
// ---------------------------------------------------------------------------------------------

export function ReservationWorkspace({ id }: { id: string }) {
  const { t } = useT();
  const q = useApiQuery<ReservationDetail>({ method: 'GET', path: `/reservations/${id}` }, { retry: false });
  const back = (
    <LinkButton href={SELL.reservations()} variant="quiet" size="sm" testId="rsv-back">
      {t('reservations:workspace.back')}
    </LinkButton>
  );
  if (q.isError) {
    return q.error instanceof ApiError && [403, 404].includes(q.error.problem.status) ? (
      <div className="space-y-4">
        {back}
        <h1 id="page-title" className="sr-only">
          {t('reservations:workspace.notFound')}
        </h1>
        <NotFoundState />
      </div>
    ) : (
      <ErrorState error={q.error} onRetry={() => void q.refetch()} />
    );
  }
  if (!q.data) {
    return (
      <div className="space-y-4">
        {back}
        <Loading lines={10} />
      </div>
    );
  }
  return <Workspace r={q.data} />;
}

function Workspace({ r }: { r: ReservationDetail }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const f = useSellFormat();
  const fmt = useSocietyFormat();
  const who = useWho();
  const now = useNow();
  const toast = useToast();
  const announce = useAnnounce();
  const problemToast = useProblemToast();
  const favourites = useFavourites();
  const cancel = useApiMutation<ReservationDetail>();
  const [dialog, setDialog] = useState<'cancel' | 'proof' | null>(null);
  const [problem, setProblem] = useState<unknown>(null);
  const open = r.state === 'reserved' || r.state === 'proof_received';
  const doCancel = async (reason?: string) => {
    setProblem(null);
    try {
      await cancel.mutateAsync({ method: 'POST', path: `/reservations/${r.id}/cancel`, body: { reason: reason ?? '' } });
      const message = t('reservations:workspace.cancelled', { ref: r.ref });
      toast.success(message);
      announce(message);
      return true;
    } catch (e) {
      setProblem(e);
      if (!(e instanceof ApiError) || !Object.keys(e.problem.errors ?? {}).length) problemToast(e);
      return false;
    }
  };
  const record = { id: r.id, title: `${r.lead.name} · ${r.ref}`, favouritable: true };
  return (
    <div className="@container space-y-5" data-testid="rsv-workspace" data-id={r.id} data-state={r.state}>
      <WorkspaceHeader
        breadcrumbs={[{ label: t('reservations:reservations.title'), href: SELL.reservations() }, { label: r.ref }]}
        entityLabel={t('reservations:workspace.entity')}
        title={r.lead.name}
        reference={r.ref}
        status={<ReservationBadge state={r.state} />}
        metrics={[
          { label: t('reservations:workspace.metrics.unit'), value: <Ref value={r.unit.ref} /> },
          { label: t('reservations:workspace.metrics.deadline'), value: <bdi className="whitespace-normal">{f.when(r.until)}</bdi> },
          { label: t('reservations:workspace.metrics.proof'), value: r.proof ? t('reservations:proof.state') : t('reservations:reservations.noProof') },
          { label: t('reservations:workspace.metrics.created'), value: <bdi className="whitespace-normal">{f.when(r.createdAt)}</bdi> },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2" data-testid="rsv-actions">
            <FavouriteButton record={record} isFavourite={favourites.isFavourite(r.id)} onToggle={() => void favourites.toggle(record)} testId="rsv-favourite" />
            {r.actions.tokenProof && (
              <Button className={WRAP} variant="primary" icon={Paperclip} onPress={() => setDialog('proof')} data-testid="rsv-token-proof">
                {t('reservations:workspace.tokenProof')}
              </Button>
            )}
            {r.actions.cancel && (
              <Button className={WRAP} variant="secondary" icon={Ban} onPress={() => setDialog('cancel')} data-testid="rsv-cancel">
                {t('reservations:workspace.cancel')}
              </Button>
            )}
            <Button className={WRAP} variant="quiet" icon={BadgeCheck} isDisabled disabledReason={t('reservations:workspace.confirmDisabled')} data-testid="rsv-confirm">
              {t('reservations:workspace.confirm')}
            </Button>
            <Button className={WRAP} variant="quiet" icon={FileText} isDisabled disabledReason={t('reservations:workspace.bookDisabled')} data-testid="rsv-book">
              {t('reservations:workspace.book')}
            </Button>
          </div>
        }
      />
      <SellingNav current="reservations" />
      <ul className="space-y-1 text-sm text-muted" data-testid="rsv-disabled-reasons">
        <li className="break-words">
          {t('reservations:workspace.confirm')}: {unbroken(t('reservations:workspace.confirmDisabled'))}
        </li>
        <li className="break-words">
          {t('reservations:workspace.book')}: {unbroken(t('reservations:workspace.bookDisabled'))}
        </li>
      </ul>
      {r.blocked.tokenProof && r.blocked.tokenProof !== 'no_permission' && open && <BlockedNote text={dt(`reservations:workspace.blocked.${r.blocked.tokenProof}`)} testId="rsv-proof-blocked" />}
      {r.blocked.cancel === 'no_permission' && <BlockedNote text={t('reservations:workspace.blocked.no_permission')} testId="rsv-manage-blocked" />}
      {problem !== null && dialog === null ? <ProblemAlert error={problem} /> : null}
      <EvidenceSteps state={r.state} />
      <div className="grid grid-cols-1 gap-5 @4xl:grid-cols-2">
        <section aria-labelledby="rsv-unit" className="space-y-2 rounded-tile border border-border/70 bg-panel p-3" data-testid="rsv-unit">
          <h2 id="rsv-unit" className="text-sm font-semibold text-text">
            {t('reservations:workspace.unitSection')}
          </h2>
          <ul className="space-y-1.5 text-sm">
            <li className="flex min-w-0 items-start gap-1.5">
              <Building2 aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
              <span className="min-w-0 break-words">
                <Link href={SELL.unit(r.unit.id)} data-testid="rsv-link-unit">
                  <Ref value={r.unit.ref} />
                </Link>{' '}
                · <bdi>{r.unit.projectName}</bdi>
              </span>
            </li>
            <li className="flex min-w-0 items-start gap-1.5">
              <UserRound aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
              <span className="min-w-0 break-words">
                {t('reservations:workspace.customer')}:{' '}
                <Link href={SELL.lead(r.lead.id)} data-testid="rsv-link-lead">
                  <bdi>{r.lead.name}</bdi> · <Ref value={r.lead.ref} />
                </Link>
              </span>
            </li>
            <li className="flex min-w-0 items-start gap-1.5">
              <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
              <span className="min-w-0 break-words">
                {t('reservations:workspace.hold')}: <Ref value={r.hold.id} /> ·{' '}
                <Link href={SELL.holds({ record: r.unit.id })} data-testid="rsv-link-hold">
                  {t('reservations:workspace.openHold')}
                </Link>
              </span>
            </li>
          </ul>
          {open && (
            <p className="text-sm" data-testid="rsv-deadline">
              <Countdown until={r.until} now={now} kind="deadline" testId="rsv-countdown" />
            </p>
          )}
          <p className="break-words text-xs text-muted">{unbroken(t('reservations:workspace.validity'))}</p>
          <p className="break-words text-xs text-muted" data-testid="rsv-quotation">
            {unbroken(t('reservations:workspace.quotation'))}
          </p>
          <p className="break-words text-xs text-muted" data-testid="rsv-made-by">
            {r.mine ? t('reservations:reservations.madeByYou') : r.createdByName ? t('reservations:reservations.madeBy', { name: r.createdByName }) : t('reservations:reservations.madeByColleague')}
          </p>
        </section>
        <section aria-labelledby="rsv-proof" className="space-y-2 rounded-tile border border-border/70 bg-panel p-3" data-testid="rsv-proof">
          <h2 id="rsv-proof" className="text-sm font-semibold text-text">
            {t('reservations:proof.title')}
          </h2>
          {r.proof ? (
            <>
              <p>
                <span className="inline-flex items-center gap-1.5 rounded-pill bg-info-soft px-2 py-0.5 text-sm font-medium text-text" data-testid="rsv-proof-state">
                  <FileClock aria-hidden className="size-4 shrink-0" />
                  {t('reservations:proof.state')}
                </span>
              </p>
              <dl className="grid grid-cols-1 gap-2 text-sm @md:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-xs text-muted">{t('reservations:proof.amount')}</dt>
                  <dd className="font-medium" data-testid="rsv-proof-amount">
                    <bdi dir="ltr" className="ltr-ref whitespace-normal">
                      {fmt.money(r.proof.amount).replace(/[\u00a0\u202f]/g, ' ')}
                    </bdi>
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted">{t('reservations:proof.paidOn')}</dt>
                  <dd className="font-medium">
                    <bdi>{fmt.date(r.proof.paidOn)}</bdi>
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted">{t('reservations:proof.payerRef')}</dt>
                  <dd className="font-medium">
                    <Ref value={r.proof.payerRef} />
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted">{t('reservations:proof.receivedAt')}</dt>
                  <dd className="font-medium">
                    <bdi>{f.when(r.proof.receivedAt)}</bdi>
                  </dd>
                </div>
                <div className="min-w-0 @md:col-span-2">
                  <dt className="text-xs text-muted">{t('reservations:proof.document')}</dt>
                  <dd data-testid="rsv-proof-document">
                    {r.proof.document ? (
                      <Link href={r.proof.document.href} className="inline-flex items-center gap-1.5">
                        <FileText aria-hidden className="size-4 shrink-0" />
                        <span>
                          {t('reservations:proof.openDocument', { ref: '' }).trim()} <Ref value={r.proof.document.ref} />
                        </span>
                      </Link>
                    ) : (
                      <span className="text-muted">{t('reservations:proof.documentWithheld')}</span>
                    )}
                  </dd>
                </div>
              </dl>
              <p className="break-words text-xs text-muted">{r.proof.receivedByMe ? t('reservations:proof.receivedByYou') : r.proof.receivedByName ? t('reservations:proof.receivedBy', { name: r.proof.receivedByName }) : t('reservations:proof.receivedByColleague')}</p>
            </>
          ) : (
            <p className="text-sm text-muted">{t('reservations:proof.none')}</p>
          )}
          <InlineAlert tone="warning" data-testid="rsv-not-payment">
            {unbroken(t('reservations:proof.notPayment'))}
          </InlineAlert>
        </section>
      </div>
      {r.cancellation && (
        <section aria-labelledby="rsv-cancellation" className="space-y-1 rounded-tile border border-border/70 bg-panel p-3 text-sm" data-testid="rsv-cancellation">
          <h2 id="rsv-cancellation" className="font-semibold text-text">
            {t('reservations:workspace.cancellation')}
          </h2>
          <p className="break-words">
            <bdi>{r.cancellation.reason}</bdi>
          </p>
          <p className="break-words text-xs text-muted">
            {r.cancellation.byMe ? t('reservations:workspace.cancelledByYou') : r.cancellation.byName ? t('reservations:workspace.cancelledBy', { name: r.cancellation.byName }) : t('reservations:workspace.cancelledByColleague')} · <bdi>{f.when(r.cancellation.at)}</bdi>
          </p>
        </section>
      )}
      <section aria-labelledby="rsv-history" className="space-y-2" data-testid="rsv-history">
        <h2 id="rsv-history" className="text-sm font-semibold text-text">
          {t('reservations:workspace.history')}
        </h2>
        {r.history.length === 0 ? (
          <p className="text-sm text-muted">{t('reservations:workspace.historyNone')}</p>
        ) : (
          <ol className="relative space-y-3 border-s border-border ps-5" aria-label={t('reservations:workspace.history')}>
            {r.history.map((e, i) => (
              <li key={`${e.at}-${i}`} className="relative text-sm" data-testid="rsv-event" data-action={e.action}>
                <span aria-hidden className="absolute -start-[1.6rem] top-1.5 size-2.5 rounded-pill bg-border-control" />
                <p className="break-words text-text">
                  <bdi className="font-medium">{e.action === 'expired' ? t('reservations:who.clock') : who(e.byName, e.mine)}</bdi>
                  {' · '}
                  {dt(`reservations:history.${e.action}`, {
                    unit: e.values?.unit ?? r.unit.ref,
                    amount: e.values?.amount ? fmt.money({ amount: e.values.amount, currency: 'PKR' }).replace(/[\u00a0\u202f]/g, ' ') : '',
                  })}
                </p>
                {e.note && (
                  <p className="break-words text-xs text-muted">
                    <bdi>{e.note}</bdi>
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
      <section aria-label={t('reservations:workspace.related')} data-testid="rsv-related">
        <RelatedRecords recordId={r.id} headingLevel={2} />
      </section>
      <ConfirmDialog
        isOpen={dialog === 'cancel'}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t('reservations:workspace.cancelTitle', { ref: r.ref })}
        effect={`${t('reservations:workspace.cancelBody')} ${t('reservations:drawer.reasonHint', { min: REASON_MIN, max: REASON_MAX })}`}
        confirmLabel={t('reservations:workspace.cancelConfirm')}
        destructive
        reasonLabel={t('reservations:drawer.reason')}
        problem={problem !== null ? <ProblemAlert error={problem} /> : undefined}
        onConfirm={doCancel}
      />
      {dialog === 'proof' && <TokenProofDrawer r={r} onClose={() => setDialog(null)} />}
    </div>
  );
}

const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;
const PAYER_REF = /^[A-Za-z0-9][A-Za-z0-9 /-]{1,38}[A-Za-z0-9]$/;
const today = () => new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10);

interface ProofFile {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  content: string;
}

/** A small fictional slip (plain text), for a demo without a file to hand. */
function demoSlip(name: string, ref: string): ProofFile {
  const text = `DEMO TRANSFER SLIP (fictional)\nReservation ${ref}\nThis is not a bank document and proves nothing.\n`;
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return { fileName: name, mimeType: 'text/plain', sizeBytes: bytes.length, content: `data:text/plain;base64,${btoa(bin)}` };
}

function readFile(file: File): Promise<ProofFile> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve({ fileName: file.name, mimeType: file.type, sizeBytes: file.size, content: String(reader.result) });
    reader.readAsDataURL(file);
  });
}

/** Record the token proof: inline validation first, the server's problems at their fields, a toast only after it accepted. */
function TokenProofDrawer({ r, onClose }: { r: ReservationDetail; onClose: () => void }) {
  const { t } = useT();
  const toast = useToast();
  const announce = useAnnounce();
  const problemToast = useProblemToast();
  const send = useKeyedCreate<ReservationDetail>('e4-token-proof');
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState('');
  const [payerRef, setPayerRef] = useState('');
  const [file, setFile] = useState<ProofFile | null>(null);
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<unknown>(null);
  const serverText = useFieldError(problem);
  /** The server's code for a field (a translation key; these fields carry no parameters). */
  const serverKey = (field: string) => (problem instanceof ApiError ? problem.problem.errors?.[field]?.[0]?.code : undefined);
  const normalised = amount.replace(/,/g, '').trim();
  // Translation keys (shown by the field itself), checked before anything is sent.
  const local = {
    amount: !normalised ? 'reservations:errors.amountRequired' : !AMOUNT.test(normalised) || Number(normalised) <= 0 ? 'reservations:errors.amountInvalid' : undefined,
    paidOn: !paidOn ? 'reservations:errors.paidOnRequired' : paidOn > today() ? 'reservations:errors.paidOnFuture' : undefined,
    payerRef: !payerRef.trim() ? 'reservations:errors.payerRefRequired' : !PAYER_REF.test(payerRef.trim()) ? 'reservations:errors.payerRefInvalid' : undefined,
    file: !file ? 'reservations:proof.fileRequired' : undefined,
  };
  const err = (field: keyof typeof local) => (tried ? local[field] : undefined) ?? serverKey(field);
  const dt = dynamicT(t);
  const text = (field: keyof typeof local) => {
    const key = tried ? local[field] : undefined;
    return key ? dt(key) : serverText(field);
  };
  const submit = async () => {
    setTried(true);
    setProblem(null);
    if (Object.values(local).some(Boolean)) return;
    try {
      await send.send({ method: 'POST', path: `/reservations/${r.id}/token-proof`, body: { amount: normalised, paidOn, payerRef: payerRef.trim(), ...file! } });
      const message = t('reservations:proof.saved');
      toast.success(message);
      announce(message);
      onClose();
    } catch (e) {
      setProblem(e);
      if (!(e instanceof ApiError) || !Object.keys(e.problem.errors ?? {}).length) problemToast(e);
    }
  };
  return (
    <Drawer
      isOpen
      onOpenChange={(o) => !o && onClose()}
      title={t('reservations:workspace.tokenProof')}
      subtitle={<Ref value={r.ref} />}
      testId="rsv-proof-drawer"
      footer={
        <div className="flex flex-wrap gap-2">
          <Button className={WRAP} variant="primary" icon={Paperclip} onPress={() => void submit()} isPending={send.isPending} data-testid="rsv-proof-save">
            {t('reservations:proof.save')}
          </Button>
          <Button className={WRAP} variant="secondary" onPress={onClose}>
            {t('reservations:drawer.cancel')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4" data-testid="rsv-proof-form">
        <p className="break-words text-sm text-muted">{t('reservations:proof.intro')}</p>
        <PlainTextField label={t('reservations:proof.amount')} description={t('reservations:proof.amountHint')} value={amount} onChange={setAmount} inputMode="decimal" dir="ltr" {...(err('amount') ? { errorKey: err('amount') } : {})} testId="rsv-proof-amount-input" />
        <div>
          <DateInput id="rsv-proof-paid-on" label={t('reservations:proof.paidOn')} value={paidOn} onChange={setPaidOn} max={today()} testId="rsv-proof-paid-on" />
          {text('paidOn') && (
            <p className="mt-1 text-xs font-medium text-error" data-testid="rsv-proof-paid-on-error">
              {text('paidOn')}
            </p>
          )}
        </div>
        <PlainTextField label={t('reservations:proof.payerRef')} description={t('reservations:proof.payerRefHint')} value={payerRef} onChange={setPayerRef} dir="ltr" {...(err('payerRef') ? { errorKey: err('payerRef') } : {})} testId="rsv-proof-payer-ref" />
        <div className="space-y-2" data-testid="rsv-proof-file">
          <p className="text-sm font-medium text-text">{t('reservations:proof.file')}</p>
          <p className="text-xs text-muted">{t('reservations:proof.fileHint')}</p>
          <div className="flex flex-wrap items-center gap-2">
            <FileTrigger acceptedFileTypes={['image/png', 'image/jpeg', 'image/webp', 'application/pdf']} onSelect={(files) => files?.[0] && void readFile(files[0]).then(setFile)}>
              <Button className={WRAP} variant="secondary" icon={Paperclip}>
                {t('reservations:proof.attach')}
              </Button>
            </FileTrigger>
            <Button className={WRAP} variant="quiet" icon={FileText} onPress={() => setFile(demoSlip(t('reservations:proof.sampleName'), r.ref))} data-testid="rsv-proof-sample">
              {t('reservations:proof.sample')}
            </Button>
          </div>
          <p className="break-words text-sm text-muted" role="status" data-testid="rsv-proof-file-status">
            {file ? t('reservations:proof.attached', { name: file.fileName }) : t('reservations:proof.noFile')}
          </p>
          {text('file') && (
            <p className="text-xs font-medium text-error" data-testid="rsv-proof-file-error">
              {text('file')}
            </p>
          )}
        </div>
        {problem !== null && <ProblemAlert error={problem} />}
        <InlineAlert tone="warning">{unbroken(t('reservations:proof.notPayment'))}</InlineAlert>
      </div>
    </Drawer>
  );
}
