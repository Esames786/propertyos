import { ApiError, PO_FILTERS, type MatchOptions, type MatchView, type PoFilter, type PoList, type PoView } from '@repo/contracts';
import { Button, ConfirmDialog, Drawer, dynamicT, EmptyState, ErrorState, FilterPills, InlineAlert, Link, NotFoundState, PageHeader, Panel, PlainTextArea, PlainTextField, UrlTabs, useApiQuery, useKeyedCreate, useQueryParam, useQueryParams, useSession, useT, useToast, WorkspaceHeader } from '@repo/ui';
import { Ban, CheckCircle2, ClipboardCheck, FilePen, Link2, PackageCheck, PencilLine, Send, ShieldAlert, ShieldCheck, Undo2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { moneyText, paisaOf } from '../payables/money';
import {
  AmendmentBadge,
  Amount,
  InlineAmount,
  SepItem,
  BlockedNote,
  CommitmentBoundary,
  CommittedLabel,
  CostCentreName,
  DateInput,
  DemoTag,
  EntityBar,
  EXP_TARGET,
  ExceptionBadge,
  Fact,
  FactGrid,
  fieldErrorKey,
  KEEP,
  LinkButton,
  Loading,
  MatchBadge,
  MetricAmount,
  PAY,
  PoBadge,
  ProblemAlert,
  PROC,
  ProcHistory,
  ProcNav,
  ProvisionalNotice,
  Qty,
  ReceiptBadge,
  Ref,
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
import { lineValueOf, useCategory } from './RequestPages';

/**
 * Gate E.9 PROC-006 purchase orders and PROC-007 the order workspace (candidate, PARTIAL). An approved or issued
 * order is a commitment, "Committed — not an expense"; it is never edited, only amended, and an amendment applies
 * once someone other than its maker approves it. Receipts never exceed the order. A supplier bill (E.8) is
 * matched three ways against the order and its receipts with zero tolerance (E-31); any difference holds the
 * bill until a second person approves the exception. Nothing here posts, pays or settles anything.
 */

export function OrdersPage() {
  const { t } = useT();
  const dt = dynamicT(t);
  const fmt = useSocietyFormat();
  const set = useQueryParams();
  const { allows } = useSession();
  const [entity, setEntity] = useEntityParam();
  const [project, setProject] = useProjectParam();
  const [stateParam] = useQueryParam('state');
  const [supplier] = useQueryParam('supplier');
  const [search] = useQueryParam('q');
  const state: PoFilter = (PO_FILTERS as readonly string[]).includes(stateParam ?? '') ? (stateParam as PoFilter) : 'all';
  const q = useApiQuery<PoList>({ method: 'GET', path: '/purchase-orders', query: { ...(entity ? { entity } : {}), ...(project ? { project } : {}), ...(state !== 'all' ? { state } : {}), ...(supplier ? { supplier } : {}), ...(search ? { q: search } : {}) } }, KEEP);
  if (q.isError) return q.error instanceof ApiError && q.error.problem.status === 404 ? <NotFoundState headingLevel={1} actions={<LinkButton href={PROC.orders()}>{t('procurement:requests.allProjects')}</LinkButton>} /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Loading lines={8} />;
  const d = q.data;
  return (
    <div className="@container space-y-5" data-testid="proc-orders">
      <PageHeader title={t('procurement:orders.title')} description={t('procurement:orders.intro')} breadcrumbs={[{ label: t('procurement:overview.title'), href: PROC.overview() }]} />
      <ProcNav current="orders" />
      <ProvisionalNotice screen="orders" />
      <EntityBar scope={{ ...d.scope, scopeLimited: false }} onChange={setEntity} />
      <Panel title={t('procurement:orders.commitmentsTitle')} description={t('procurement:orders.commitmentsHint')}>
        <div className="space-y-3" data-testid="proc-commitments">
          {d.commitments.length === 0 ? (
            <p className="text-sm text-muted">{t('procurement:orders.noCommitments')}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {d.commitments.map((c) => (
                <li key={c.costCentre.id} className="flex flex-wrap items-baseline justify-between gap-2" data-testid="proc-commitment" data-cc={c.costCentre.id}>
                  <span className="min-w-0">
                    <CostCentreName cc={c.costCentre} /> <span className="text-xs text-muted">· {t('procurement:orders.ordersCount', { count: c.orders })}</span>
                  </span>
                  <span className="space-x-2">
                    <Amount value={c.committed} className="font-semibold" /> <CommittedLabel />
                  </span>
                </li>
              ))}
            </ul>
          )}
          {allows(EXP_TARGET) ? (
            <LinkButton href={PAY.bva()} size="sm" testId="proc-commitments-bva">
              {t('procurement:orders.openBva')}
            </LinkButton>
          ) : (
            <p className="text-xs text-muted" data-testid="proc-commitments-bva-hidden">
              {t('procurement:orders.bvaHidden')}
            </p>
          )}
        </div>
      </Panel>
      <FilterPills label={t('procurement:orders.filterLabel')} options={PO_FILTERS.map((f) => ({ id: f, label: dt(`procurement:orders.filter.${f}`), count: d.counts[f] }))} value={state} onChange={(v) => set({ state: v === 'all' ? null : v })} testId="proc-order-filter" />
      <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2">
        <SearchSelect label={t('procurement:filters.project')} value={project ?? 'all'} onChange={(v) => setProject(v === 'all' ? null : v)} options={[{ id: 'all', label: t('procurement:filters.allProjects') }, ...d.scope.projects.map((p) => ({ id: p.id, label: p.name }))]} testId="proc-order-project" />
        <PlainTextField label={t('procurement:orders.search')} description={t('procurement:orders.searchHint')} value={search ?? ''} onChange={(v) => set({ q: v.trim() ? v : null })} optional testId="proc-order-search" />
      </div>
      {supplier && (
        <InlineAlert tone="info" data-testid="proc-order-supplier-filter">
          {t('procurement:orders.supplierFilter')}{' '}
          <Button className={WRAP} size="sm" variant="quiet" onPress={() => set({ supplier: null })}>
            {t('procurement:orders.allSuppliers')}
          </Button>
        </InlineAlert>
      )}
      <ScopeLine scope={d.scope} />
      {d.items.length === 0 ? (
        <EmptyState title={t(state !== 'all' || project || search || supplier ? 'procurement:orders.noneFiltered' : 'procurement:orders.none')} body={t('procurement:orders.noneHint')} actions={<LinkButton href={PROC.rfqs({ state: 'selected' })}>{t('procurement:orders.fromRfqs')}</LinkButton>} />
      ) : (
        <ul className="space-y-2" data-testid="proc-order-list">
          {d.items.map((o) => (
            <li key={o.id} className="min-w-0 rounded-tile border border-border/70 bg-panel p-3 shadow-card" data-testid="proc-order" data-id={o.id} data-state={o.state}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <Link href={PROC.order(o.id)} className="min-w-0 max-w-full font-semibold" data-testid="proc-order-link">
                      <Ref value={o.ref} />
                    </Link>
                    {o.demo && <DemoTag />}
                  </p>
                  <p className="text-sm break-words">{allows(SUP_TARGET) ? <Link href={PAY.supplier(o.supplier.id)} variant="plain" className="hover:underline"><bdi>{o.supplier.name}</bdi></Link> : <bdi>{o.supplier.name}</bdi>}</p>
                  <p className="text-xs text-muted">
                    <bdi>{o.project.name}</bdi> · {t('procurement:orders.dated', { date: fmt.date(o.orderDate) })} · {t('procurement:orders.deliverByOn', { date: fmt.date(o.deliverBy) })}
                    {o.version > 1 ? ` · ${t('procurement:orders.version', { n: o.version })}` : ''}
                  </p>
                </div>
                <span className="space-y-0.5 text-end">
                  <InlineAmount value={o.total} className="text-base font-semibold" />
                  {o.committed.amount !== '0.00' && (
                    <span className="block text-xs text-muted" data-testid="proc-order-committed">
                      {t('procurement:orders.committedShort')} <InlineAmount value={o.committed} />
                    </span>
                  )}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <PoBadge state={o.state} />
                {(o.state === 'issued' || o.state === 'closed') && <ReceiptBadge state={o.receipt} />}
                {o.pendingAmendment && <AmendmentBadge state="submitted" />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// PROC-007 the order workspace
// ---------------------------------------------------------------------------------------------

type Dialog = 'reject' | 'close' | 'cancel' | 'rejectAmendment' | 'withdrawAmendment' | null;

export function OrderWorkspacePage({ id }: { id: string }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const fmt = useSocietyFormat();
  const category = useCategory();
  const { allows } = useSession();
  const q = useApiQuery<PoView>({ method: 'GET', path: `/purchase-orders/${id}` });
  const act = useAction<PoView>();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [drawer, setDrawer] = useState<'edit' | 'amend' | 'match' | null>(null);
  if (q.isError) return q.error instanceof ApiError && q.error.problem.status === 404 ? <NotFoundState headingLevel={1} actions={<LinkButton href={PROC.orders()}>{t('procurement:orders.back')}</LinkButton>} /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Loading lines={10} />;
  const o = q.data;
  const pending = o.amendments.find((a) => a.state === 'submitted');
  const run = (path: string, success: string, body: Record<string, unknown> = {}) => act.run(`/purchase-orders/${o.id}/${path}`, body, success);
  const dialogs: Record<Exclude<Dialog, null>, { title: string; effect: string; label: string; reason: boolean; path: string; success: string }> = {
    reject: { title: t('procurement:order.rejectTitle'), effect: t('procurement:order.rejectEffect'), label: t('procurement:order.reject'), reason: true, path: 'reject', success: t('procurement:order.rejectedToast', { ref: o.ref }) },
    close: { title: t('procurement:order.closeTitle'), effect: t('procurement:order.closeEffect'), label: t('procurement:order.close'), reason: true, path: 'close', success: t('procurement:order.closedToast', { ref: o.ref }) },
    cancel: { title: t('procurement:order.cancelTitle'), effect: t('procurement:order.cancelEffect'), label: t('procurement:order.cancel'), reason: true, path: 'cancel', success: t('procurement:order.cancelledToast', { ref: o.ref }) },
    rejectAmendment: { title: t('procurement:order.rejectAmendmentTitle'), effect: t('procurement:order.rejectAmendmentEffect'), label: t('procurement:order.rejectAmendment'), reason: true, path: `amendments/${pending?.n}/reject`, success: t('procurement:order.amendmentRejected') },
    withdrawAmendment: { title: t('procurement:order.withdrawAmendmentTitle'), effect: t('procurement:order.withdrawAmendmentEffect'), label: t('procurement:order.withdrawAmendment'), reason: false, path: `amendments/${pending?.n}/withdraw`, success: t('procurement:order.amendmentWithdrawn') },
  };
  const dlg = dialog ? dialogs[dialog] : null;
  return (
    <div className="@container space-y-5" data-testid="proc-order-workspace" data-id={o.id} data-state={o.state}>
      <WorkspaceHeader
        breadcrumbs={[{ label: t('procurement:orders.title'), href: PROC.orders() }, { label: unbroken(o.ref) }]}
        entityLabel={t('procurement:order.entity')}
        title={o.supplier.name}
        reference={o.ref}
        status={
          <span className="flex flex-wrap gap-1.5">
            <PoBadge state={o.state} />
            {(o.state === 'issued' || o.state === 'closed') && <ReceiptBadge state={o.receipt} />}
            {o.demo && <DemoTag />}
          </span>
        }
        metrics={[
          { label: t('procurement:order.total'), value: <MetricAmount value={o.total} /> },
          { label: t('procurement:order.committed'), value: <MetricAmount value={o.committed} /> },
          { label: t('procurement:orders.deliverBy'), value: fmt.date(o.deliverBy) },
          { label: t('procurement:order.versionLabel'), value: fmt.count(o.version) },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2" data-testid="proc-order-actions">
            <FavouriteStar id={o.id} title={`${o.supplier.name} · ${o.ref}`} />
            {o.actions.edit && (
              <Button className={WRAP} variant="secondary" icon={PencilLine} onPress={() => setDrawer('edit')} data-testid="proc-order-edit">
                {t('procurement:order.edit')}
              </Button>
            )}
            {o.actions.submit && (
              <Button className={WRAP} variant="primary" icon={Send} isPending={act.pending} onPress={() => void run('submit', t('procurement:order.submitted', { ref: o.ref }))} data-testid="proc-order-submit">
                {t('procurement:order.submit')}
              </Button>
            )}
            {o.actions.approve && (
              <Button className={WRAP} variant="primary" icon={CheckCircle2} isPending={act.pending} onPress={() => void run('approve', t('procurement:order.approvedToast', { ref: o.ref }))} data-testid="proc-order-approve">
                {t('procurement:order.approve')}
              </Button>
            )}
            {o.actions.reject && (
              <Button className={WRAP} variant="secondary" icon={XCircle} onPress={() => setDialog('reject')} data-testid="proc-order-reject">
                {t('procurement:order.reject')}
              </Button>
            )}
            {o.actions.issue && (
              <Button className={WRAP} variant="primary" icon={Send} isPending={act.pending} onPress={() => void run('issue', t('procurement:order.issuedToast', { ref: o.ref }))} data-testid="proc-order-issue">
                {t('procurement:order.issue')}
              </Button>
            )}
            {o.actions.receive && (
              <LinkButton variant="primary" icon={PackageCheck} href={PROC.receipts({ order: o.id })} testId="proc-order-receive">
                {t('procurement:order.receive')}
              </LinkButton>
            )}
            {o.actions.match && (
              <Button className={WRAP} variant="primary" icon={Link2} onPress={() => setDrawer('match')} data-testid="proc-order-match">
                {t('procurement:order.match')}
              </Button>
            )}
            {o.actions.amend && (
              <Button className={WRAP} variant="secondary" icon={FilePen} onPress={() => setDrawer('amend')} data-testid="proc-order-amend">
                {t('procurement:order.amend')}
              </Button>
            )}
            {o.actions.close && (
              <Button className={WRAP} variant="quiet" icon={ClipboardCheck} onPress={() => setDialog('close')} data-testid="proc-order-close">
                {t('procurement:order.close')}
              </Button>
            )}
            {o.actions.cancel && (
              <Button className={WRAP} variant="quiet" icon={Ban} onPress={() => setDialog('cancel')} data-testid="proc-order-cancel">
                {t('procurement:order.cancel')}
              </Button>
            )}
          </div>
        }
      />
      <ProcNav current="orders" />
      <ProvisionalNotice screen="order" />
      <BlockedNote reason={o.blocked} />
      {act.error ? <ProblemAlert error={act.error} /> : null}
      {(o.state === 'approved' || o.state === 'issued') && (
        <InlineAlert tone="warning" title={t('procurement:order.immutableTitle')} data-testid="proc-order-immutable">
          {t('procurement:order.immutableBody')}
        </InlineAlert>
      )}
      {pending && (
        <InlineAlert tone="info" title={t('procurement:order.pendingTitle', { n: pending.n })} data-testid="proc-order-pending">
          <p>{t('procurement:order.pendingBody')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {o.actions.approveAmendment && (
              <Button className={WRAP} size="sm" variant="primary" icon={CheckCircle2} isPending={act.pending} onPress={() => void run(`amendments/${pending.n}/approve`, t('procurement:order.amendmentApproved', { n: pending.n }))} data-testid="proc-amendment-approve">
                {t('procurement:order.approveAmendment')}
              </Button>
            )}
            {o.actions.rejectAmendment && (
              <Button className={WRAP} size="sm" variant="secondary" icon={XCircle} onPress={() => setDialog('rejectAmendment')} data-testid="proc-amendment-reject">
                {t('procurement:order.rejectAmendment')}
              </Button>
            )}
            {o.actions.withdrawAmendment && (
              <Button className={WRAP} size="sm" variant="quiet" icon={Undo2} onPress={() => setDialog('withdrawAmendment')} data-testid="proc-amendment-withdraw">
                {t('procurement:order.withdrawAmendment')}
              </Button>
            )}
            <LinkButton size="sm" href={PROC.order(o.id, 'amendments')}>
              {t('procurement:order.seeAmendment')}
            </LinkButton>
          </div>
        </InlineAlert>
      )}
      <UrlTabs
        label={t('procurement:order.tabs')}
        phoneLimit={2}
        items={(['lines', 'receipts', 'match', 'amendments', 'budget', 'activity'] as const).map((tab) => ({ id: tab, label: dt(`procurement:order.tab.${tab}`) }))}
      >
        {(tab) => (
          <div data-testid={`proc-order-tab-${tab}`}>
            {tab === 'lines' && (
              <div className="grid grid-cols-1 gap-4 @5xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="min-w-0 space-y-4">
                  <Panel title={t('procurement:order.lines')}>
                    <ul className="space-y-3" data-testid="proc-order-lines">
                      {o.lines.map((l) => (
                        <li key={l.id} className="space-y-1 border-b border-border/60 pb-3 text-sm last:border-0" data-testid="proc-order-line" data-line={l.id}>
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <span className="min-w-0 space-y-0.5">
                              <bdi className="block font-medium break-words">{l.description}</bdi>
                              <span className="block text-xs text-muted">
                                {category(l.category)} · <Qty value={l.quantity} uom={l.uom} /> × <InlineAmount value={l.unitPrice} />
                              </span>
                            </span>
                            <Amount value={l.lineTotal} className="font-semibold" />
                          </div>
                          <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs @md:grid-cols-3">
                            <div>
                              <dt className="text-muted">{t('procurement:order.received')}</dt>
                              <dd data-testid="proc-line-received">
                                <Qty value={l.received} uom={l.uom} />
                              </dd>
                            </div>
                            <div>
                              <dt className="text-muted">{t('procurement:order.remaining')}</dt>
                              <dd data-testid="proc-line-remaining">
                                <Qty value={l.remaining} uom={l.uom} />
                              </dd>
                            </div>
                            <div>
                              <dt className="text-muted">{t('procurement:order.billed')}</dt>
                              <dd>
                                <Qty value={l.billed} uom={l.uom} />
                              </dd>
                            </div>
                          </dl>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 flex flex-wrap justify-between gap-2 border-t border-border pt-2 font-semibold">
                      <span>{t('procurement:order.total')}</span>
                      <Amount value={o.total} />
                    </p>
                  </Panel>
                  <Panel title={t('procurement:order.details')}>
                    <FactGrid testId="proc-order-facts">
                      <Fact label={t('procurement:order.supplier')}>{allows(SUP_TARGET) ? <Link href={PAY.supplier(o.supplier.id, 'orders')}><bdi>{o.supplier.name}</bdi></Link> : <bdi>{o.supplier.name}</bdi>}</Fact>
                      <Fact label={t('procurement:entity')}>
                        <bdi>{o.legalEntity.name}</bdi>
                      </Fact>
                      <Fact label={t('procurement:requests.project')}>
                        <bdi>{o.project.name}</bdi> · <CostCentreName cc={o.costCentre} />
                      </Fact>
                      <Fact label={t('procurement:order.fromRfq')}>
                        <Link href={PROC.rfq(o.rfq.id)}>
                          <Ref value={o.rfq.ref} />
                        </Link>{' '}
                        <SepItem>
                          <Link href={PROC.request(o.pr.id)}>
                            <Ref value={o.pr.ref} />
                          </Link>
                        </SepItem>
                      </Fact>
                      <Fact label={t('procurement:order.orderDate')}>{fmt.date(o.orderDate)}</Fact>
                      {o.terms && (
                        <Fact label={t('procurement:orders.terms')}>
                          <bdi>{o.terms}</bdi>
                        </Fact>
                      )}
                      <Fact label={t('procurement:order.preparedBy')}>
                        <bdi>{o.createdByName}</bdi>
                      </Fact>
                      {o.approvedByName && (
                        <Fact label={t('procurement:order.approvedBy')}>
                          <bdi>{o.approvedByName}</bdi> · {fmt.date(o.approvedAt!)}
                        </Fact>
                      )}
                      {o.issuedByName && (
                        <Fact label={t('procurement:order.issuedBy')}>
                          <bdi>{o.issuedByName}</bdi> · {fmt.date(o.issuedAt!)}
                        </Fact>
                      )}
                      {o.rejectedByName && (
                        <Fact label={t('procurement:order.rejectedBy')}>
                          <bdi>{o.rejectedByName}</bdi>
                          {o.decisionNote ? <span className="block text-xs text-muted">“<bdi>{o.decisionNote}</bdi>”</span> : null}
                        </Fact>
                      )}
                      {o.closedByName && (
                        <Fact label={t('procurement:order.closedBy')}>
                          <bdi>{o.closedByName}</bdi> · <bdi>{o.closeReason ?? ''}</bdi>
                        </Fact>
                      )}
                      {o.cancelledByName && (
                        <Fact label={t('procurement:order.cancelledBy')}>
                          <bdi>{o.cancelledByName}</bdi> · <bdi>{o.cancelReason ?? ''}</bdi>
                        </Fact>
                      )}
                    </FactGrid>
                  </Panel>
                </div>
                <div className="min-w-0 space-y-4">
                  {o.selection && (
                    <Panel title={t('procurement:order.selection')}>
                      <p className="text-sm">{t(o.selection.selectedIsLowest ? 'procurement:comparison.wasLowest' : 'procurement:comparison.wasNotLowest')}</p>
                      <p className="mt-2 rounded-tile bg-sunken p-2 text-sm">
                        <bdi>{o.selection.reason}</bdi>
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        <bdi>{o.selection.byName}</bdi>
                      </p>
                    </Panel>
                  )}
                  <CommitmentBoundary />
                  <ProcRelated id={o.id} />
                </div>
              </div>
            )}
            {tab === 'receipts' && (
              <Panel title={t('procurement:order.tab.receipts')} actions={o.actions.receive ? <Link href={PROC.receipts({ order: o.id })}>{t('procurement:order.receive')}</Link> : undefined}>
                {o.receipts.length === 0 ? (
                  <p className="text-sm text-muted">{t(o.state === 'issued' ? 'procurement:order.noReceipts' : 'procurement:order.receiptsAfterIssue')}</p>
                ) : (
                  <ul className="space-y-2 text-sm" data-testid="proc-order-receipts">
                    {o.receipts.map((r) => (
                      <li key={r.id} className="space-y-1 border-b border-border/60 pb-2 last:border-0">
                        <p className="flex flex-wrap items-center gap-2">
                          <Link href={PROC.receipts({ record: r.id })}>
                            <Ref value={r.ref} />
                          </Link>
                          <span className="text-xs text-muted">
                            {fmt.date(r.receivedOn)} · <bdi>{r.receivedByName}</bdi>
                          </span>
                        </p>
                        <ul className="text-xs text-muted">
                          {r.lines.map((l) => (
                            <li key={l.poLineId}>
                              <bdi>{l.description}</bdi>: <Qty value={l.quantity} uom={l.uom} />
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            )}
            {tab === 'match' && <MatchTab order={o} onOpenMatch={() => setDrawer('match')} />}
            {tab === 'amendments' && (
              <Panel title={t('procurement:order.tab.amendments')} description={t('procurement:order.amendmentsHint')}>
                {o.amendments.length === 0 ? (
                  <p className="text-sm text-muted">{t('procurement:order.noAmendments')}</p>
                ) : (
                  <ul className="space-y-3" data-testid="proc-order-amendments">
                    {o.amendments.map((a) => (
                      <li key={a.n} className="space-y-2 rounded-tile border border-border p-3 text-sm" data-testid="proc-amendment" data-n={a.n} data-state={a.state}>
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{t('procurement:order.amendmentN', { n: a.n })}</span>
                          <AmendmentBadge state={a.state} />
                          <Amount value={a.total} />
                        </p>
                        <p className="text-xs text-muted">
                          <bdi>{a.preparedByName}</bdi> · {fmt.date(a.preparedAt)} · {t('procurement:orders.deliverByOn', { date: fmt.date(a.deliverBy) })}
                        </p>
                        <p className="rounded-tile bg-sunken p-2">
                          <bdi>{a.reason}</bdi>
                        </p>
                        <ul className="space-y-1 text-xs">
                          {a.lines.map((l) => (
                            <li key={l.lineId} className={l.changed ? 'font-semibold' : 'text-muted'} data-changed={l.changed}>
                              <bdi>{l.description}</bdi>: <Qty value={l.quantity} uom={l.uom} /> × <InlineAmount value={l.unitPrice} /> = <InlineAmount value={l.lineTotal} />
                              {l.changed ? ` (${t('procurement:order.changed')})` : ''}
                            </li>
                          ))}
                        </ul>
                        {a.decidedByName && (
                          <p className="text-xs text-muted">
                            <bdi>{a.decidedByName}</bdi> · {fmt.date(a.decidedAt!)}
                            {a.decisionNote ? <span className="block">“<bdi>{a.decisionNote}</bdi>”</span> : null}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            )}
            {tab === 'budget' && (
              <Panel title={t('procurement:order.tab.budget')}>
                <div className="space-y-3 text-sm" data-testid="proc-order-budget">
                  <p>
                    <CostCentreName cc={o.budget.costCentre} /> · {o.budget.fiscalYear}
                  </p>
                  <p className="flex flex-wrap items-baseline gap-2">
                    <span className="text-muted">{t('procurement:order.thisCommitted')}:</span> <Amount value={o.committed} className="font-semibold" />
                  </p>
                  <p className="flex flex-wrap items-baseline gap-2">
                    <span className="text-muted">{t('procurement:order.ccCommitted')}:</span> <Amount value={o.budget.committedInCostCentre} className="font-semibold" /> <CommittedLabel />
                  </p>
                  {o.budget.budget && allows(EXP_TARGET) ? (
                    <div className="flex flex-wrap gap-2">
                      <LinkButton size="sm" href={PAY.budget(o.budget.budget.id)} testId="proc-order-budget-link">
                        {t('procurement:order.openBudget', { ref: o.budget.budget.ref })}
                      </LinkButton>
                      <LinkButton size="sm" href={PAY.bva({ costCentre: o.budget.costCentre.id })} testId="proc-order-bva-link">
                        {t('procurement:orders.openBva')}
                      </LinkButton>
                    </div>
                  ) : (
                    <p className="text-xs text-muted" data-testid="proc-order-budget-hidden">
                      {t('procurement:order.budgetHidden')}
                    </p>
                  )}
                  <CommitmentBoundary compact />
                </div>
              </Panel>
            )}
            {tab === 'activity' && (
              <Panel title={t('procurement:history.title')}>
                <ProcHistory events={o.history} testId="proc-order-history" />
              </Panel>
            )}
          </div>
        )}
      </UrlTabs>
      {dlg && (
        <ConfirmDialog
          isOpen
          onOpenChange={(open) => !open && setDialog(null)}
          title={dlg.title}
          effect={dlg.effect}
          confirmLabel={dlg.label}
          destructive
          {...(dlg.reason ? { reasonLabel: t('procurement:common.reason') } : {})}
          onConfirm={async (reason) => {
            const ok = await run(dlg.path, dlg.success, reason ? { reason } : {});
            if (ok) setDialog(null);
            return !!ok;
          }}
          problem={act.error ? <ProblemAlert error={act.error} /> : undefined}
        />
      )}
      {drawer === 'edit' && <EditOrderDrawer order={o} onClose={() => setDrawer(null)} />}
      {drawer === 'amend' && <AmendDrawer order={o} onClose={() => setDrawer(null)} />}
      {drawer === 'match' && <MatchDrawer order={o} onClose={() => setDrawer(null)} />}
    </div>
  );
}

/** The order's matches: each bill against the order and its receipts, line by line, with the exception flow. */
function MatchTab({ order, onOpenMatch }: { order: PoView; onOpenMatch: () => void }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const fmt = useSocietyFormat();
  const { allows } = useSession();
  const act = useAction<PoView>();
  const [raising, setRaising] = useState<MatchView | null>(null);
  const [removing, setRemoving] = useState<MatchView | null>(null);
  const [deciding, setDeciding] = useState<{ m: MatchView; how: 'approve' | 'reject' } | null>(null);
  return (
    <div className="space-y-4">
      <InlineAlert tone="info" title={t('procurement:match.ruleTitle')}>
        {t('procurement:match.ruleBody')}
      </InlineAlert>
      {act.error ? <ProblemAlert error={act.error} /> : null}
      {order.matches.length === 0 ? (
        <EmptyState title={t('procurement:match.none')} body={t('procurement:match.noneHint')} actions={order.actions.match ? <Button className={WRAP} variant="primary" icon={Link2} onPress={onOpenMatch}>{t('procurement:order.match')}</Button> : undefined} />
      ) : (
        <ul className="space-y-3" data-testid="proc-matches">
          {order.matches.map((m) => (
            <li key={m.n} className="space-y-3 rounded-card border border-border/70 bg-panel p-4 shadow-card" data-testid="proc-match" data-n={m.n} data-status={m.status}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  {m.bill ? (
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="text-muted">{t('procurement:match.bill')}:</span>
                      {allows(SUP_TARGET) ? (
                        <Link href={PAY.bill(m.bill.id)} data-testid="proc-match-bill">
                          <Ref value={m.bill.ref} />
                        </Link>
                      ) : (
                        <Ref value={m.bill.ref} />
                      )}
                      <span className="text-xs text-muted">
                        · {t('procurement:match.invoiceNo')} <Ref value={m.bill.supplierInvoiceNo} />
                      </span>
                    </p>
                  ) : (
                    <p className="text-sm text-muted" data-testid="proc-match-bill-hidden">
                      {t('procurement:match.billHidden')}
                    </p>
                  )}
                  <p className="text-xs text-muted">
                    <bdi>{m.matchedByName}</bdi> · {fmt.date(m.matchedAt)}
                  </p>
                </div>
                <span className="flex flex-col items-end gap-1">
                  <MatchBadge state={m.status} />
                  {m.bill && <Amount value={m.bill.total} className="font-semibold" />}
                </span>
              </div>
              {m.blocksApproval && (
                <InlineAlert tone="warning" data-testid="proc-match-hold">
                  {t('procurement:match.hold')}
                </InlineAlert>
              )}
              {m.lines.length > 0 && <MatchLines m={m} />}
              {m.exception && (
                <div className="space-y-2 rounded-tile border border-border p-3 text-sm" data-testid="proc-exception" data-state={m.exception.state}>
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{t('procurement:match.exception')}</span>
                    <Ref value={m.exception.ref} />
                    <ExceptionBadge state={m.exception.state} />
                  </p>
                  {m.exception.reason ? (
                    <p className="rounded-tile bg-sunken p-2">
                      <bdi>{m.exception.reason}</bdi>
                    </p>
                  ) : null}
                  <p className="text-xs text-muted">
                    {t('procurement:match.raisedBy', { name: m.exception.raisedByName })} · {fmt.date(m.exception.raisedAt)}
                    {m.exception.decidedByName ? ` · ${t('procurement:match.decidedBy', { name: m.exception.decidedByName })}` : ''}
                  </p>
                  <BlockedNote reason={m.exception.blocked} testId="proc-exception-blocked" />
                  <div className="flex flex-wrap gap-2">
                    {m.exception.actions.approve && (
                      <Button className={WRAP} size="sm" variant="primary" icon={ShieldCheck} onPress={() => setDeciding({ m, how: 'approve' })} data-testid="proc-exception-approve">
                        {t('procurement:match.approveException')}
                      </Button>
                    )}
                    {m.exception.actions.reject && (
                      <Button className={WRAP} size="sm" variant="secondary" icon={XCircle} onPress={() => setDeciding({ m, how: 'reject' })} data-testid="proc-exception-reject">
                        {t('procurement:match.rejectException')}
                      </Button>
                    )}
                  </div>
                  {m.exception.history.length > 0 && <ProcHistory events={m.exception.history} testId="proc-exception-history" />}
                </div>
              )}
              {m.removedByName && (
                <p className="text-xs text-muted">
                  {t('procurement:match.removedBy', { name: m.removedByName })}
                  {m.removeReason ? ` · ${m.removeReason}` : ''}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {m.actions.raiseException && (
                  <Button className={WRAP} size="sm" variant="primary" icon={ShieldAlert} onPress={() => setRaising(m)} data-testid="proc-match-raise">
                    {t('procurement:match.raise')}
                  </Button>
                )}
                {m.actions.remove && (
                  <Button className={WRAP} size="sm" variant="quiet" icon={Undo2} onPress={() => setRemoving(m)} data-testid="proc-match-remove">
                    {t('procurement:match.remove')}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        isOpen={!!raising}
        onOpenChange={(o) => !o && setRaising(null)}
        title={t('procurement:match.raiseTitle')}
        effect={t('procurement:match.raiseEffect')}
        confirmLabel={t('procurement:match.raise')}
        reasonLabel={t('procurement:match.raiseReason')}
        onConfirm={async (reason) => {
          const ok = await act.run(`/purchase-orders/${order.id}/matches/${raising!.n}/exception`, { reason }, t('procurement:match.raised'));
          if (ok) setRaising(null);
          return !!ok;
        }}
        problem={act.error ? <ProblemAlert error={act.error} /> : undefined}
      />
      <ConfirmDialog
        isOpen={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={t('procurement:match.removeTitle')}
        effect={t('procurement:match.removeEffect')}
        confirmLabel={t('procurement:match.remove')}
        destructive
        reasonLabel={t('procurement:common.reason')}
        onConfirm={async (reason) => {
          const ok = await act.run(`/purchase-orders/${order.id}/matches/${removing!.n}/remove`, { reason }, t('procurement:match.removed'));
          if (ok) setRemoving(null);
          return !!ok;
        }}
        problem={act.error ? <ProblemAlert error={act.error} /> : undefined}
      />
      <ConfirmDialog
        isOpen={!!deciding}
        onOpenChange={(o) => !o && setDeciding(null)}
        title={dt(`procurement:match.${deciding?.how ?? 'approve'}Title`)}
        effect={dt(`procurement:match.${deciding?.how ?? 'approve'}Effect`)}
        confirmLabel={dt(`procurement:match.${deciding?.how === 'reject' ? 'rejectException' : 'approveException'}`)}
        destructive={deciding?.how === 'reject'}
        {...(deciding?.how === 'reject' ? { reasonLabel: t('procurement:common.reason') } : {})}
        onConfirm={async (reason) => {
          const ok = await act.run(`/match-exceptions/${deciding!.m.exception!.id}/${deciding!.how}`, reason ? { reason } : {}, dt(`procurement:match.${deciding!.how === 'approve' ? 'approvedToast' : 'rejectedToast'}`));
          if (ok) setDeciding(null);
          return !!ok;
        }}
        problem={act.error ? <ProblemAlert error={act.error} /> : undefined}
      />
    </div>
  );
}

/** A match's lines: ordered, available (received, not yet billed), billed and expected, with each difference in words. */
function MatchLines({ m }: { m: MatchView }) {
  const { t } = useT();
  const dt = dynamicT(t);
  return (
    <ul className="space-y-2" data-testid="proc-match-lines">
      {m.lines.map((l) => (
        <li key={l.poLineId} className="space-y-1 border-b border-border/60 pb-2 text-sm last:border-0" data-testid="proc-match-line" data-issues={l.issues.join(' ')}>
          <bdi className="block font-medium break-words">{l.description}</bdi>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs @md:grid-cols-2 @3xl:grid-cols-4">
            <div>
              <dt className="text-muted">{t('procurement:match.available')}</dt>
              <dd>
                <Qty value={l.availableQty} uom={l.uom} />
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t('procurement:match.billedQty')}</dt>
              <dd>
                <Qty value={l.billedQty} uom={l.uom} />
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t('procurement:match.expected')}</dt>
              <dd>
                <Amount value={l.expectedAmount} />
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t('procurement:match.billedAmount')}</dt>
              <dd>
                <Amount value={l.billedAmount} />
              </dd>
            </div>
          </dl>
          {l.issues.length ? (
            <p className="text-xs font-medium text-error" data-testid="proc-match-issue">
              {l.issues.map((i) => dt(`procurement:issue.${i}`)).join(' · ')}
              {l.variance.amount !== '0.00' ? <> · {t('procurement:match.variance')} <Amount value={l.variance} /></> : null}
            </p>
          ) : (
            <p className="text-xs text-success">{t('procurement:match.lineOk')}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

function EditOrderDrawer({ order, onClose }: { order: PoView; onClose: () => void }) {
  const { t } = useT();
  const act = useAction<PoView>();
  const fe = useFieldError(act.error);
  const [deliverBy, setDeliverBy] = useState(order.deliverBy);
  const [terms, setTerms] = useState(order.terms ?? '');
  return (
    <Drawer
      isOpen
      onOpenChange={(o) => !o && onClose()}
      title={t('procurement:order.editTitle')}
      subtitle={<Ref value={order.ref} />}
      testId="proc-edit-drawer"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button className={WRAP} variant="quiet" onPress={onClose}>
            {t('procurement:common.cancel')}
          </Button>
          <Button className={WRAP} variant="primary" icon={PencilLine} isPending={act.pending} onPress={() => void act.run(`/purchase-orders/${order.id}/edit`, { deliverBy, terms }, t('procurement:order.edited')).then((r) => r && onClose())} data-testid="proc-edit-save">
            {t('procurement:order.editSave')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <InlineAlert tone="info">{t('procurement:order.editHint')}</InlineAlert>
        <DateInput id="proc-edit-deliver" label={t('procurement:orders.deliverBy')} value={deliverBy} onChange={setDeliverBy} testId="proc-edit-deliver" />
        {fe('deliverBy') && <p className="text-xs font-medium text-error">{fe('deliverBy')}</p>}
        <PlainTextArea label={t('procurement:orders.terms')} value={terms} onChange={setTerms} optional errorKey={fieldErrorKey(act.error, 'terms')} testId="proc-edit-terms" />
        {act.error ? <ProblemAlert error={act.error} /> : null}
      </div>
    </Drawer>
  );
}

/** An amendment: the whole set of lines as proposed (never below what was received), and a reason. */
function AmendDrawer({ order, onClose }: { order: PoView; onClose: () => void }) {
  const { t } = useT();
  const toast = useToast();
  const problem = useProblemToast();
  const create = useKeyedCreate<PoView>('amd');
  const [error, setError] = useState<unknown>(null);
  const fe = useFieldError(error);
  const [reason, setReason] = useState('');
  const [deliverBy, setDeliverBy] = useState(order.deliverBy);
  const [lines, setLines] = useState(order.lines.map((l) => ({ lineId: l.id, quantity: l.quantity.replace(/\.?0+$/, ''), unitPrice: l.unitPrice.amount })));
  const total = order.lines.reduce((s, l, i) => s + lineValueOf(lines[i]!.quantity, lines[i]!.unitPrice), 0n);
  const once = useOnce();
  const save = async () => {
    setError(null);
    if (!once.start()) return;
    try {
      await create.send({ method: 'POST', path: `/purchase-orders/${order.id}/amendments`, body: { reason, deliverBy, lines } });
      toast.success(t('procurement:order.amendmentSubmitted'));
      onClose();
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
      size="lg"
      title={t('procurement:order.amendTitle')}
      subtitle={<Ref value={order.ref} />}
      testId="proc-amend-drawer"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button className={WRAP} variant="quiet" onPress={onClose}>
            {t('procurement:common.cancel')}
          </Button>
          <Button className={WRAP} variant="primary" icon={FilePen} isPending={create.isPending} onPress={() => void save()} data-testid="proc-amend-save">
            {t('procurement:order.amendSave')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <InlineAlert tone="info">{t('procurement:order.amendHint')}</InlineAlert>
        {fe('lines') && <p className="text-xs font-medium text-error">{fe('lines')}</p>}
        {order.lines.map((l, i) => (
          <div key={l.id} className="space-y-2 rounded-tile border border-border p-3" data-testid={`proc-amend-line-${i}`}>
            <p className="text-sm">
              <bdi className="font-medium">{l.description}</bdi>
              <span className="block text-xs text-muted">
                {t('procurement:order.received')}: <Qty value={l.received} uom={l.uom} /> · {t('procurement:order.billed')}: <Qty value={l.billed} uom={l.uom} />
              </span>
            </p>
            <div className="grid grid-cols-1 gap-2 @md:grid-cols-2">
              <PlainTextField label={t('procurement:lines.quantity')} value={lines[i]!.quantity} onChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: v } : x)))} inputMode="decimal" dir="ltr" errorKey={fieldErrorKey(error, `lines.${i}.quantity`)} testId={`proc-amend-qty-${i}`} />
              <PlainTextField label={t('procurement:comparison.unitPrice')} value={lines[i]!.unitPrice} onChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, unitPrice: v } : x)))} inputMode="decimal" dir="ltr" errorKey={fieldErrorKey(error, `lines.${i}.unitPrice`)} testId={`proc-amend-price-${i}`} />
            </div>
            {fe(`lines.${i}.quantity`) && <p className="text-xs font-medium text-error">{fe(`lines.${i}.quantity`)}</p>}
          </div>
        ))}
        <DateInput id="proc-amend-deliver" label={t('procurement:orders.deliverBy')} value={deliverBy} onChange={setDeliverBy} testId="proc-amend-deliver" />
        <p className="flex flex-wrap justify-between gap-2 border-t border-border pt-2 font-semibold" data-testid="proc-amend-total">
          <span>{t('procurement:order.newTotal')}</span>
          <Amount value={{ amount: moneyText(total), currency: 'PKR' }} />
        </p>
        <PlainTextArea label={t('procurement:common.reason')} value={reason} onChange={setReason} errorKey={fieldErrorKey(error, 'reason')} testId="proc-amend-reason" />
        {fe('reason') && <p className="text-xs font-medium text-error">{fe('reason')}</p>}
        {error ? <ProblemAlert error={error} /> : null}
      </div>
    </Drawer>
  );
}

/** Match a supplier bill (E.8, same supplier, entity and cost centre, not approved) to this order, line by line. */
function MatchDrawer({ order, onClose }: { order: PoView; onClose: () => void }) {
  const { t } = useT();
  const fmt = useSocietyFormat();
  const toast = useToast();
  const problem = useProblemToast();
  const o = useApiQuery<MatchOptions>({ method: 'GET', path: `/purchase-orders/${order.id}/match-options` });
  const create = useKeyedCreate<PoView>('mtc');
  const [error, setError] = useState<unknown>(null);
  const fe = useFieldError(error);
  const [billId, setBillId] = useState<string | null>(null);
  const [lines, setLines] = useState(order.lines.map((l) => ({ poLineId: l.id, quantity: '', amount: '' })));
  const bill = o.data?.bills.find((b) => b.id === billId);
  const allocated = lines.reduce((s, l) => s + paisaOf(l.amount), 0n);
  const once = useOnce();
  const save = async () => {
    setError(null);
    if (!once.start()) return;
    try {
      const r = await create.send({ method: 'POST', path: `/purchase-orders/${order.id}/matches`, body: { billId: billId ?? '', lines: lines.filter((l) => l.quantity || l.amount) } });
      const m = r.matches[r.matches.length - 1];
      toast.success(t(m?.status === 'matched' ? 'procurement:match.matched' : 'procurement:match.differs'));
      onClose();
    } catch (e) {
      once.fail();
      setError(e);
      if (!(e instanceof ApiError) || !Object.keys(e.problem.errors ?? {}).length) problem(e);
    }
  };
  return (
    <Drawer
      isOpen
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      title={t('procurement:match.title')}
      subtitle={<Ref value={order.ref} />}
      testId="proc-match-drawer"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button className={WRAP} variant="quiet" onPress={onClose}>
            {t('procurement:common.cancel')}
          </Button>
          <Button className={WRAP} variant="primary" icon={Link2} isPending={create.isPending} onPress={() => void save()} data-testid="proc-match-save">
            {t('procurement:match.save')}
          </Button>
        </div>
      }
    >
      {o.isError ? (
        <ErrorState error={o.error} onRetry={() => void o.refetch()} />
      ) : !o.data ? (
        <Loading lines={5} />
      ) : (
        <div className="space-y-4">
          <InlineAlert tone="info">{t('procurement:match.drawerHint')}</InlineAlert>
          {o.data.bills.length === 0 ? (
            <EmptyState title={t('procurement:match.noBills')} body={t('procurement:match.noBillsHint')} />
          ) : (
            <SearchSelect label={t('procurement:match.bill')} description={t('procurement:match.billHint')} value={billId} onChange={setBillId} options={o.data.bills.map((b) => ({ id: b.id, label: `${b.ref} · ${b.supplierInvoiceNo}`, hint: `${fmt.money(b.total)} · ${fmt.date(b.invoiceDate)}` }))} errorText={fe('billId')} testId="proc-match-bill-select" />
          )}
          {order.lines.map((l, i) => (
            <div key={l.id} className="space-y-2 rounded-tile border border-border p-3" data-testid={`proc-match-line-${i}`}>
              <p className="text-sm">
                <bdi className="font-medium">{l.description}</bdi>
                <span className="block text-xs text-muted">
                  {t('procurement:order.received')}: <Qty value={l.received} uom={l.uom} /> · {t('procurement:order.billed')}: <Qty value={l.billed} uom={l.uom} /> · {t('procurement:comparison.each')} <Amount value={l.unitPrice} />
                </span>
              </p>
              <div className="grid grid-cols-1 gap-2 @md:grid-cols-2">
                <PlainTextField label={t('procurement:match.billedQty')} value={lines[i]!.quantity} onChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: v } : x)))} inputMode="decimal" dir="ltr" optional errorKey={fieldErrorKey(error, `lines.${i}.quantity`)} testId={`proc-match-qty-${i}`} />
                <PlainTextField label={t('procurement:match.billedAmount')} value={lines[i]!.amount} onChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, amount: v } : x)))} inputMode="decimal" dir="ltr" optional errorKey={fieldErrorKey(error, `lines.${i}.amount`)} testId={`proc-match-amount-${i}`} />
              </div>
              {lines[i]!.quantity && (
                <p className="text-xs text-muted">
                  {t('procurement:match.expected')}: <Amount value={{ amount: moneyText(lineValueOf(lines[i]!.quantity, l.unitPrice.amount)), currency: 'PKR' }} />
                </p>
              )}
            </div>
          ))}
          <p className="flex flex-wrap justify-between gap-2 border-t border-border pt-2 text-sm font-semibold" data-testid="proc-match-allocated">
            <span>{t('procurement:match.allocated')}</span>
            <span>
              <Amount value={{ amount: moneyText(allocated), currency: 'PKR' }} />
              {bill ? <> / <Amount value={bill.total} /></> : null}
            </span>
          </p>
          {fe('lines') && <p className="text-xs font-medium text-error">{fe('lines')}</p>}
          {error ? <ProblemAlert error={error} /> : null}
        </div>
      )}
    </Drawer>
  );
}
