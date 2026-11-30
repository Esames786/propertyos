import { ApiError, PR_FILTERS, SPEND_CATEGORIES, UNITS_OF_MEASURE, type PrFilter, type PrList, type PrOptions, type PrView, type RfqOptions, type RfqView, type SpendCategory, type UnitOfMeasure } from '@repo/contracts';
import { Button, ConfirmDialog, Drawer, dynamicT, EmptyState, ErrorState, FilterPills, IconButton, InlineAlert, Link, NotFoundState, PageHeader, Panel, PlainCheckbox, PlainTextArea, PlainTextField, SelectControl, useApiQuery, useKeyedCreate, useNavigation, useQueryParam, useQueryParams, useT, useToast, WorkspaceHeader } from '@repo/ui';
import { tourAnchor } from '@repo/ui/onboarding';
import { Ban, CheckCircle2, FilePlus2, Plus, Scale, Send, Trash2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { paisaOf as paisaText, moneyText } from '../payables/money';
import {
  Amount,
  InlineAmount,
  BlockedNote,
  CostCentreName,
  DateInput,
  DemoTag,
  EntityBar,
  Fact,
  FactGrid,
  fieldErrorKey,
  KEEP,
  LinkButton,
  Loading,
  MetricAmount,
  PrBadge,
  ProblemAlert,
  PROC,
  ProcHistory,
  ProcNav,
  ProvisionalNotice,
  Qty,
  Ref,
  RfqBadge,
  ScopeLine,
  SearchSelect,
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

/**
 * Gate E.9 PROC-002 purchase requests and PROC-003 the request workspace (candidate, PARTIAL). A request is
 * raised for one project (and so its legal entity and cost centre); its requester never approves it (checked by
 * principal on the server); an approved request is sourced by an RFQ to suppliers from E.8's scoped list.
 */

const milliOf = (text: string): bigint => {
  const v = text.trim().replace(/,/g, '');
  if (!/^\d{1,7}(\.\d{1,3})?$/.test(v)) return 0n;
  const [w = '0', f = ''] = v.split('.');
  return BigInt(w) * 1000n + BigInt(`${f}000`.slice(0, 3));
};
/** A line's value while typing: quantity × price, half-up to the paisa (the server's rule; it checks again). */
export const lineValueOf = (qty: string, price: string) => (milliOf(qty) * paisaText(price) * 2n + 1000n) / 2000n;

export function useCategory() {
  const { t } = useT();
  const dt = dynamicT(t);
  return (c: string) => dt(`payables:category.${c}`);
}
export function useUom() {
  const { t } = useT();
  const dt = dynamicT(t);
  return (u: string) => dt(`procurement:uomName.${u}`);
}

export function RequestsPage() {
  const { t } = useT();
  const dt = dynamicT(t);
  const set = useQueryParams();
  const [entity, setEntity] = useEntityParam();
  const [project, setProject] = useProjectParam();
  const [stateParam] = useQueryParam('state');
  const [search] = useQueryParam('q');
  const [drawer, setDrawer] = useQueryParam('drawer');
  const state: PrFilter = (PR_FILTERS as readonly string[]).includes(stateParam ?? '') ? (stateParam as PrFilter) : 'all';
  const q = useApiQuery<PrList>({ method: 'GET', path: '/purchase-requests', query: { ...(entity ? { entity } : {}), ...(project ? { project } : {}), ...(state !== 'all' ? { state } : {}), ...(search ? { q: search } : {}) } }, KEEP);
  if (q.isError) return q.error instanceof ApiError && q.error.problem.status === 404 ? <NotFoundState headingLevel={1} actions={<LinkButton href={PROC.requests()}>{t('procurement:requests.allProjects')}</LinkButton>} /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Loading lines={8} />;
  const d = q.data;
  return (
    <div className="@container space-y-5" data-testid="proc-requests">
      <PageHeader
        title={t('procurement:requests.title')}
        description={t('procurement:requests.intro')}
        breadcrumbs={[{ label: t('procurement:overview.title'), href: PROC.overview() }]}
        actions={
          d.canCreate ? (
            <Button className={WRAP} variant="primary" icon={FilePlus2} onPress={() => setDrawer('new')} data-testid="proc-new-request" {...tourAnchor('proc-new-request')}>
              {t('procurement:requests.new')}
            </Button>
          ) : undefined
        }
      />
      <ProcNav current="requests" />
      <ProvisionalNotice screen="requests" />
      <EntityBar scope={{ ...d.scope, scopeLimited: false }} onChange={setEntity} />
      <div className="space-y-3" data-testid="proc-request-filters" {...tourAnchor('proc-request-filters')}>
        <FilterPills label={t('procurement:requests.filterLabel')} options={PR_FILTERS.map((f) => ({ id: f, label: dt(`procurement:requests.filter.${f}`), count: d.counts[f] }))} value={state} onChange={(v) => set({ state: v === 'all' ? null : v })} testId="proc-request-filter" />
        <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2">
          <SearchSelect label={t('procurement:filters.project')} value={project ?? 'all'} onChange={(v) => setProject(v === 'all' ? null : v)} options={[{ id: 'all', label: t('procurement:filters.allProjects') }, ...d.scope.projects.map((p) => ({ id: p.id, label: p.name }))]} testId="proc-request-project" />
          <PlainTextField label={t('procurement:requests.search')} description={t('procurement:requests.searchHint')} value={search ?? ''} onChange={(v) => set({ q: v.trim() ? v : null })} optional testId="proc-request-search" />
        </div>
      </div>
      <ScopeLine scope={d.scope} />
      {d.items.length === 0 ? (
        <EmptyState title={t(state !== 'all' || project || search ? 'procurement:requests.noneFiltered' : 'procurement:requests.none')} body={t('procurement:requests.noneHint')} />
      ) : (
        <ul className="space-y-2" data-testid="proc-request-list">
          {d.items.map((r) => (
            <li key={r.id} className="min-w-0 rounded-tile border border-border/70 bg-panel p-3 shadow-card" data-testid="proc-request" data-id={r.id} data-state={r.state} data-project={r.project.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <Link href={PROC.request(r.id)} className="min-w-0 max-w-full font-semibold" data-testid="proc-request-link">
                      <Ref value={r.ref} />
                    </Link>
                    {r.demo && <DemoTag />}
                  </p>
                  <p className="text-sm break-words">
                    <bdi>{r.title}</bdi>
                  </p>
                  <p className="text-xs text-muted">
                    <bdi>{r.project.name}</bdi> · {t('procurement:requests.neededByLabel')}: <NeededBy date={r.neededBy} /> · <bdi>{r.requestedByName}</bdi>
                  </p>
                </div>
                <span className="space-y-0.5 text-end">
                  <Amount value={r.estimatedTotal} className="block font-semibold" />
                  <span className="block text-xs text-muted">{t('procurement:requests.estimate')}</span>
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <PrBadge state={r.state} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {drawer === 'new' && d.canCreate && <NewRequestDrawer entity={d.scope.entity.id} onClose={() => setDrawer(null)} />}
    </div>
  );
}

function NeededBy({ date }: { date: string }) {
  const fmt = useSocietyFormat();
  return <span className="whitespace-nowrap">{fmt.date(date)}</span>;
}

interface LineDraft {
  description: string;
  category: SpendCategory | '';
  uom: UnitOfMeasure | '';
  quantity: string;
  estimatedUnitPrice: string;
}
const blank = (): LineDraft => ({ description: '', category: '', uom: '', quantity: '', estimatedUnitPrice: '' });

function NewRequestDrawer({ entity, onClose }: { entity: string; onClose: () => void }) {
  const { t } = useT();
  const category = useCategory();
  const uom = useUom();
  const toast = useToast();
  const problem = useProblemToast();
  const { navigate } = useNavigation();
  const o = useApiQuery<PrOptions>({ method: 'GET', path: '/purchase-requests/options', query: { entity } });
  const create = useKeyedCreate<PrView>('prq');
  const [error, setError] = useState<unknown>(null);
  const fe = useFieldError(error);
  const [f, setF] = useState({ projectId: '', title: '', neededBy: '', justification: '' });
  const [lines, setLines] = useState<LineDraft[]>([blank()]);
  const total = lines.reduce((s, l) => s + lineValueOf(l.quantity, l.estimatedUnitPrice), 0n);
  const [projectMissing, setProjectMissing] = useState(false);
  const once = useOnce();
  const save = async () => {
    setError(null);
    // A project the reader cannot use answers 404 on the server (no oracle), so an unchosen one is said here.
    setProjectMissing(!f.projectId);
    if (!f.projectId || !once.start()) return;
    try {
      const r = await create.send({ method: 'POST', path: '/purchase-requests', body: { ...f, lines } });
      toast.success(t('procurement:requests.created', { ref: r.ref }));
      navigate(PROC.request(r.id));
    } catch (e) {
      once.fail();
      setError(e);
      if (!(e instanceof ApiError) || !Object.keys(e.problem.errors ?? {}).length) problem(e);
    }
  };
  const setLine = (i: number, patch: Partial<LineDraft>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <Drawer
      isOpen
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      title={t('procurement:requests.newTitle')}
      testId="proc-request-drawer"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button className={WRAP} variant="quiet" onPress={onClose}>
            {t('procurement:common.cancel')}
          </Button>
          <Button className={WRAP} variant="primary" icon={Plus} isPending={create.isPending} onPress={() => void save()} data-testid="proc-request-save">
            {t('procurement:requests.saveDraft')}
          </Button>
        </div>
      }
    >
      {o.isError ? (
        <ErrorState error={o.error} onRetry={() => void o.refetch()} />
      ) : !o.data ? (
        <Loading lines={6} />
      ) : (
        <div className="space-y-4">
          <InlineAlert tone="info">{t('procurement:requests.newHint')}</InlineAlert>
          <SearchSelect label={t('procurement:requests.project')} description={t('procurement:requests.projectHint')} value={f.projectId || null} onChange={(v) => { setF({ ...f, projectId: v }); setProjectMissing(false); }} options={o.data.projects.map((p) => ({ id: p.id, label: p.name }))} errorText={projectMissing ? t('procurement:errors.chooseProject') : fe('projectId')} testId="proc-request-project-select" />
          <PlainTextField label={t('procurement:requests.titleLabel')} value={f.title} onChange={(v) => setF({ ...f, title: v })} errorKey={fieldErrorKey(error, 'title')} testId="proc-request-title" />
          {fe('title') && <p className="text-xs font-medium text-error">{fe('title')}</p>}
          <DateInput id="proc-request-needed" label={t('procurement:requests.neededByLabel')} value={f.neededBy} min={o.data.today} onChange={(v) => setF({ ...f, neededBy: v })} testId="proc-request-needed" />
          {fe('neededBy') && <p className="text-xs font-medium text-error">{fe('neededBy')}</p>}
          <PlainTextArea label={t('procurement:requests.justification')} value={f.justification} onChange={(v) => setF({ ...f, justification: v })} errorKey={fieldErrorKey(error, 'justification')} testId="proc-request-justification" />
          {fe('justification') && <p className="text-xs font-medium text-error">{fe('justification')}</p>}
          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold text-text">{t('procurement:requests.lines')}</legend>
            {fe('lines') && <p className="text-xs font-medium text-error">{fe('lines')}</p>}
            {lines.map((l, i) => (
              <div key={i} className="space-y-2 rounded-tile border border-border p-3" data-testid={`proc-line-${i}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">{t('procurement:requests.lineN', { n: i + 1 })}</p>
                  {lines.length > 1 && <IconButton icon={Trash2} label={t('procurement:requests.removeLine', { n: i + 1 })} onPress={() => setLines(lines.filter((_, j) => j !== i))} />}
                </div>
                <PlainTextField label={t('procurement:lines.description')} value={l.description} onChange={(v) => setLine(i, { description: v })} errorKey={fieldErrorKey(error, `lines.${i}.description`)} testId={`proc-line-${i}-description`} />
                <div className="grid grid-cols-1 gap-2 @md:grid-cols-2">
                  <SelectControl label={t('procurement:lines.category')} value={l.category || null} onChange={(v) => setLine(i, { category: (v ?? '') as SpendCategory })} options={SPEND_CATEGORIES.map((c) => ({ id: c, label: category(c) }))} errorKey={fieldErrorKey(error, `lines.${i}.category`)} testId={`proc-line-${i}-category`} />
                  <SelectControl label={t('procurement:lines.uom')} value={l.uom || null} onChange={(v) => setLine(i, { uom: (v ?? '') as UnitOfMeasure })} options={UNITS_OF_MEASURE.map((u) => ({ id: u, label: uom(u) }))} errorKey={fieldErrorKey(error, `lines.${i}.uom`)} testId={`proc-line-${i}-uom`} />
                  <PlainTextField label={t('procurement:lines.quantity')} description={t('procurement:lines.quantityHint')} value={l.quantity} onChange={(v) => setLine(i, { quantity: v })} inputMode="decimal" dir="ltr" errorKey={fieldErrorKey(error, `lines.${i}.quantity`)} testId={`proc-line-${i}-quantity`} />
                  <PlainTextField label={t('procurement:lines.estimate')} value={l.estimatedUnitPrice} onChange={(v) => setLine(i, { estimatedUnitPrice: v })} inputMode="decimal" dir="ltr" errorKey={fieldErrorKey(error, `lines.${i}.estimatedUnitPrice`)} testId={`proc-line-${i}-price`} />
                </div>
                <p className="text-xs text-muted">
                  {t('procurement:lines.lineTotal')}: <Amount value={{ amount: moneyText(lineValueOf(l.quantity, l.estimatedUnitPrice)), currency: 'PKR' }} />
                </p>
              </div>
            ))}
            {lines.length < 20 && (
              <Button className={WRAP} variant="secondary" icon={Plus} onPress={() => setLines([...lines, blank()])} data-testid="proc-line-add">
                {t('procurement:requests.addLine')}
              </Button>
            )}
          </fieldset>
          <p className="flex flex-wrap justify-between gap-2 border-t border-border pt-2 font-semibold" data-testid="proc-request-form-total">
            <span>{t('procurement:requests.estimatedTotal')}</span>
            <Amount value={{ amount: moneyText(total), currency: 'PKR' }} />
          </p>
          {error ? <ProblemAlert error={error} /> : null}
        </div>
      )}
    </Drawer>
  );
}

export function RequestWorkspacePage({ id }: { id: string }) {
  const { t } = useT();
  const fmt = useSocietyFormat();
  const category = useCategory();
  const q = useApiQuery<PrView>({ method: 'GET', path: `/purchase-requests/${id}` });
  const act = useAction<PrView>();
  const [dialog, setDialog] = useState<'reject' | 'cancel' | null>(null);
  const [sourcing, setSourcing] = useState(false);
  if (q.isError) return q.error instanceof ApiError && q.error.problem.status === 404 ? <NotFoundState headingLevel={1} actions={<LinkButton href={PROC.requests()}>{t('procurement:requests.back')}</LinkButton>} /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Loading lines={10} />;
  const r = q.data;
  const run = (path: string, success: string, body: Record<string, unknown> = {}) => act.run(`/purchase-requests/${r.id}/${path}`, body, success);
  return (
    <div className="@container space-y-5" data-testid="proc-request-workspace" data-id={r.id} data-state={r.state}>
      <WorkspaceHeader
        breadcrumbs={[{ label: t('procurement:requests.title'), href: PROC.requests() }, { label: unbroken(r.ref) }]}
        entityLabel={t('procurement:request.entity')}
        title={r.title}
        reference={r.ref}
        status={<span className="flex flex-wrap gap-1.5"><PrBadge state={r.state} />{r.demo && <DemoTag />}</span>}
        metrics={[
          { label: t('procurement:requests.estimate'), value: <MetricAmount value={r.estimatedTotal} /> },
          { label: t('procurement:requests.neededByLabel'), value: fmt.date(r.neededBy) },
          { label: t('procurement:requests.project'), value: <bdi>{r.project.name}</bdi> },
          { label: t('procurement:requests.lines'), value: fmt.count(r.lines.length) },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2" data-testid="proc-request-actions">
            <FavouriteStar id={r.id} title={`${r.title} · ${r.ref}`} />
            {r.actions.submit && (
              <Button className={WRAP} variant="primary" icon={Send} isPending={act.pending} onPress={() => void run('submit', t('procurement:request.submitted', { ref: r.ref }))} data-testid="proc-request-submit">
                {t('procurement:request.submit')}
              </Button>
            )}
            {r.actions.approve && (
              <Button className={WRAP} variant="primary" icon={CheckCircle2} isPending={act.pending} onPress={() => void run('approve', t('procurement:request.approvedToast', { ref: r.ref }))} data-testid="proc-request-approve">
                {t('procurement:request.approve')}
              </Button>
            )}
            {r.actions.reject && (
              <Button className={WRAP} variant="secondary" icon={XCircle} onPress={() => setDialog('reject')} data-testid="proc-request-reject">
                {t('procurement:request.reject')}
              </Button>
            )}
            {r.actions.raiseRfq && (
              <Button className={WRAP} variant="primary" icon={Scale} onPress={() => setSourcing(true)} data-testid="proc-request-raise-rfq">
                {t('procurement:request.raiseRfq')}
              </Button>
            )}
            {r.actions.cancel && (
              <Button className={WRAP} variant="quiet" icon={Ban} onPress={() => setDialog('cancel')} data-testid="proc-request-cancel">
                {t('procurement:request.cancel')}
              </Button>
            )}
          </div>
        }
      />
      <ProcNav current="requests" />
      <ProvisionalNotice screen="request" />
      <BlockedNote reason={r.blocked} />
      {act.error ? <ProblemAlert error={act.error} /> : null}
      <div className="grid grid-cols-1 gap-4 @5xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Panel title={t('procurement:request.details')}>
            <FactGrid testId="proc-request-facts">
              <Fact label={t('procurement:entity')}>
                <bdi>{r.legalEntity.name}</bdi>
              </Fact>
              <Fact label={t('procurement:requests.project')}>
                <bdi>{r.project.name}</bdi> · <CostCentreName cc={r.costCentre} />
              </Fact>
              <Fact label={t('procurement:requests.justification')}>
                <bdi>{r.justification}</bdi>
              </Fact>
              <Fact label={t('procurement:request.requestedBy')}>
                <bdi>{r.requestedByName}</bdi> · {fmt.date(r.createdAt)}
              </Fact>
              {r.submittedByName && (
                <Fact label={t('procurement:request.submittedBy')}>
                  <bdi>{r.submittedByName}</bdi> · {fmt.date(r.submittedAt!)}
                </Fact>
              )}
              {r.decidedByName && (
                <Fact label={t(r.state === 'rejected' ? 'procurement:request.rejectedBy' : 'procurement:request.approvedBy')}>
                  <bdi>{r.decidedByName}</bdi> · {fmt.date(r.decidedAt!)}
                  {r.decisionNote ? <span className="block text-xs text-muted">“<bdi>{r.decisionNote}</bdi>”</span> : null}
                </Fact>
              )}
              {r.rfq && (
                <Fact label={t('procurement:request.rfq')}>
                  <Link href={PROC.rfq(r.rfq.id)} data-testid="proc-request-rfq-link">
                    <Ref value={r.rfq.ref} />
                  </Link>{' '}
                  <RfqBadge state={r.rfq.state} />
                </Fact>
              )}
            </FactGrid>
          </Panel>
          <Panel title={t('procurement:requests.lines')}>
            <ul className="space-y-2" data-testid="proc-request-lines">
              {r.lines.map((l) => (
                <li key={l.id} className="grid grid-cols-1 gap-1 border-b border-border/60 pb-2 text-sm last:border-0 @2xl:grid-cols-[minmax(0,1fr)_auto]">
                  <span className="min-w-0 space-y-0.5">
                    <bdi className="block font-medium break-words">{l.description}</bdi>
                    <span className="block text-xs text-muted">
                      {category(l.category)} · <Qty value={l.quantity} uom={l.uom} /> × <InlineAmount value={l.estimatedUnitPrice} />
                    </span>
                  </span>
                  <Amount value={l.estimatedTotal} className="font-semibold @2xl:text-end" />
                </li>
              ))}
            </ul>
            <p className="mt-3 flex flex-wrap justify-between gap-2 border-t border-border pt-2 font-semibold">
              <span>{t('procurement:requests.estimatedTotal')}</span>
              <Amount value={r.estimatedTotal} />
            </p>
            <p className="mt-1 text-xs text-muted">{t('procurement:request.estimateNote')}</p>
          </Panel>
        </div>
        <div className="min-w-0 space-y-4">
          <Panel title={t('procurement:request.next')}>
            <p className="text-sm text-muted" data-testid="proc-request-next">
              {t(`procurement:request.nextStep.${r.state}`)}
            </p>
          </Panel>
          <ProcRelated id={r.id} />
          <Panel title={t('procurement:history.title')}>
            <ProcHistory events={r.history} />
          </Panel>
        </div>
      </div>
      <ConfirmDialog
        isOpen={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t(dialog === 'reject' ? 'procurement:request.rejectTitle' : 'procurement:request.cancelTitle')}
        effect={t(dialog === 'reject' ? 'procurement:request.rejectEffect' : 'procurement:request.cancelEffect')}
        confirmLabel={t(dialog === 'reject' ? 'procurement:request.reject' : 'procurement:request.cancel')}
        destructive
        {...(dialog === 'reject' || r.state === 'submitted' ? { reasonLabel: t('procurement:common.reason') } : {})}
        onConfirm={async (reason) => {
          const ok = await run(dialog === 'reject' ? 'reject' : 'cancel', t(dialog === 'reject' ? 'procurement:request.rejectedToast' : 'procurement:request.cancelledToast', { ref: r.ref }), reason ? { reason } : {});
          if (ok) setDialog(null);
          return !!ok;
        }}
        problem={act.error ? <ProblemAlert error={act.error} /> : undefined}
      />
      {sourcing && <RaiseRfqDrawer pr={r} onClose={() => setSourcing(false)} />}
    </div>
  );
}

/** The RFQ for an approved request: suppliers of the request's legal entity from E.8's scoped list. */
export function RaiseRfqDrawer({ pr, onClose }: { pr: { id: string; ref: string; title: string }; onClose: () => void }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const toast = useToast();
  const problem = useProblemToast();
  const { navigate } = useNavigation();
  const o = useApiQuery<RfqOptions>({ method: 'GET', path: '/rfqs/options', query: { pr: pr.id } });
  const create = useKeyedCreate<RfqView>('rfq');
  const [error, setError] = useState<unknown>(null);
  const fe = useFieldError(error);
  const [chosen, setChosen] = useState<string[]>([]);
  const [due, setDue] = useState('');
  const once = useOnce();
  const save = async () => {
    setError(null);
    if (!once.start()) return;
    try {
      const r = await create.send({ method: 'POST', path: '/rfqs', body: { prId: pr.id, supplierIds: chosen, responseDue: due } });
      toast.success(t('procurement:rfqs.created', { ref: r.ref }));
      navigate(PROC.rfq(r.id));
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
      title={t('procurement:rfqs.newTitle')}
      subtitle={
        <span>
          <Ref value={pr.ref} /> · <bdi>{pr.title}</bdi>
        </span>
      }
      testId="proc-rfq-drawer"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button className={WRAP} variant="quiet" onPress={onClose}>
            {t('procurement:common.cancel')}
          </Button>
          <Button className={WRAP} variant="primary" icon={Scale} isPending={create.isPending} onPress={() => void save()} data-testid="proc-rfq-save">
            {t('procurement:rfqs.save')}
          </Button>
        </div>
      }
    >
      {o.isError ? (
        <ErrorState error={o.error} onRetry={() => void o.refetch()} />
      ) : !o.data ? (
        <Loading lines={6} />
      ) : (
        <div className="space-y-4">
          <InlineAlert tone="info">{t('procurement:rfqs.newHint')}</InlineAlert>
          <fieldset className="space-y-2" data-testid="proc-rfq-suppliers">
            <legend className="text-sm font-semibold text-text">{t('procurement:rfqs.suppliers')}</legend>
            <p className="text-xs text-muted">{t('procurement:rfqs.suppliersHint')}</p>
            {o.data.suppliers.length === 0 ? (
              <p className="text-sm text-muted">{t('procurement:rfqs.noSuppliers')}</p>
            ) : (
              o.data.suppliers.map((s) => (
                <PlainCheckbox key={s.id} isSelected={chosen.includes(s.id)} onChange={(on) => setChosen(on ? [...chosen, s.id] : chosen.filter((x) => x !== s.id))} testId={`proc-rfq-supplier-${s.id}`}>
                  <span className="flex flex-col">
                    <bdi>{s.name}</bdi>
                    <span className="text-xs text-muted">
                      <Ref value={s.ref} /> · {dt(`payables:supplierCategory.${s.category}`)}
                      {s.servesProject ? ` · ${t('procurement:rfqs.servesProject')}` : ''}
                    </span>
                  </span>
                </PlainCheckbox>
              ))
            )}
            {fe('supplierIds') && <p className="text-xs font-medium text-error">{fe('supplierIds')}</p>}
          </fieldset>
          <DateInput id="proc-rfq-due" label={t('procurement:rfqs.responseDue')} value={due} min={o.data.today} onChange={setDue} testId="proc-rfq-due" />
          {fe('responseDue') && <p className="text-xs font-medium text-error">{fe('responseDue')}</p>}
          <p className="text-xs text-muted">{t('procurement:rfqs.notSent')}</p>
          {error ? <ProblemAlert error={error} /> : null}
        </div>
      )}
    </Drawer>
  );
}

