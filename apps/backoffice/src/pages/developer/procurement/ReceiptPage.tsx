import { ApiError, type PayablesEvidence, type PoView, type ReceiptsPage, type ReceiptView } from '@repo/contracts';
import { Button, EmptyState, ErrorState, InlineAlert, Link, NotFoundState, PageHeader, Panel, PlainTextArea, PlainTextField, useApiQuery, useKeyedCreate, useNavigation, useQueryParam, useT, useToast } from '@repo/ui';
import { PackageCheck } from 'lucide-react';
import { useState } from 'react';
import {
  DateInput,
  EntityBar,
  EvidenceLine,
  EvidencePicker,
  Fact,
  FactGrid,
  fieldErrorKey,
  KEEP,
  LinkButton,
  Loading,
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
  unbroken,
  useEntityParam,
  useFieldError,
  useOnce,
  useProblemToast,
  useSocietyFormat,
  WRAP,
} from './pkit';
import { FavouriteStar, ProcRelated } from './connect';

/**
 * Gate E.9 PROC-008 goods and service receipts (candidate, PARTIAL). Three views at one address: the orders
 * still to receive and the receipts made (the index); `?order=` the receipt form for one issued order; `?record=`
 * one receipt. A receipt never takes a line above what remains to receive (the server checks again, atomically),
 * and a closed or cancelled order receives nothing. A receipt is not a payment and posts nothing.
 */
export default function ReceiptPage() {
  const [order] = useQueryParam('order');
  const [record] = useQueryParam('record');
  if (record) return record.startsWith('grn_') ? <ReceiptRecord id={record} /> : <Missing />;
  if (order) return order.startsWith('pco_') ? <ReceiptForm orderId={order} /> : <Missing />;
  return <ReceiptsIndex />;
}

function Missing() {
  const { t } = useT();
  return <NotFoundState headingLevel={1} actions={<LinkButton href={PROC.receipts()}>{t('procurement:receipts.back')}</LinkButton>} />;
}

function ReceiptsIndex() {
  const { t } = useT();
  const fmt = useSocietyFormat();
  const [entity, setEntity] = useEntityParam();
  const q = useApiQuery<ReceiptsPage>({ method: 'GET', path: '/goods-receipts', query: entity ? { entity } : {} }, KEEP);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Loading lines={8} />;
  const d = q.data;
  return (
    <div className="@container space-y-5" data-testid="proc-receipts">
      <PageHeader title={t('procurement:receipts.title')} description={t('procurement:receipts.intro')} breadcrumbs={[{ label: t('procurement:overview.title'), href: PROC.overview() }]} />
      <ProcNav current="receipts" />
      <ProvisionalNotice screen="receipts" />
      <EntityBar scope={{ ...d.scope, scopeLimited: false }} onChange={setEntity} />
      <ScopeLine scope={d.scope} />
      <Panel title={t('procurement:receipts.toReceive')} description={t('procurement:receipts.toReceiveHint')}>
        {d.toReceive.length === 0 ? (
          <p className="text-sm text-muted" data-testid="proc-to-receive-none">
            {t('procurement:receipts.nothingToReceive')}
          </p>
        ) : (
          <ul className="space-y-2" data-testid="proc-to-receive">
            {d.toReceive.map((o) => (
              <li key={o.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-border/60 pb-2 last:border-0" data-testid="proc-to-receive-order" data-id={o.id}>
                <span className="min-w-0 space-y-1">
                  <Link href={PROC.order(o.id)} className="font-medium">
                    <Ref value={o.ref} />
                  </Link>
                  <span className="block text-sm">
                    <bdi>{o.supplier.name}</bdi>
                  </span>
                  <span className="block text-xs text-muted">
                    <bdi>{o.project.name}</bdi> · {t('procurement:orders.deliverByOn', { date: fmt.date(o.deliverBy) })}
                  </span>
                  <ReceiptBadge state={o.receipt} />
                </span>
                {d.canReceive && (
                  <LinkButton size="sm" variant="primary" icon={PackageCheck} href={PROC.receipts({ order: o.id })} testId="proc-receive-link">
                    {t('procurement:order.receive')}
                  </LinkButton>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title={t('procurement:receipts.recent')}>
        {d.receipts.length === 0 ? (
          <EmptyState title={t('procurement:receipts.none')} body={t('procurement:receipts.noneHint')} />
        ) : (
          <ul className="space-y-2" data-testid="proc-receipt-list">
            {d.receipts.map((r) => (
              <li key={r.id} className="space-y-1 border-b border-border/60 pb-2 text-sm last:border-0" data-testid="proc-receipt" data-id={r.id}>
                <p className="flex flex-wrap items-center gap-2">
                  <Link href={PROC.receipts({ record: r.id })} className="font-medium">
                    <Ref value={r.ref} />
                  </Link>
                  <span className="text-xs text-muted">
                    {t('procurement:receipts.forOrder')} <Link href={PROC.order(r.poId)}><Ref value={r.poRef} /></Link> · {fmt.date(r.receivedOn)} · <bdi>{r.receivedByName}</bdi>
                  </span>
                </p>
                <ul className="text-xs text-muted">
                  {r.lines.map((l) => (
                    <li key={l.poLineId}>
                      <bdi>{l.description}</bdi>: <Qty value={l.quantity} uom={l.uom} /> {l.service ? `(${t('procurement:receipts.service')})` : ''}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function ReceiptForm({ orderId }: { orderId: string }) {
  const { t } = useT();
  const toast = useToast();
  const problem = useProblemToast();
  const { navigate } = useNavigation();
  const q = useApiQuery<PoView>({ method: 'GET', path: `/purchase-orders/${orderId}` });
  const create = useKeyedCreate<PoView>('grn');
  const [error, setError] = useState<unknown>(null);
  const fe = useFieldError(error);
  const [receivedOn, setReceivedOn] = useState('');
  const [qty, setQty] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [evidence, setEvidence] = useState<PayablesEvidence | undefined>(undefined);
  const once = useOnce();
  if (q.isError) return q.error instanceof ApiError && q.error.problem.status === 404 ? <Missing /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Loading lines={8} />;
  const o = q.data;
  const lines = o.lines.map((l) => ({ poLineId: l.id, quantity: qty[l.id] ?? '' })).filter((l) => l.quantity.trim() !== '');
  const save = async () => {
    setError(null);
    if (!once.start()) return;
    try {
      await create.send({ method: 'POST', path: `/purchase-orders/${o.id}/receipts`, body: { receivedOn, lines, note, ...(evidence ? { evidence } : {}) } });
      toast.success(t('procurement:receipts.recorded', { ref: o.ref }));
      navigate(PROC.order(o.id, 'receipts'));
    } catch (e) {
      once.fail();
      setError(e);
      if (!(e instanceof ApiError) || !Object.keys(e.problem.errors ?? {}).length) problem(e);
    }
  };
  // Field problems are reported by the position of the line in the request (only lines with a quantity are sent).
  const lineError = (lineId: string) => {
    const i = lines.findIndex((l) => l.poLineId === lineId);
    return i >= 0 ? fe(`lines.${i}.quantity`) : undefined;
  };
  return (
    <div className="@container space-y-5" data-testid="proc-receipt-form" data-order={o.id}>
      <PageHeader title={t('procurement:receipts.formTitle')} description={t('procurement:receipts.formIntro')} breadcrumbs={[{ label: t('procurement:receipts.title'), href: PROC.receipts() }, { label: unbroken(o.ref), href: PROC.order(o.id) }]} />
      <ProcNav current="receipts" />
      <ProvisionalNotice screen="receipts" />
      <Panel title={t('procurement:receipts.order')}>
        <FactGrid>
          <Fact label={t('procurement:order.title')}>
            <Link href={PROC.order(o.id)}>
              <Ref value={o.ref} />
            </Link>{' '}
            <PoBadge state={o.state} />
          </Fact>
          <Fact label={t('procurement:order.supplier')}>
            <bdi>{o.supplier.name}</bdi>
          </Fact>
          <Fact label={t('procurement:requests.project')}>
            <bdi>{o.project.name}</bdi>
          </Fact>
          <Fact label={t('procurement:receipts.progress')}>
            <ReceiptBadge state={o.receipt} />
          </Fact>
        </FactGrid>
      </Panel>
      {!o.actions.receive ? (
        <InlineAlert tone="info" data-testid="proc-receipt-closed">
          {t(o.state === 'issued' ? (o.receipt === 'complete' ? 'procurement:receipts.complete' : 'procurement:receipts.notYours') : 'procurement:receipts.notReceivable')}
        </InlineAlert>
      ) : (
        <>
          <Panel title={t('procurement:receipts.linesTitle')} description={t('procurement:receipts.linesHint')}>
            <div className="space-y-3">
              {fe('lines') && <p className="text-xs font-medium text-error">{fe('lines')}</p>}
              {o.lines.map((l, i) => (
                <div key={l.id} className="space-y-2 rounded-tile border border-border p-3" data-testid={`proc-receipt-line-${i}`} data-line={l.id}>
                  <p className="text-sm">
                    <bdi className="font-medium">{l.description}</bdi>
                    <span className="block text-xs text-muted">
                      {t('procurement:order.received')}: <Qty value={l.received} uom={l.uom} /> · <span data-testid={`proc-receipt-remaining-${i}`}>{t('procurement:order.remaining')}: <Qty value={l.remaining} uom={l.uom} /></span>
                    </span>
                  </p>
                  <PlainTextField label={t('procurement:receipts.quantity')} description={t('procurement:receipts.quantityHint')} value={qty[l.id] ?? ''} onChange={(v) => setQty({ ...qty, [l.id]: v })} inputMode="decimal" dir="ltr" optional errorKey={lineError(l.id) ? 'procurement:errors.checkLine' : undefined} testId={`proc-receipt-qty-${i}`} />
                  {lineError(l.id) && <p className="text-xs font-medium text-error" data-testid={`proc-receipt-error-${i}`}>{lineError(l.id)}</p>}
                </div>
              ))}
            </div>
          </Panel>
          <Panel title={t('procurement:receipts.detailsTitle')}>
            <div className="space-y-4">
              <DateInput id="proc-receipt-on" label={t('procurement:receipts.receivedOn')} value={receivedOn} min={o.orderDate} onChange={setReceivedOn} testId="proc-receipt-on" />
              {fe('receivedOn') && <p className="text-xs font-medium text-error">{fe('receivedOn')}</p>}
              <EvidencePicker value={evidence} onChange={setEvidence} kind="receipt" sampleName={t('procurement:receipts.sampleNote', { ref: o.ref })} error={fe('evidence')} testId="proc-receipt-evidence" />
              <PlainTextArea label={t('procurement:receipts.note')} value={note} onChange={setNote} optional errorKey={fieldErrorKey(error, 'note')} testId="proc-receipt-note" />
              {error ? <ProblemAlert error={error} /> : null}
              <Button className={WRAP} variant="primary" icon={PackageCheck} isPending={create.isPending} onPress={() => void save()} data-testid="proc-receipt-save">
                {t('procurement:receipts.save')}
              </Button>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}

function ReceiptRecord({ id }: { id: string }) {
  const { t } = useT();
  const fmt = useSocietyFormat();
  const q = useApiQuery<ReceiptView>({ method: 'GET', path: `/goods-receipts/${id}` });
  if (q.isError) return q.error instanceof ApiError && q.error.problem.status === 404 ? <Missing /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Loading lines={8} />;
  const r = q.data;
  return (
    <div className="@container space-y-5" data-testid="proc-receipt-record" data-id={r.id}>
      <PageHeader
        title={t('procurement:receipts.recordTitle', { ref: r.ref })}
        description={t('procurement:receipts.recordIntro')}
        breadcrumbs={[{ label: t('procurement:receipts.title'), href: PROC.receipts() }, { label: unbroken(r.ref) }]}
        actions={<FavouriteStar id={r.id} title={`${r.supplierName} · ${r.ref}`} />}
      />
      <ProcNav current="receipts" />
      <ProvisionalNotice screen="receipts" />
      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Panel title={t('procurement:receipts.detailsTitle')}>
            <FactGrid testId="proc-receipt-facts">
              <Fact label={t('procurement:order.title')}>
                <Link href={PROC.order(r.poId)}>
                  <Ref value={r.poRef} />
                </Link>
              </Fact>
              <Fact label={t('procurement:order.supplier')}>
                <bdi>{r.supplierName}</bdi>
              </Fact>
              <Fact label={t('procurement:receipts.receivedOn')}>{fmt.date(r.receivedOn)}</Fact>
              <Fact label={t('procurement:receipts.receivedBy')}>
                <bdi>{r.receivedByName}</bdi>
              </Fact>
              <Fact label={t('procurement:receipts.document')}>
                <EvidenceLine evidence={r.evidence} />
              </Fact>
              {r.note && (
                <Fact label={t('procurement:receipts.note')}>
                  <bdi>{r.note}</bdi>
                </Fact>
              )}
            </FactGrid>
          </Panel>
          <Panel title={t('procurement:receipts.linesTitle')}>
            <ul className="space-y-1 text-sm" data-testid="proc-receipt-lines">
              {r.lines.map((l) => (
                <li key={l.poLineId} className="flex flex-wrap justify-between gap-2">
                  <bdi className="min-w-0 break-words">{l.description}</bdi>
                  <span>
                    <Qty value={l.quantity} uom={l.uom} /> {l.service ? <span className="text-xs text-muted">({t('procurement:receipts.service')})</span> : null}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">{t('procurement:receipts.notPayment')}</p>
          </Panel>
        </div>
        <div className="min-w-0 space-y-4">
          <ProcRelated id={r.id} />
          <Panel title={t('procurement:history.title')}>
            <ProcHistory events={r.history} />
          </Panel>
        </div>
      </div>
    </div>
  );
}
