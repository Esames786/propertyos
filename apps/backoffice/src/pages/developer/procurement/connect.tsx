import { ApiError, type BillProcurement, type BvaBudget, type SupplierProcurement } from '@repo/contracts';
import { dynamicT, EmptyState, ErrorState, InlineAlert, Link, Panel, useApiQuery, useSession, useT } from '@repo/ui';
import { RelatedRecords } from '../workspace/RelatedRecords';
import { FavouriteButton, useFavourites } from '../workspace/wkit';
import { Amount, Loading, MatchBadge, PoBadge, PROC, PROC_TARGET, ProcHistory, QuoteBadge, ReceiptBadge, Ref, RfqBadge, useSocietyFormat } from './pkit';

/**
 * Gate E.9 (candidate): procurement's connections.
 * - E.13: a procurement record page keeps the record as a favourite and shows its related records from E.13's
 *   registry (each answered by its own area's rule); the shell records the visit from `?record=`.
 * - E.8 (additive panels rendered inside E.8's screens, each asking procurement's own endpoints, so E.8's read
 *   models are unchanged): Supplier 360's purchase orders tab (the supplier's RFQs, quotes and orders) and the
 *   bill workspace's three-way match (the matched order, its receipts and the result). Neither shows anything to a
 *   reader without `procurement.view`; neither names a bank detail; nothing here is paid, posted or settled.
 */
export function FavouriteStar({ id, title }: { id: string; title: string }) {
  const favourites = useFavourites();
  const record = { id, title, favouritable: true };
  return <FavouriteButton record={record} isFavourite={favourites.isFavourite(id)} onToggle={() => void favourites.toggle(record)} testId="proc-favourite" />;
}

export function ProcRelated({ id, headingLevel = 2 }: { id: string; headingLevel?: 2 | 3 }) {
  const { t } = useT();
  return (
    <section aria-label={t('procurement:related.title')} data-testid="proc-related">
      <RelatedRecords recordId={id} headingLevel={headingLevel} withDocuments={false} />
    </section>
  );
}

/** Supplier 360 (SUP-002), "Purchase orders" tab: the supplier's RFQs, quotes and orders in the reader's projects. */
export function SupplierProcurementPanel({ supplierId }: { supplierId: string }) {
  const { t } = useT();
  const fmt = useSocietyFormat();
  const { allows } = useSession();
  const readable = allows(PROC_TARGET);
  const q = useApiQuery<SupplierProcurement>({ method: 'GET', path: `/suppliers/${supplierId}/procurement` }, { enabled: readable });
  if (!readable) return <EmptyState title={t('procurement:supplier.noAccessTitle')} body={t('procurement:supplier.noAccessBody')} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Loading lines={5} />;
  const d = q.data;
  return (
    <div className="space-y-4" data-testid="proc-supplier-panel">
      <p className="flex flex-wrap items-baseline gap-2 text-sm">
        <span className="text-muted">{t('procurement:supplier.committed')}:</span>
        <Amount value={d.committed} className="font-semibold" />
        <span className="text-xs text-muted">{t('procurement:committed.label')}</span>
      </p>
      <Panel title={t('procurement:supplier.orders')} actions={<Link href={PROC.orders({ supplier: supplierId })}>{t('procurement:supplier.allOrders')}</Link>}>
        {d.orders.length === 0 ? (
          <p className="text-sm text-muted">{t('procurement:supplier.noOrders')}</p>
        ) : (
          <ul className="space-y-2" data-testid="proc-supplier-orders">
            {d.orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-border/60 pb-2 last:border-0">
                <span className="min-w-0 space-y-1">
                  <Link href={PROC.order(o.id)} className="font-medium" data-testid="proc-supplier-order-link">
                    <Ref value={o.ref} />
                  </Link>
                  <span className="block text-xs text-muted">
                    <bdi>{o.project.name}</bdi> · {fmt.date(o.orderDate)}
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    <PoBadge state={o.state} />
                    <ReceiptBadge state={o.receipt} />
                  </span>
                </span>
                <Amount value={o.total} className="font-semibold" />
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-2">
        <Panel title={t('procurement:supplier.rfqs')}>
          {d.rfqs.length === 0 ? (
            <p className="text-sm text-muted">{t('procurement:supplier.noRfqs')}</p>
          ) : (
            <ul className="space-y-2 text-sm" data-testid="proc-supplier-rfqs">
              {d.rfqs.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={PROC.rfq(r.id)}>
                    <Ref value={r.ref} />
                  </Link>
                  <RfqBadge state={r.state} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={t('procurement:supplier.quotes')}>
          {d.quotes.length === 0 ? (
            <p className="text-sm text-muted">{t('procurement:supplier.noQuotes')}</p>
          ) : (
            <ul className="space-y-2 text-sm" data-testid="proc-supplier-quotes">
              {d.quotes.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-2" data-selected={x.selected}>
                  <span className="space-y-1">
                    <Link href={PROC.rfq(x.rfqId)}>
                      <Ref value={x.ref} />
                    </Link>
                    <span className="flex flex-wrap gap-1.5">
                      <QuoteBadge state={x.state} />
                      {x.selected && <span className="text-xs font-medium text-success">{t('procurement:supplier.selected')}</span>}
                    </span>
                  </span>
                  <Amount value={x.total} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <Panel title={t('procurement:supplier.activity')}>
        <ProcHistory events={d.activity} testId="proc-supplier-activity" />
      </Panel>
    </div>
  );
}

/**
 * Budget vs actual (EXP-009), one budget: purchase-order commitments by category, "Committed — not an expense".
 * E.8's table is unchanged; this list sits under it only for readers who may see the cost centre's orders.
 */
export function BvaCommitments({ b }: { b: BvaBudget }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const rows = b.rows.filter((r) => r.committed && r.committed.amount !== '0.00');
  return (
    <div className="space-y-2 rounded-tile border border-warning/40 bg-warning-soft/30 p-3" data-testid="proc-bva-committed" data-cc={b.costCentre.id}>
      <p className="text-sm font-semibold">{t('procurement:bva.title')}</p>
      <p className="text-xs text-muted">{t('procurement:bva.hint')}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{t('procurement:bva.none')}</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {rows.map((r) => (
            <li key={r.category} className="flex flex-wrap justify-between gap-2" data-testid="proc-bva-committed-row" data-category={r.category}>
              <span>{dt(`payables:category.${r.category}`)}</span>
              <Amount value={r.committed!} />
            </li>
          ))}
        </ul>
      )}
      {b.committedTotal && (
        <p className="flex flex-wrap justify-between gap-2 border-t border-border pt-1 text-sm font-semibold" data-testid="proc-bva-committed-total">
          <span>{t('procurement:bva.total')}</span>
          <Amount value={b.committedTotal} />
        </p>
      )}
      <Link href={PROC.orders({ state: 'open' })} className="text-sm">
        {t('procurement:bva.orders')}
      </Link>
    </div>
  );
}

/**
 * The bill workspace (SUP-004): the bill's three-way match. Shown only to readers who may see procurement; the
 * approval hold itself is E.8's (`procurementHold`), said in words by E.8's page to every approver.
 */
export function BillMatchPanel({ billId }: { billId: string }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const fmt = useSocietyFormat();
  const { allows } = useSession();
  const readable = allows(PROC_TARGET);
  const q = useApiQuery<BillProcurement>({ method: 'GET', path: `/supplier-bills/${billId}/procurement` }, { enabled: readable });
  if (!readable) return null;
  if (q.isError) return q.error instanceof ApiError && q.error.problem.status === 404 ? null : <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <Loading lines={3} />;
  const { match, po, receipts } = q.data;
  return (
    <Panel title={t('procurement:billMatch.title')} description={t('procurement:billMatch.intro')}>
      <div className="space-y-3" data-testid="proc-bill-match" data-status={match?.status ?? 'none'}>
        {!match || !po ? (
          <p className="text-sm text-muted" data-testid="proc-bill-match-none">
            {t('procurement:billMatch.none')}
          </p>
        ) : (
          <>
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">{t('procurement:billMatch.order')}:</span>
              <Link href={PROC.order(po.id, 'match')} data-testid="proc-bill-match-po">
                <Ref value={po.ref} />
              </Link>
              <MatchBadge state={match.status} />
            </p>
            {match.blocksApproval && (
              <InlineAlert tone="warning" data-testid="proc-bill-match-hold">
                {t('procurement:billMatch.hold')}
              </InlineAlert>
            )}
            <ul className="space-y-1 text-sm" data-testid="proc-bill-match-lines">
              {match.lines.map((l) => (
                <li key={l.poLineId} className="flex flex-wrap justify-between gap-2">
                  <bdi className="min-w-0 break-words">{l.description}</bdi>
                  <span className="text-xs text-muted">
                    {l.issues.length ? l.issues.map((i) => dt(`procurement:issue.${i}`)).join(' · ') : t('procurement:billMatch.lineOk')}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted">
              {t('procurement:billMatch.receipts', { count: receipts.length })}
              {receipts.length ? ` · ${receipts.map((r) => fmt.date(r.receivedOn)).join(', ')}` : ''}
            </p>
          </>
        )}
      </div>
    </Panel>
  );
}
