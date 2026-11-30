import type { AccessTarget, AmendmentState, MatchExceptionState, MatchStatus, PoState, PrState, ProcEvent, ProcScope, RfqState, SupplierQuoteState, UnitOfMeasure } from '@repo/contracts';
import { Badge, cn, DateTime, dynamicT, InlineAlert, Link, useQueryParam, useSession, useT, type StatusTone } from '@repo/ui';
import { Ban, BadgeCheck, CircleDashed, ClipboardCheck, FileClock, Hourglass, PackageCheck, PencilLine, Scale, Send, ShieldAlert, ShieldCheck, ShoppingCart, Undo2, XCircle, type LucideIcon } from 'lucide-react';
import { useRef, type ComponentProps, type ReactNode } from 'react';
import { RadioGroup, Radio, Label } from 'react-aria-components';
import { Amount as WrapAmount, EXP_TARGET, PAY, SUP_TARGET, useSocietyFormat } from '../payables/apkit';

/**
 * Gate E.9 (candidate): shared pieces of the procurement screens. E.8's kit is reused for amounts, references,
 * pickers, evidence and server actions (`../payables/apkit`); what is procurement's own lives here: the section
 * navigation, state badges (an order is "Committed — not an expense"; nothing ever reads paid, posted or
 * settled), quantities (exact text, three places at most), history in the procurement namespace, and the
 * provisional notice every screen carries while its register row is PARTIAL.
 */
export { Amount, DateInput, DemoTag, EntityBar, EvidenceLine, EvidencePicker, Fact, FactGrid, fieldErrorKey, KEEP, LinkButton, Loading, MetricAmount, ProblemAlert, Ref, SearchSelect, unbroken, useAction, useCostCentreName, useEntityParam, useFieldError, useProblemToast, useSocietyFormat, WRAP, CostCentreName } from '../payables/apkit';
export { SUP_TARGET, EXP_TARGET, PAY };

export const PROC_TARGET: AccessTarget = { module: 'procurement', permission: 'procurement.view', suspension: 'history_read' };

const withQuery = (path: string, params: Record<string, string | undefined | null> = {}) => {
  const q = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1])).toString();
  return q ? `${path}?${q}` : path;
};

export const PROC = {
  overview: (p: { entity?: string } = {}) => withQuery('/backoffice/proc/procurement-overview', p),
  requests: (p: { state?: string; project?: string; q?: string; entity?: string; drawer?: string } = {}) => withQuery('/backoffice/proc/purchase-request-list', p),
  request: (id: string) => withQuery('/backoffice/proc/purchase-request-workspace', { record: id }),
  rfqs: (p: { state?: string; project?: string; q?: string; entity?: string; pr?: string } = {}) => withQuery('/backoffice/proc/rfq-list', p),
  rfq: (id: string) => withQuery('/backoffice/proc/supplier-quotation-comparison', { record: id }),
  orders: (p: { state?: string; project?: string; supplier?: string; q?: string; entity?: string } = {}) => withQuery('/backoffice/proc/purchase-orders-list', p),
  order: (id: string, tab?: string) => withQuery('/backoffice/proc/purchase-order-workspace', { record: id, tab }),
  receipts: (p: { order?: string; record?: string; project?: string; entity?: string } = {}) => withQuery('/backoffice/proc/goods-service-receipt', p),
};

type Section = 'overview' | 'requests' | 'rfqs' | 'orders' | 'receipts';
const SECTIONS: Array<{ id: Section; href: string }> = [
  { id: 'overview', href: PROC.overview() },
  { id: 'requests', href: PROC.requests() },
  { id: 'rfqs', href: PROC.rfqs() },
  { id: 'orders', href: PROC.orders() },
  { id: 'receipts', href: PROC.receipts() },
];

/** Every procurement screen one step from every other; folds into a disclosure on narrow screens. */
export function ProcNav({ current }: { current: Section | null }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const pills = (compact: boolean) => (
    <ul className="flex flex-wrap gap-1.5">
      {SECTIONS.map((s) => (
        <li key={s.id}>
          <Link
            href={s.href}
            variant="plain"
            aria-current={s.id === current ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-9 items-center rounded-pill border px-3 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-focus',
              s.id === current ? 'border-primary bg-primary text-on-primary' : 'border-border bg-panel text-text hover:bg-raised',
            )}
            data-testid={compact ? `proc-navc-${s.id}` : `proc-nav-${s.id}`}
          >
            {dt(`procurement:nav.${s.id}`)}
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <nav aria-label={t('procurement:nav.label')} className="-mt-2 mb-5" data-testid="proc-nav">
      <details className="@min-[48em]:hidden" data-testid="proc-nav-compact">
        <summary className="inline-flex min-h-9 cursor-pointer items-center rounded-pill border border-border bg-panel px-3 text-sm font-medium text-text outline-none focus-visible:outline-2 focus-visible:outline-focus">
          {current ? t('procurement:nav.compact', { screen: dt(`procurement:nav.${current}`) }) : t('procurement:nav.label')}
        </summary>
        <div className="mt-2">{pills(true)}</div>
      </details>
      <div className="hidden @min-[48em]:block">{pills(false)}</div>
    </nav>
  );
}

export type ProvisionalScreen = 'overview' | 'requests' | 'request' | 'rfqs' | 'comparison' | 'orders' | 'order' | 'receipts';

/** Every screen is PARTIAL in this wave: the notice names what waits and why. */
export function ProvisionalNotice({ screen }: { screen: ProvisionalScreen }) {
  const { t } = useT();
  const dt = dynamicT(t);
  return (
    <InlineAlert tone="info" title={t('procurement:provisional.title')} data-testid="proc-provisional">
      <p className="break-words">{unbrokenCodes(dt(`procurement:provisional.${screen}`))}</p>
      <p className="mt-1 text-xs break-words text-muted">{t('procurement:provisional.fictional')}</p>
    </InlineAlert>
  );
}

/** Decision codes ("E-31") never break at their hyphen (a word joiner after it). */
const unbrokenCodes = (s: string) => s.replace(/\b(E|D-INT)-(\d)/g, '$1-⁠$2');

/** An order is a commitment, never an expense, a payment or a posting (E-17, E-18). */
export function CommitmentBoundary({ compact = false }: { compact?: boolean }) {
  const { t } = useT();
  return (
    <section aria-labelledby="proc-boundary-title" className="rounded-tile border border-warning/40 bg-warning-soft/40 p-3 text-sm text-text" data-testid="proc-boundary">
      <h2 id="proc-boundary-title" className="font-semibold">
        {t('procurement:boundary.title')}
      </h2>
      <p className="mt-1 text-muted">{unbrokenCodes(t(compact ? 'procurement:boundary.short' : 'procurement:boundary.body'))}</p>
    </section>
  );
}

const stateBadge = <K extends string>(table: Record<K, [StatusTone, LucideIcon]>, ns: string, testId: string) =>
  function StateBadge({ state, className }: { state: K; className?: string }) {
    const { t } = useT();
    const dt = dynamicT(t);
    const [tone, icon] = table[state];
    return (
      <Badge tone={tone} icon={icon} className={className} data-testid={testId} data-state={state}>
        {dt(`procurement:${ns}.${state}`)}
      </Badge>
    );
  };

export const PrBadge = stateBadge<PrState>({ draft: ['neutral', PencilLine], submitted: ['info', Hourglass], approved: ['success', ShieldCheck], rejected: ['error', XCircle], cancelled: ['neutral', Ban] }, 'prState', 'request-state');
export const RfqBadge = stateBadge<RfqState>({ open: ['info', Scale], selected: ['success', BadgeCheck], ordered: ['neutral', ShoppingCart], cancelled: ['neutral', Ban] }, 'rfqState', 'rfq-state');
export const QuoteBadge = stateBadge<SupplierQuoteState>({ recorded: ['neutral', FileClock], withdrawn: ['neutral', Undo2] }, 'quoteState', 'quote-state');
export const PoBadge = stateBadge<PoState>({ draft: ['neutral', PencilLine], submitted: ['info', Hourglass], approved: ['warning', ShieldCheck], rejected: ['error', XCircle], issued: ['warning', Send], closed: ['neutral', ClipboardCheck], cancelled: ['neutral', Ban] }, 'poState', 'po-state');
export const AmendmentBadge = stateBadge<AmendmentState>({ submitted: ['info', Hourglass], approved: ['success', ShieldCheck], rejected: ['error', XCircle], withdrawn: ['neutral', Undo2] }, 'amendmentState', 'amendment-state');
export const ExceptionBadge = stateBadge<MatchExceptionState>({ pending: ['info', Hourglass], approved: ['success', ShieldCheck], rejected: ['error', XCircle] }, 'exceptionState', 'exception-state');
export const MatchBadge = stateBadge<MatchStatus>({ matched: ['success', BadgeCheck], exception_required: ['error', ShieldAlert], exception_pending: ['info', Hourglass], exception_approved: ['warning', ShieldCheck], removed: ['neutral', Undo2] }, 'matchStatus', 'match-status');

/** How far an order is received. */
export function ReceiptBadge({ state }: { state: 'none' | 'partial' | 'complete' }) {
  const { t } = useT();
  const dt = dynamicT(t);
  return (
    <Badge tone={state === 'complete' ? 'success' : state === 'partial' ? 'info' : 'neutral'} icon={state === 'none' ? CircleDashed : PackageCheck} data-testid="receipt-state" data-state={state}>
      {dt(`procurement:receipt.${state}`)}
    </Badge>
  );
}

/** "Committed — not an expense", in words beside the amount. */
export function CommittedLabel() {
  const { t } = useT();
  return <span className="text-xs text-muted">{t('procurement:committed.label')}</span>;
}

/** A quantity, exact (three places at most; trailing zeros dropped), grouped, with its unit; never split. */
export function Qty({ value, uom, className }: { value: string; uom: UnitOfMeasure; className?: string }) {
  const { t } = useT();
  const dt = dynamicT(t);
  return (
    <span className={cn('whitespace-nowrap', className)} data-testid="qty" data-qty={value}>
      <bdi dir="ltr" className="ltr-ref">
        {qtyDisplay(value)}
      </bdi>{' '}
      {dt(`procurement:uom.${uom}`)}
    </span>
  );
}

// ---- Wave 3 integration (Issue #35 §6) ----
/**
 * N1: an amount inside a running line ("2,400 bags × Rs 1,235.00") moves to the next line whole, so the line breaks
 * before "Rs", never after it. Only an amount wider than the whole line still wraps between "Rs" and its number
 * (E.8's shared `Amount`, S.1's WrapMoney rule, inside this box).
 */
export function InlineAmount({ value, className }: { value: ComponentProps<typeof WrapAmount>['value']; className?: string }) {
  return <WrapAmount value={value} className={cn('inline-block max-w-full', className)} />;
}

/**
 * N2: a "·" separator held to the item after it, so it never stands alone on a line: one unbreakable row (the dot,
 * then the item, which may still wrap inside its own box). A no-break space is not enough: a reference is an
 * inline-block, and a line may break before an inline-block whatever precedes it.
 */
export function SepItem({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-start gap-x-1">
      <span>· </span>
      <span className="min-w-0">{children}</span>
    </span>
  );
}
// ---- end Wave 3 integration ----

/** "2400.000" → "2,400"; "18.500" → "18.5" (Latin digits in both languages, as amounts are). */
export function qtyDisplay(value: string): string {
  const [whole = '0', frac = ''] = value.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const f = frac.replace(/0+$/, '');
  return f ? `${grouped}.${f}` : grouped;
}

/** "You may not decide this one" in words, never a silent missing button. */
export function BlockedNote({ reason, testId = 'proc-blocked' }: { reason: string | undefined; testId?: string }) {
  const { t } = useT();
  const dt = dynamicT(t);
  if (!reason) return null;
  return (
    <p className="flex items-start gap-1.5 text-sm text-muted" data-testid={testId} data-reason={reason}>
      <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
      {dt(`procurement:blocked.${reason}`)}
    </p>
  );
}

/** A record's history, oldest first, in the reader's language (amounts formatted; references kept whole). */
export function ProcHistory({ events, testId = 'proc-history' }: { events: ProcEvent[]; testId?: string }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const fmt = useSocietyFormat();
  const shown = (values: Record<string, string> = {}) => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, /^-?\d+\.\d{2}$/.test(v) ? fmt.money({ amount: v, currency: 'PKR' }).replace(/[\u00a0\u202f]/g, ' ') : v.replace(/[-\u2013]/g, (c) => c + '\u2060')]));
  if (!events.length) return <p className="text-sm text-muted">{t('procurement:history.none')}</p>;
  return (
    <ol className="relative space-y-3 border-s border-border ps-5" aria-label={t('procurement:history.title')} data-testid={testId}>
      {events.map((e, i) => (
        <li key={`${e.at}-${i}`} className="relative text-sm" data-action={e.action}>
          <span aria-hidden className="absolute -start-[1.6rem] top-1.5 size-2.5 rounded-pill bg-border-control" />
          <p className="text-text [overflow-wrap:anywhere]">
            <bdi className="font-medium">{e.byName ?? t('procurement:history.someone')}</bdi>
            {' · '}
            {dt(`procurement:history.${e.action}`, { defaultValue: e.action, ...shown(e.values) })}
          </p>
          {e.note ? (
            <p className="text-xs text-muted [overflow-wrap:anywhere]">
              <bdi>{e.note}</bdi>
            </p>
          ) : null}
          <p className="text-xs text-muted">
            <DateTime value={e.at} style="dateTime" />
          </p>
        </li>
      ))}
    </ol>
  );
}

/**
 * One logical create per press. A second press while the first is in flight, or after it succeeded (the screen is
 * moving on and the create key has been renewed), does nothing; a refusal releases it. Without it a fast double
 * press could make two records (two requests, or worse, two receipts that look like two deliveries).
 */
export function useOnce() {
  const busy = useRef(false);
  return {
    start: () => {
      if (busy.current) return false;
      busy.current = true;
      return true;
    },
    fail: () => {
      busy.current = false;
    },
  };
}

/** The project a list is for: every project the reader may see, or one (`?project=`). */
export function useProjectParam(): [string | null, (id: string | null) => void] {
  const [project, setProject] = useQueryParam('project');
  return [project ?? null, (id) => setProject(id)];
}

/** A plain statement of which entity and projects a list covers (E-37: set by administration). */
export function ScopeLine({ scope }: { scope: ProcScope }) {
  const { t } = useT();
  return (
    <p className="text-xs text-muted" data-testid="proc-scope" data-projects={scope.projects.map((p) => p.id).join(' ')}>
      {t('procurement:scope.projects', { projects: scope.projects.map((p) => p.name).join(' · ') || t('procurement:scope.none') })}
    </p>
  );
}

/** Whether the reader may open E.8's supplier and budget screens (links appear only then). */
export function useLinks() {
  const { allows } = useSession();
  return { suppliers: allows(SUP_TARGET), budgets: allows(EXP_TARGET) };
}

/** A single choice among quotes with no default (E-31: nothing is selected for the person). */
export function ChoiceList({ label, description, value, onChange, options, testId, error }: { label: string; description?: string; value: string | null; onChange: (id: string) => void; options: Array<{ id: string; label: ReactNode; hint?: ReactNode; isDisabled?: boolean }>; testId?: string; error?: string }) {
  return (
    <RadioGroup value={value} onChange={onChange} className="flex min-w-0 flex-col gap-2" data-testid={testId} isInvalid={!!error}>
      <Label className="text-sm font-medium text-text">{label}</Label>
      {description ? <p className="text-xs text-muted">{description}</p> : null}
      <div className="flex flex-col gap-2">
        {options.map((o) => (
          <Radio key={o.id} value={o.id} isDisabled={o.isDisabled} className="group flex cursor-default items-start gap-3 rounded-tile border border-border bg-panel p-3 text-sm text-text outline-none data-disabled:opacity-60 data-selected:border-primary" data-testid={`${testId}-${o.id}`}>
            <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-pill border-2 border-border-control bg-panel group-data-selected:border-primary group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-focus">
              <span className="size-2.5 rounded-pill bg-primary opacity-0 group-data-selected:opacity-100" />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="min-w-0 break-words">{o.label}</span>
              {o.hint ? <span className="text-xs text-muted">{o.hint}</span> : null}
            </span>
          </Radio>
        ))}
      </div>
      {error ? <p className="text-xs font-medium text-error">{error}</p> : null}
    </RadioGroup>
  );
}
