import type { OpportunityList, QuotationWorksheet, UnitPricePickerResponse } from '@repo/contracts';
import { Badge, Button, EmptyState, ErrorState, PageHeader, SkeletonBlock, useApiMutation, useApiQuery, useT } from '@repo/ui';
import { Calculator } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useCrmFormat } from '../../crm/format';

/** CRM-013 illustrates a quote for an assigned opportunity: it never creates one. */
export default function QuotationBuilderPage() {
  const { t } = useT();
  const fmt = useCrmFormat();
  const [opportunityId, setOpportunityId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [down, setDown] = useState('20');
  const [instalments, setInstalments] = useState('80');
  const [count, setCount] = useState('3');
  const [invalid, setInvalid] = useState(false);
  const [result, setResult] = useState<QuotationWorksheet | null>(null);
  const opportunities = useApiQuery<OpportunityList>({ method: 'GET', path: '/opportunities', query: { page: '1' } });
  const units = useApiQuery<UnitPricePickerResponse>({ method: 'GET', path: '/pricing/units' });
  const compute = useApiMutation<QuotationWorksheet>();
  const chosen = opportunities.data?.items.find((o) => o.id === opportunityId);
  const available = useMemo(
    () => (units.data?.items ?? []).filter((u) => u.projectId === chosen?.projectId),
    [units.data, chosen?.projectId],
  );
  const parse = (raw: string) => {
    if (!/^(0|[1-9]\d{0,2})(?:\.\d{1,2})?$/.test(raw)) return null;
    const [main, decimals = ''] = raw.split('.');
    const bps = Number(main) * 100 + Number(decimals.padEnd(2, '0') || '0');
    return bps <= 10000 ? bps : null;
  };
  const calculate = async () => {
    const part = parse(down), rest = parse(instalments);
    if (!opportunityId || !unitId || part === null || rest === null || part + rest !== 10000 || !/^(?:[1-9]|[12]\d|3[0-6])$/.test(count)) {
      setInvalid(true);
      setResult(null);
      return;
    }
    setInvalid(false);
    setResult(null);
    try {
      const received = await compute.mutateAsync({
        method: 'POST', path: '/quotations/preview',
        body: {
          opportunityId, unitId,
          allocations: [
            { kind: 'down_payment', shareBps: part },
            { kind: 'instalments', shareBps: rest, count: Number(count) },
          ],
        },
      });
      setResult(received);
    } catch { setResult(null); }
  };
  const field = (label: string, value: string, set: (value: string) => void, testId: string) =>
    <label className="flex min-w-0 flex-col gap-1 text-sm text-text">
      {label}
      <input
        type="text" inputMode="decimal" data-testid={testId}
        value={value} onChange={(e) => { set(e.target.value); setResult(null); setInvalid(false); }}
        className="min-h-11 w-full min-w-0 rounded-control border border-border-control bg-panel px-3 text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      />
    </label>;
  return (
    <div className="space-y-6 @container" data-testid="quotation-builder-page">
      <PageHeader title={t('sales:quotationPreview.title')} description={t('sales:quotationPreview.intro')} />
      <Link to="/backoffice/crm/opportunities-pipeline" className="inline-flex min-h-11 items-center rounded-control border border-border px-3 py-2 text-sm text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        {t('sales:quotationPreview.back')}
      </Link>
      <p className="rounded-control border border-border bg-sunken p-3 text-sm text-muted" data-testid="quotation-preview-warning">
        {t('sales:quotationPreview.notApproved')}
      </p>
      {(opportunities.isError || units.isError) ? (
        <>
          {opportunities.isError && <ErrorState error={opportunities.error} onRetry={() => void opportunities.refetch()} />}
          {units.isError && <ErrorState error={units.error} onRetry={() => void units.refetch()} />}
        </>
      ) : !opportunities.data || !units.data ? <SkeletonBlock lines={6} /> : (
        <div className="space-y-5">
          <section className="space-y-4 rounded-card border border-border bg-panel p-4">
            <label className="flex min-w-0 flex-col gap-1 text-sm text-text">
              {t('sales:quotationPreview.opportunity')}
              <select value={opportunityId} onChange={(e) => { setOpportunityId(e.target.value); setUnitId(''); setResult(null); setInvalid(false); }}
                className="min-h-11 w-full min-w-0 rounded-control border border-border-control bg-panel px-3 text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                data-testid="quotation-opportunity">
                <option value="">{t('sales:quotationPreview.chooseOpportunity')}</option>
                {opportunities.data.items.map((o) => <option key={o.id} value={o.id}>{o.ref} — {o.displayName}</option>)}
              </select>
            </label>
            {opportunities.data.items.length === 0 && <EmptyState title={t('sales:quotationPreview.noOpportunities')} />}
            <label className="flex min-w-0 flex-col gap-1 text-sm text-text">
              {t('sales:quotationPreview.unit')}
              <select value={unitId} disabled={!opportunityId} onChange={(e) => { setUnitId(e.target.value); setResult(null); setInvalid(false); }}
                className="min-h-11 w-full min-w-0 rounded-control border border-border-control bg-panel px-3 text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                data-testid="quotation-unit">
                <option value="">{t('sales:quotationPreview.chooseUnit')}</option>
                {available.map((u) => <option key={u.id} value={u.id}>{u.ref} — {u.projectName}</option>)}
              </select>
            </label>
            {!!opportunityId && available.length === 0 && <p className="text-sm text-muted">{t('sales:quotationPreview.noUnits')}</p>}
            <div className="grid gap-4 @lg:grid-cols-3">
              {field(t('sales:quotationPreview.down'), down, setDown, 'quotation-down')}
              {field(t('sales:quotationPreview.instalments'), instalments, setInstalments, 'quotation-instalments')}
              {field(t('sales:quotationPreview.count'), count, setCount, 'quotation-count')}
            </div>
            <Button variant="primary" icon={Calculator} isDisabled={!unitId || compute.isPending} isPending={compute.isPending}
              data-testid="quotation-compute" onPress={() => void calculate()}>{t('sales:quotationPreview.calculate')}</Button>
            {invalid && <p role="alert" className="text-sm text-error">{t('sales:quotationPreview.invalid')}</p>}
            {compute.isError && <ErrorState error={compute.error} title={t('sales:quotationPreview.failure')} />}
          </section>
          <section className="space-y-4 rounded-card border border-border bg-panel p-4" aria-live="polite">
            <h2 className="font-semibold text-text">{t('sales:quotationPreview.lines')}</h2>
            {!result ? <EmptyState title={t('sales:quotationPreview.empty')} /> : <>
              <Badge tone="warning">{t('sales:quotationPreview.notApproved')}</Badge>
              <dl className="grid gap-3 @lg:grid-cols-2">
                {([
                  [t('sales:quotationPreview.total'), result.listedPrice],
                  [t('sales:quotationPreview.allocated'), result.totalAllocated],
                ] as const).map(([label, amount]) => <div key={label} className="min-w-0 rounded-control bg-sunken p-3">
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="font-semibold text-text break-words"><bdi dir="ltr">{fmt.moneyExact(amount)}</bdi></dd>
                </div>)}
              </dl>
              <ol className="divide-y divide-border" data-testid="quotation-preview-lines">
                {result.lines.map((line) => <li key={line.rowKey} className="flex min-w-0 flex-wrap justify-between gap-3 py-3 text-sm">
                  <span>{line.kind} {line.instalmentNumber ?? ''}</span>
                  <strong className="break-words"><bdi dir="ltr">{fmt.moneyExact(line.amount)}</bdi></strong>
                </li>)}
              </ol>
            </>}
          </section>
        </div>
      )}
    </div>
  );
}
