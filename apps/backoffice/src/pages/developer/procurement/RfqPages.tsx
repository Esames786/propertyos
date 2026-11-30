import { ApiError, RFQ_FILTERS, type PayablesEvidence, type PoView, type RfqFilter, type RfqList, type RfqOptions, type RfqView, type SupplierQuoteView } from '@repo/contracts';
import { Badge, Button, ConfirmDialog, Drawer, dynamicT, EmptyState, ErrorState, FilterPills, InlineAlert, Link, NotFoundState, PageHeader, Panel, PlainTextArea, PlainTextField, useApiQuery, useKeyedCreate, useNavigation, useQueryParam, useQueryParams, useSession, useT, useToast, WorkspaceHeader } from '@repo/ui';
import { Ban, BadgeCheck, CalendarClock, FilePlus2, Plus, ShoppingCart, TrendingDown, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { moneyText } from '../payables/money';
import {
  Amount,
  InlineAmount,
  SepItem,
  ChoiceList,
  DateInput,
  DemoTag,
  EntityBar,
  EvidenceLine,
  EvidencePicker,
  Fact,
  FactGrid,
  fieldErrorKey,
  KEEP,
  LinkButton,
  Loading,
  PAY,
  ProblemAlert,
  PROC,
  ProcHistory,
  ProcNav,
  ProvisionalNotice,
  Qty,
  QuoteBadge,
  Ref,
  RfqBadge,
  ScopeLine,
  SearchSelect,
  SUP_TARGET,
  useAction,
  useOnce,
  unbroken,
  useEntityParam,
  useFieldError,
  useProblemToast,
  useProjectParam,
  useSocietyFormat,
  WRAP,
} from './pkit';
import { FavouriteStar, ProcRelated } from './connect';
import { lineValueOf, RaiseRfqDrawer, useCategory } from './RequestPages';

/**
 * Gate E.9 PROC-004 RFQs and PROC-005 the supplier quotation comparison (candidate, PARTIAL). An RFQ goes only
 * to suppliers of its request's legal entity (E.8's scoped list). The comparison is a table where there is room
 * and a list on a narrow screen (320 px / 200 % text). The lowest total is marked, never selected for the person
 * (owner decision E-31): the selection names its quote and a written reason.
 */

export function RfqListPage() {
  const { t } = useT();
  const dt = dynamicT(t);
  const fmt = useSocietyFormat();
  const set = useQueryParams();
  const [entity, setEntity] = useEntityParam();
  const [project, setProject] = useProjectParam();
  const [stateParam] = useQueryParam('state');
  const [search] = useQueryParam('q');
  const [raising, setRaising] = useState(false);
  const state: RfqFilter = (RFQ_FILTERS as readonly string[]).includes(stateParam ?? '') ? (stateParam as RfqFilter) : 'all';
  const q = useApiQuery<RfqList>({ method: 'GET', path: '/rfqs', query: { ...(entity ? { entity } : {}), ...(project ? { project } : {}), ...(state !== 'all' ? { state } : {}), ...(search ? { q: search } : {}) } }, KEEP);
  if (q.isError) return q.error instanceof ApiError && q.error.problem.status === 404 ? <NotFoundState headingLevel={1} actions={<LinkButton href={PROC.rfqs()}>{t('procurement:requests.allProjects')}</LinkButton>} /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Loading lines={8} />;
  const d = q.data;
  return (
    <div className="@container space-y-5" data-testid="proc-rfqs">
      <PageHeader
        title={t('procurement:rfqs.title')}
        description={t('procurement:rfqs.intro')}
        breadcrumbs={[{ label: t('procurement:overview.title'), href: PROC.overview() }]}
        actions={
          d.canCreate ? (
            <Button className={WRAP} variant="primary" icon={FilePlus2} onPress={() => setRaising(true)} data-testid="proc-new-rfq">
              {t('procurement:rfqs.new')}
            </Button>
          ) : undefined
        }
      />
      <ProcNav current="rfqs" />
      <ProvisionalNotice screen="rfqs" />
      <EntityBar scope={{ ...d.scope, scopeLimited: false }} onChange={setEntity} />
      <FilterPills label={t('procurement:rfqs.filterLabel')} options={RFQ_FILTERS.map((f) => ({ id: f, label: dt(`procurement:rfqs.filter.${f}`), count: d.counts[f] }))} value={state} onChange={(v) => set({ state: v === 'all' ? null : v })} testId="proc-rfq-filter" />
      <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2">
        <SearchSelect label={t('procurement:filters.project')} value={project ?? 'all'} onChange={(v) => setProject(v === 'all' ? null : v)} options={[{ id: 'all', label: t('procurement:filters.allProjects') }, ...d.scope.projects.map((p) => ({ id: p.id, label: p.name }))]} testId="proc-rfq-project" />
        <PlainTextField label={t('procurement:rfqs.search')} description={t('procurement:rfqs.searchHint')} value={search ?? ''} onChange={(v) => set({ q: v.trim() ? v : null })} optional testId="proc-rfq-search" />
      </div>
      <ScopeLine scope={d.scope} />
      {d.items.length === 0 ? (
        <EmptyState title={t(state !== 'all' || project || search ? 'procurement:rfqs.noneFiltered' : 'procurement:rfqs.none')} body={t('procurement:rfqs.noneHint')} actions={<LinkButton href={PROC.requests({ state: 'to_source' })}>{t('procurement:rfqs.toSource')}</LinkButton>} />
      ) : (
        <ul className="space-y-2" data-testid="proc-rfq-list">
          {d.items.map((r) => (
            <li key={r.id} className="min-w-0 rounded-tile border border-border/70 bg-panel p-3 shadow-card" data-testid="proc-rfq" data-id={r.id} data-state={r.state}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <Link href={PROC.rfq(r.id)} className="min-w-0 max-w-full font-semibold" data-testid="proc-rfq-link">
                      <Ref value={r.ref} />
                    </Link>
                    {r.demo && <DemoTag />}
                  </p>
                  <p className="text-sm break-words">
                    <bdi>{r.title}</bdi>
                  </p>
                  <p className="text-xs text-muted">
                    <bdi>{r.project.name}</bdi> · {t('procurement:rfqs.fromRequest')} <Link href={PROC.request(r.prId)}><Ref value={r.prRef} /></Link> · {t('procurement:rfqs.dueOn', { date: fmt.date(r.responseDue) })}
                  </p>
                </div>
                <p className="text-sm" data-testid="proc-rfq-counts">
                  {t('procurement:rfqs.quotesOf', { quotes: fmt.count(r.quoteCount), suppliers: fmt.count(r.supplierCount) })}
                </p>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <RfqBadge state={r.state} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {raising && <ChooseRequestDrawer onClose={() => setRaising(false)} />}
    </div>
  );
}

/** "New RFQ" from the list: choose an approved request first (only ones the maker may use), then its suppliers. */
function ChooseRequestDrawer({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const o = useApiQuery<RfqOptions>({ method: 'GET', path: '/rfqs/options' });
  const [pr, setPr] = useState<string | null>(null);
  const chosen = o.data?.requests.find((r) => r.id === pr);
  if (chosen) return <RaiseRfqDrawer pr={chosen} onClose={onClose} />;
  return (
    <Drawer isOpen onOpenChange={(open) => !open && onClose()} title={t('procurement:rfqs.newTitle')} testId="proc-rfq-choose">
      {o.isError ? (
        <ErrorState error={o.error} onRetry={() => void o.refetch()} />
      ) : !o.data ? (
        <Loading lines={4} />
      ) : o.data.requests.length === 0 ? (
        <EmptyState title={t('procurement:rfqs.noRequests')} body={t('procurement:rfqs.noRequestsHint')} actions={<LinkButton href={PROC.requests({ state: 'submitted' })}>{t('procurement:requests.title')}</LinkButton>} />
      ) : (
        <SearchSelect label={t('procurement:rfqs.request')} description={t('procurement:rfqs.requestHint')} value={pr} onChange={setPr} options={o.data.requests.map((r) => ({ id: r.id, label: r.title, hint: `${r.ref} · ${r.project.name}` }))} testId="proc-rfq-request" />
      )}
    </Drawer>
  );
}

// ---------------------------------------------------------------------------------------------
// PROC-005 comparison
// ---------------------------------------------------------------------------------------------

export function ComparisonPage({ id }: { id: string }) {
  const { t } = useT();
  const fmt = useSocietyFormat();
  const category = useCategory();
  const { allows } = useSession();
  const q = useApiQuery<RfqView>({ method: 'GET', path: `/rfqs/${id}` });
  const act = useAction<RfqView>();
  const [recording, setRecording] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [withdrawing, setWithdrawing] = useState<SupplierQuoteView | null>(null);
  const [cancelling, setCancelling] = useState(false);
  if (q.isError) return q.error instanceof ApiError && q.error.problem.status === 404 ? <NotFoundState headingLevel={1} actions={<LinkButton href={PROC.rfqs()}>{t('procurement:rfqs.back')}</LinkButton>} /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Loading lines={10} />;
  const r = q.data;
  const live = r.quotes.filter((x) => x.state === 'recorded');
  const supplierLink = (s: { id: string; name: string }) => (allows(SUP_TARGET) ? <Link href={PAY.supplier(s.id)}><bdi>{s.name}</bdi></Link> : <bdi>{s.name}</bdi>);
  return (
    <div className="@container space-y-5" data-testid="proc-comparison" data-id={r.id} data-state={r.state}>
      <WorkspaceHeader
        breadcrumbs={[{ label: t('procurement:rfqs.title'), href: PROC.rfqs() }, { label: unbroken(r.ref) }]}
        entityLabel={t('procurement:comparison.entity')}
        title={r.title}
        reference={r.ref}
        status={<span className="flex flex-wrap gap-1.5"><RfqBadge state={r.state} />{r.demo && <DemoTag />}</span>}
        metrics={[
          { label: t('procurement:rfqs.responseDue'), value: fmt.date(r.responseDue) },
          { label: t('procurement:comparison.invited'), value: fmt.count(r.supplierCount) },
          { label: t('procurement:comparison.quotes'), value: fmt.count(r.quoteCount) },
          { label: t('procurement:requests.project'), value: <bdi>{r.project.name}</bdi> },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2" data-testid="proc-comparison-actions">
            <FavouriteStar id={r.id} title={`${r.title} · ${r.ref}`} />
            {r.actions.recordQuote && (
              <Button className={WRAP} variant="primary" icon={Plus} onPress={() => setRecording(true)} data-testid="proc-record-quote">
                {t('procurement:comparison.recordQuote')}
              </Button>
            )}
            {r.actions.createPo && (
              <Button className={WRAP} variant="primary" icon={ShoppingCart} onPress={() => setOrdering(true)} data-testid="proc-create-po">
                {t('procurement:comparison.createPo')}
              </Button>
            )}
            {r.po && (
              <LinkButton href={PROC.order(r.po.id)} icon={ShoppingCart} testId="proc-comparison-po">
                {t('procurement:comparison.openPo', { ref: r.po.ref })}
              </LinkButton>
            )}
            {r.actions.cancel && (
              <Button className={WRAP} variant="quiet" icon={Ban} onPress={() => setCancelling(true)} data-testid="proc-rfq-cancel">
                {t('procurement:comparison.cancel')}
              </Button>
            )}
          </div>
        }
      />
      <ProcNav current="rfqs" />
      <ProvisionalNotice screen="comparison" />
      {act.error ? <ProblemAlert error={act.error} /> : null}
      <Panel title={t('procurement:comparison.lines')} description={t('procurement:comparison.linesHint')}>
        <FactGrid testId="proc-comparison-facts">
          <Fact label={t('procurement:comparison.request')}>
            <Link href={PROC.request(r.prId)}>
              <Ref value={r.prRef} />
            </Link>
          </Fact>
          <Fact label={t('procurement:entity')}>
            <bdi>{r.legalEntity.name}</bdi>
          </Fact>
        </FactGrid>
        <ul className="mt-3 space-y-1 text-sm" data-testid="proc-comparison-lines">
          {r.lines.map((l, i) => (
            <li key={l.id} className="flex flex-wrap gap-x-2">
              <span className="text-muted">{i + 1}.</span>
              <bdi className="min-w-0 break-words">{l.description}</bdi>
              <span className="text-muted">
                · <Qty value={l.quantity} uom={l.uom} /> · {category(l.category)}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title={t('procurement:comparison.invitedTitle')} description={t('procurement:comparison.invitedHint')}>
        <ul className="flex flex-wrap gap-2" data-testid="proc-comparison-invited">
          {r.invited.map((s) => (
            <li key={s.id} className="inline-flex items-center gap-1.5 rounded-pill border border-border px-3 py-1 text-sm" data-quoted={s.quoted}>
              {supplierLink(s)}
              <span className="text-xs text-muted">{t(s.quoted ? 'procurement:comparison.quoted' : 'procurement:comparison.awaiting')}</span>
            </li>
          ))}
        </ul>
      </Panel>
      <section aria-labelledby="proc-compare-title" className="space-y-3">
        <h2 id="proc-compare-title" className="text-lg font-semibold">
          {t('procurement:comparison.compareTitle')}
        </h2>
        <p className="text-sm text-muted">{t('procurement:comparison.compareHint')}</p>
        {live.length === 0 ? (
          <EmptyState title={t('procurement:comparison.noQuotes')} body={t('procurement:comparison.noQuotesHint')} />
        ) : (
          <>
            <CompareTable rfq={r} quotes={live} />
            <CompareList rfq={r} quotes={live} onWithdraw={r.actions.withdrawQuote ? setWithdrawing : undefined} />
          </>
        )}
      </section>
      {r.selection ? (
        <Panel title={t('procurement:comparison.selectionTitle')}>
          <div className="space-y-2 text-sm" data-testid="proc-selection" data-lowest={r.selection.selectedIsLowest}>
            <p className="flex flex-wrap items-center gap-2">
              <BadgeCheck aria-hidden className="size-4 text-success" />
              <bdi className="font-semibold">{r.selection.supplierName}</bdi>
              <SepItem>
                <Ref value={r.selection.quoteRef} />
              </SepItem>
              <SepItem>
                <Amount value={r.selection.total} />
              </SepItem>
            </p>
            <p>{t(r.selection.selectedIsLowest ? 'procurement:comparison.wasLowest' : 'procurement:comparison.wasNotLowest')}</p>
            <p className="rounded-tile bg-sunken p-2">
              <span className="text-xs text-muted">{t('procurement:comparison.reason')}: </span>
              <bdi>{r.selection.reason}</bdi>
            </p>
            <p className="text-xs text-muted">
              <bdi>{r.selection.byName}</bdi> · {fmt.date(r.selection.at)}
            </p>
          </div>
        </Panel>
      ) : r.actions.select ? (
        <SelectQuote rfq={r} quotes={live} onDone={() => void q.refetch()} />
      ) : null}
      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-2">
        <ProcRelated id={r.id} />
        <Panel title={t('procurement:history.title')}>
          <ProcHistory events={r.history} />
        </Panel>
      </div>
      {recording && <RecordQuoteDrawer rfq={r} onClose={() => setRecording(false)} />}
      {ordering && <CreatePoDrawer rfq={r} onClose={() => setOrdering(false)} />}
      <ConfirmDialog
        isOpen={!!withdrawing}
        onOpenChange={(o) => !o && setWithdrawing(null)}
        title={t('procurement:comparison.withdrawTitle')}
        effect={t('procurement:comparison.withdrawEffect', { supplier: withdrawing?.supplier.name ?? '' })}
        confirmLabel={t('procurement:comparison.withdraw')}
        destructive
        reasonLabel={t('procurement:common.reason')}
        onConfirm={async (reason) => {
          const ok = await act.run(`/rfqs/${r.id}/quotes/${withdrawing!.id}/withdraw`, { reason }, t('procurement:comparison.withdrawn'));
          if (ok) setWithdrawing(null);
          return !!ok;
        }}
        problem={act.error ? <ProblemAlert error={act.error} /> : undefined}
      />
      <ConfirmDialog
        isOpen={cancelling}
        onOpenChange={setCancelling}
        title={t('procurement:comparison.cancelTitle')}
        effect={t('procurement:comparison.cancelEffect')}
        confirmLabel={t('procurement:comparison.cancel')}
        destructive
        reasonLabel={t('procurement:common.reason')}
        onConfirm={async (reason) => {
          const ok = await act.run(`/rfqs/${r.id}/cancel`, { reason }, t('procurement:comparison.cancelled', { ref: r.ref }));
          if (ok) setCancelling(false);
          return !!ok;
        }}
        problem={act.error ? <ProblemAlert error={act.error} /> : undefined}
      />
    </div>
  );
}

function LowestTag() {
  const { t } = useT();
  return (
    <Badge tone="info" icon={TrendingDown} data-testid="proc-lowest">
      {t('procurement:comparison.lowest')}
    </Badge>
  );
}

function ExpiredTag() {
  const { t } = useT();
  return (
    <Badge tone="warning" icon={CalendarClock} data-testid="proc-expired">
      {t('procurement:comparison.expired')}
    </Badge>
  );
}

/** The comparison as a table, where its container has room (a real table: headers, scope, caption). */
function CompareTable({ rfq, quotes }: { rfq: RfqView; quotes: SupplierQuoteView[] }) {
  const { t } = useT();
  const fmt = useSocietyFormat();
  return (
    <div className="hidden overflow-x-auto rounded-card border border-border/70 bg-panel shadow-card @3xl:block" data-testid="proc-compare-table-wrap">
      <table className="w-full min-w-[40rem] border-collapse text-sm" data-testid="proc-compare-table">
        <caption className="sr-only">{t('procurement:comparison.tableCaption', { ref: rfq.ref })}</caption>
        <thead>
          <tr className="border-b border-border text-start">
            <th scope="col" className="p-3 text-start font-medium text-muted">
              {t('procurement:comparison.line')}
            </th>
            {quotes.map((x) => (
              <th key={x.id} scope="col" className="p-3 text-end align-bottom font-semibold" data-quote={x.id}>
                <bdi className="block">{x.supplier.name}</bdi>
                <span className="mt-1 flex flex-wrap justify-end gap-1">
                  {x.lowest && <LowestTag />}
                  {x.expired && <ExpiredTag />}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rfq.lines.map((l) => (
            <tr key={l.id} className="border-b border-border/60">
              <th scope="row" className="p-3 text-start font-normal">
                <bdi className="block">{l.description}</bdi>
                <span className="text-xs text-muted">
                  <Qty value={l.quantity} uom={l.uom} />
                </span>
              </th>
              {quotes.map((x) => {
                const ql = x.lines.find((y) => y.rfqLineId === l.id);
                return (
                  <td key={x.id} className="p-3 text-end">
                    {ql ? (
                      <>
                        <Amount value={ql.lineTotal} className="block font-medium" />
                        <span className="text-xs text-muted">
                          {t('procurement:comparison.each')} <Amount value={ql.unitPrice} />
                        </span>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="border-b border-border font-semibold">
            <th scope="row" className="p-3 text-start">
              {t('procurement:comparison.total')}
            </th>
            {quotes.map((x) => (
              <td key={x.id} className="p-3 text-end" data-testid="proc-compare-total" data-quote={x.id} data-amount={x.total.amount}>
                <Amount value={x.total} />
              </td>
            ))}
          </tr>
          <tr className="border-b border-border/60">
            <th scope="row" className="p-3 text-start font-normal text-muted">
              {t('procurement:comparison.delivery')}
            </th>
            {quotes.map((x) => (
              <td key={x.id} className="p-3 text-end">
                {t('procurement:comparison.days', { count: x.deliveryDays })}
              </td>
            ))}
          </tr>
          <tr className="border-b border-border/60">
            <th scope="row" className="p-3 text-start font-normal text-muted">
              {t('procurement:comparison.validUntil')}
            </th>
            {quotes.map((x) => (
              <td key={x.id} className="p-3 text-end">
                {fmt.date(x.validUntil)}
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row" className="p-3 text-start font-normal text-muted">
              {t('procurement:comparison.document')}
            </th>
            {quotes.map((x) => (
              <td key={x.id} className="p-3 text-end">
                <span className="block">
                  <Ref value={x.supplierQuoteNo} />
                </span>
                <EvidenceLine evidence={x.evidence} />
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** The comparison as a list: the same facts, one card per quote (narrow screens and 200 % text). */
function CompareList({ rfq, quotes, onWithdraw }: { rfq: RfqView; quotes: SupplierQuoteView[]; onWithdraw?: ((q: SupplierQuoteView) => void) | undefined }) {
  const { t } = useT();
  const fmt = useSocietyFormat();
  return (
    <ul className="grid grid-cols-1 gap-3 @3xl:grid-cols-2" data-testid="proc-compare-list">
      {quotes.map((x) => (
        <li key={x.id} className="min-w-0 space-y-2 rounded-tile border border-border/70 bg-panel p-3 shadow-card" data-testid="proc-quote" data-id={x.id} data-lowest={x.lowest} data-expired={x.expired}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <bdi className="block font-semibold break-words">{x.supplier.name}</bdi>
              <span className="block text-xs text-muted">
                <Ref value={x.ref} /> · {t('procurement:comparison.supplierRef')} <Ref value={x.supplierQuoteNo} />
              </span>
              <span className="flex flex-wrap gap-1.5">
                <QuoteBadge state={x.state} />
                {x.lowest && <LowestTag />}
                {x.expired && <ExpiredTag />}
              </span>
            </div>
            <Amount value={x.total} className="text-base font-semibold" />
          </div>
          <ul className="space-y-1 text-sm @3xl:hidden">
            {rfq.lines.map((l) => {
              const ql = x.lines.find((y) => y.rfqLineId === l.id);
              return (
                <li key={l.id} className="flex flex-wrap justify-between gap-x-2">
                  <bdi className="min-w-0 break-words">{l.description}</bdi>
                  {ql ? <Amount value={ql.lineTotal} /> : <span>—</span>}
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted">
            {t('procurement:comparison.days', { count: x.deliveryDays })} · {t('procurement:comparison.validUntilOn', { date: fmt.date(x.validUntil) })}
          </p>
          <EvidenceLine evidence={x.evidence} />
          {x.note ? (
            <p className="text-xs break-words text-muted">
              <bdi>{x.note}</bdi>
            </p>
          ) : null}
          {onWithdraw && (
            <Button className={WRAP} size="sm" variant="quiet" icon={Undo2} onPress={() => onWithdraw(x)} data-testid="proc-quote-withdraw">
              {t('procurement:comparison.withdraw')}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The selection: no quote is pre-chosen (E-31), the lowest is only marked, a written reason is required. */
function SelectQuote({ rfq, quotes, onDone }: { rfq: RfqView; quotes: SupplierQuoteView[]; onDone: () => void }) {
  const { t } = useT();
  const act = useAction<RfqView>();
  const fe = useFieldError(act.error);
  const [quoteId, setQuoteId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  return (
    <Panel title={t('procurement:comparison.selectTitle')} description={t('procurement:comparison.selectHint')}>
      <div className="space-y-4" data-testid="proc-select">
        <ChoiceList
          label={t('procurement:comparison.selectLabel')}
          value={quoteId}
          onChange={setQuoteId}
          testId="proc-select-quote"
          error={fe('quoteId')}
          options={quotes.map((x) => ({
            id: x.id,
            isDisabled: x.expired,
            label: (
              <span className="flex flex-wrap items-center gap-2">
                <bdi className="font-medium">{x.supplier.name}</bdi>
                <SepItem>
                  <Amount value={x.total} />
                </SepItem>
              </span>
            ),
            hint: [t('procurement:comparison.days', { count: x.deliveryDays }), x.lowest ? t('procurement:comparison.lowestHint') : '', x.expired ? t('procurement:comparison.expired') : ''].filter(Boolean).join(' · '),
          }))}
        />
        <PlainTextArea label={t('procurement:comparison.reason')} description={t('procurement:comparison.reasonHint')} value={reason} onChange={setReason} errorKey={fieldErrorKey(act.error, 'reason')} testId="proc-select-reason" />
        {fe('reason') && <p className="text-xs font-medium text-error">{fe('reason')}</p>}
        {act.error && !(act.error instanceof ApiError && Object.keys(act.error.problem.errors ?? {}).length) ? <ProblemAlert error={act.error} /> : null}
        <Button className={WRAP} variant="primary" icon={BadgeCheck} isPending={act.pending} onPress={() => void act.run(`/rfqs/${rfq.id}/select`, { quoteId: quoteId ?? '', reason }, t('procurement:comparison.selected')).then((r) => r && onDone())} data-testid="proc-select-save">
          {t('procurement:comparison.select')}
        </Button>
      </div>
    </Panel>
  );
}

function RecordQuoteDrawer({ rfq, onClose }: { rfq: RfqView; onClose: () => void }) {
  const { t } = useT();
  const toast = useToast();
  const problem = useProblemToast();
  const create = useKeyedCreate<RfqView>('sqt');
  const [error, setError] = useState<unknown>(null);
  const fe = useFieldError(error);
  const open = rfq.invited.filter((s) => !s.quoted);
  const [f, setF] = useState({ supplierId: open.length === 1 ? open[0]!.id : '', supplierQuoteNo: '', quotedOn: rfq.today, validUntil: '', deliveryDays: '', note: '' });
  const [prices, setPrices] = useState<string[]>(rfq.lines.map(() => ''));
  const [evidence, setEvidence] = useState<PayablesEvidence | undefined>(undefined);
  const total = rfq.lines.reduce((s, l, i) => s + lineValueOf(l.quantity, prices[i] ?? ''), 0n);
  const once = useOnce();
  const save = async () => {
    setError(null);
    if (!once.start()) return;
    try {
      await create.send({ method: 'POST', path: `/rfqs/${rfq.id}/quotes`, body: { ...f, lines: rfq.lines.map((l, i) => ({ rfqLineId: l.id, unitPrice: prices[i] })), ...(evidence ? { evidence } : {}) } });
      toast.success(t('procurement:comparison.quoteRecorded'));
      onClose();
    } catch (e) {
      once.fail();
      setError(e);
      if (!(e instanceof ApiError) || !Object.keys(e.problem.errors ?? {}).length) problem(e);
    }
  };
  const supplierName = open.find((s) => s.id === f.supplierId)?.name ?? '';
  return (
    <Drawer
      isOpen
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      title={t('procurement:comparison.recordTitle')}
      subtitle={<Ref value={rfq.ref} />}
      testId="proc-quote-drawer"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button className={WRAP} variant="quiet" onPress={onClose}>
            {t('procurement:common.cancel')}
          </Button>
          <Button className={WRAP} variant="primary" icon={Plus} isPending={create.isPending} onPress={() => void save()} data-testid="proc-quote-save">
            {t('procurement:comparison.recordSave')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <InlineAlert tone="info">{t('procurement:comparison.recordHint')}</InlineAlert>
        <SearchSelect label={t('procurement:comparison.supplier')} value={f.supplierId || null} onChange={(v) => setF({ ...f, supplierId: v })} options={open.map((s) => ({ id: s.id, label: s.name, hint: s.ref }))} errorText={fe('supplierId')} testId="proc-quote-supplier" />
        <PlainTextField label={t('procurement:comparison.supplierQuoteNo')} value={f.supplierQuoteNo} onChange={(v) => setF({ ...f, supplierQuoteNo: v })} dir="ltr" errorKey={fieldErrorKey(error, 'supplierQuoteNo')} testId="proc-quote-no" />
        <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
          <DateInput id="proc-quote-on" label={t('procurement:comparison.quotedOn')} value={f.quotedOn} max={rfq.today} onChange={(v) => setF({ ...f, quotedOn: v })} testId="proc-quote-on" />
          <DateInput id="proc-quote-valid" label={t('procurement:comparison.validUntil')} value={f.validUntil} min={f.quotedOn || undefined} onChange={(v) => setF({ ...f, validUntil: v })} testId="proc-quote-valid" />
        </div>
        {(fe('quotedOn') || fe('validUntil')) && <p className="text-xs font-medium text-error">{fe('quotedOn') ?? fe('validUntil')}</p>}
        <PlainTextField label={t('procurement:comparison.deliveryDays')} value={f.deliveryDays} onChange={(v) => setF({ ...f, deliveryDays: v })} inputMode="numeric" dir="ltr" errorKey={fieldErrorKey(error, 'deliveryDays')} testId="proc-quote-days" />
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-text">{t('procurement:comparison.prices')}</legend>
          {rfq.lines.map((l, i) => (
            <div key={l.id} className="space-y-1 rounded-tile border border-border p-3">
              <p className="text-sm">
                <bdi className="font-medium">{l.description}</bdi> · <Qty value={l.quantity} uom={l.uom} />
              </p>
              <PlainTextField label={t('procurement:comparison.unitPrice')} value={prices[i] ?? ''} onChange={(v) => setPrices(prices.map((p, j) => (j === i ? v : p)))} inputMode="decimal" dir="ltr" errorKey={fieldErrorKey(error, `lines.${i}.unitPrice`)} testId={`proc-quote-price-${i}`} />
              <p className="text-xs text-muted">
                {t('procurement:lines.lineTotal')}: <Amount value={{ amount: moneyText(lineValueOf(l.quantity, prices[i] ?? '')), currency: 'PKR' }} />
              </p>
            </div>
          ))}
        </fieldset>
        <p className="flex flex-wrap justify-between gap-2 border-t border-border pt-2 font-semibold" data-testid="proc-quote-total">
          <span>{t('procurement:comparison.total')}</span>
          <Amount value={{ amount: moneyText(total), currency: 'PKR' }} />
        </p>
        <EvidencePicker value={evidence} onChange={setEvidence} kind="other" sampleName={t('procurement:comparison.sampleQuote', { supplier: supplierName || t('procurement:comparison.supplier'), ref: f.supplierQuoteNo || rfq.ref })} error={fe('evidence')} testId="proc-quote-evidence" />
        <PlainTextArea label={t('procurement:comparison.note')} value={f.note} onChange={(v) => setF({ ...f, note: v })} optional testId="proc-quote-note" />
        {error ? <ProblemAlert error={error} /> : null}
      </div>
    </Drawer>
  );
}

function CreatePoDrawer({ rfq, onClose }: { rfq: RfqView; onClose: () => void }) {
  const { t } = useT();
  const toast = useToast();
  const problem = useProblemToast();
  const { navigate } = useNavigation();
  const create = useKeyedCreate<PoView>('pco');
  const [error, setError] = useState<unknown>(null);
  const fe = useFieldError(error);
  const [deliverBy, setDeliverBy] = useState('');
  const [terms, setTerms] = useState('');
  const once = useOnce();
  const save = async () => {
    setError(null);
    if (!once.start()) return;
    try {
      const po = await create.send({ method: 'POST', path: '/purchase-orders', body: { rfqId: rfq.id, deliverBy, terms } });
      toast.success(t('procurement:orders.created', { ref: po.ref }));
      navigate(PROC.order(po.id));
    } catch (e) {
      once.fail();
      setError(e);
      if (!(e instanceof ApiError) || !Object.keys(e.problem.errors ?? {}).length) problem(e);
    }
  };
  return (
    <Drawer
      isOpen
      onOpenChange={(o) => !o && onClose()}
      title={t('procurement:comparison.createPoTitle')}
      subtitle={rfq.selection ? <bdi>{rfq.selection.supplierName}</bdi> : undefined}
      testId="proc-po-drawer"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button className={WRAP} variant="quiet" onPress={onClose}>
            {t('procurement:common.cancel')}
          </Button>
          <Button className={WRAP} variant="primary" icon={ShoppingCart} isPending={create.isPending} onPress={() => void save()} data-testid="proc-po-save">
            {t('procurement:comparison.createPoSave')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <InlineAlert tone="info">{t('procurement:comparison.createPoHint')}</InlineAlert>
        {rfq.selection && (
          <p className="text-sm">
            {t('procurement:comparison.createPoFrom')} <Ref value={rfq.selection.quoteRef} /> · <InlineAmount value={rfq.selection.total} className="font-semibold" />
          </p>
        )}
        <DateInput id="proc-po-deliver" label={t('procurement:orders.deliverBy')} value={deliverBy} min={rfq.today} onChange={setDeliverBy} testId="proc-po-deliver" />
        {fe('deliverBy') && <p className="text-xs font-medium text-error">{fe('deliverBy')}</p>}
        <PlainTextArea label={t('procurement:orders.terms')} value={terms} onChange={setTerms} optional errorKey={fieldErrorKey(error, 'terms')} testId="proc-po-terms" />
        {error ? <ProblemAlert error={error} /> : null}
      </div>
    </Drawer>
  );
}

