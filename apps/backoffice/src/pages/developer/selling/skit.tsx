import type { AccessTarget, HoldState, ReservationState } from '@repo/contracts';
import { Badge, cn, dynamicT, InlineAlert, Link, useSession, useT, type StatusTone } from '@repo/ui';
import { Ban, BadgeCheck, CircleDashed, Clock3, FileClock, Hourglass, Lock, LockOpen, ShieldAlert, Sprout, TimerOff, XCircle, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCrmFormat } from '../../crm/format';
import { unbroken } from '../../society/hr/hkit';
import { RefSegments } from '../workspace/wkit';

export { Loading, ProblemAlert, useSocietyFormat } from '../../society/kit';
export { LinkButton, SearchSelect, DateInput, useFieldError, unbroken, useProblemToast } from '../../society/hr/hkit';

/**
 * Gate E.4 (candidate): shared pieces of the hold and reservation screens (CRM-015…018). Every state is an icon and
 * words (never colour alone); no badge or line ever says paid, received (except the mandated "Proof received —
 * awaiting bank evidence"), confirmed or booked (owner decision E-12). Countdowns tick once a minute and are never
 * in a live region (no announcement spam); references and times are bidi-isolated.
 */
export const CRM_VIEW: AccessTarget = { module: 'crm', permission: 'lead.view' };

/** A button label that wraps (320 px with 200 % text, long Urdu labels). */
export const WRAP = 'max-w-full whitespace-normal text-center';
/** A list keeps what it showed while a filter or search changes. */
export const KEEP = { placeholderData: <T,>(previous: T | undefined) => previous };

const withQuery = (path: string, params: Record<string, string | undefined | null> = {}) => {
  const q = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1])).toString();
  return q ? `${path}?${q}` : path;
};

/** The unit a `?record=` names: a unit id, or a hold id (`hld_<unit>_<n>`, derived from the unit). */
export const unitOfRecord = (record: string | null | undefined): string | null => {
  if (!record) return null;
  if (record.startsWith('unt_')) return record;
  const m = /^hld_(.+)_\d+$/.exec(record);
  return m ? `unt_${m[1]}` : null;
};

export const SELL = {
  holds: (p: { state?: string; mine?: string; project?: string; q?: string; record?: string } = {}) => withQuery('/backoffice/crm/hold-list', p),
  holdDrawer: (p: { unit?: string; lead?: string } = {}) => withQuery('/backoffice/crm/hold-unit-drawer', p),
  reservations: (p: { state?: string; mine?: string; project?: string; q?: string } = {}) => withQuery('/backoffice/crm/reservation-list', p),
  reservation: (id: string) => withQuery('/backoffice/crm/reservation-workspace', { record: id }),
  unit: (id: string) => `/backoffice/inv/unit-quick-view?record=${id}`,
  lead: (id: string) => `/backoffice/crm/lead-360-workspace?record=${id}&tab=units`,
  project: (id: string) => `/backoffice/prj/project-360-workspace?record=${id}`,
};

/** The two E.4 screens one step from each other (GPT's quotations join this navigation later). */
export function SellingNav({ current }: { current: 'holds' | 'reservations' }) {
  const { t } = useT();
  const { allows } = useSession();
  if (!allows(CRM_VIEW)) return null;
  const items = [
    { id: 'holds' as const, href: SELL.holds() },
    { id: 'reservations' as const, href: SELL.reservations() },
  ];
  return (
    <nav aria-label={t('reservations:nav.label')} className="-mt-2 mb-1" data-testid="sell-nav" data-tour-id="sell-nav">
      <ul className="flex flex-wrap gap-1.5">
        {items.map((s) => (
          <li key={s.id}>
            <Link
              href={s.href}
              variant="plain"
              aria-current={s.id === current ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-9 items-center rounded-pill border px-3 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-focus',
                s.id === current ? 'border-primary bg-primary text-on-primary' : 'border-border bg-panel text-text hover:bg-raised',
              )}
              data-testid={`sell-nav-${s.id}`}
            >
              {t(`reservations:nav.${s.id}`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Every screen is PARTIAL in this wave: the notice says what waits and why. */
export function ProvisionalNotice({ screen }: { screen: 'holds' | 'reservations' }) {
  const { t } = useT();
  return (
    <InlineAlert tone="info" title={t('reservations:provisional.title')} data-testid="sell-provisional">
      <p className="break-words">{unbroken(t(`reservations:provisional.${screen}`))}</p>
      <p className="mt-1 text-xs break-words text-muted">{t('reservations:provisional.fictional')}</p>
    </InlineAlert>
  );
}

/** E-11's conservative defaults, said once on the hold screens. */
export function HoldPolicy({ hours }: { hours: number }) {
  const { t } = useT();
  return (
    <section aria-labelledby="sell-policy-title" className="rounded-tile border border-border/70 bg-sunken/60 p-3 text-sm" data-testid="sell-policy" data-tour-id="sell-policy">
      <h2 id="sell-policy-title" className="font-semibold text-text">
        {t('reservations:policy.title')}
      </h2>
      <ul className="mt-1.5 grid grid-cols-1 gap-1 text-muted @2xl:grid-cols-2">
        <li className="flex min-w-0 items-start gap-1.5">
          <Clock3 aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 break-words">{unbroken(t('reservations:policy.duration', { hours }))}</span>
        </li>
        <li className="flex min-w-0 items-start gap-1.5">
          <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 break-words">{unbroken(t('reservations:policy.one'))}</span>
        </li>
        <li className="flex min-w-0 items-start gap-1.5">
          <LockOpen aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 break-words">{unbroken(t('reservations:policy.release'))}</span>
        </li>
        <li className="flex min-w-0 items-start gap-1.5" data-testid="sell-policy-extension">
          <Ban aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 break-words">{unbroken(t('reservations:policy.extension'))}</span>
        </li>
      </ul>
    </section>
  );
}

/** E-12: the reservation's path, with the steps that do not exist yet said so in words. */
export function EvidenceSteps({ state }: { state: ReservationState | null }) {
  const { t } = useT();
  const reached = state === 'proof_received' ? 2 : state === 'reserved' ? 1 : 0;
  const steps = [1, 2, 3, 4] as const;
  return (
    <section aria-labelledby="sell-evidence-title" className="rounded-tile border border-warning/40 bg-warning-soft/40 p-3 text-sm text-text" data-testid="sell-evidence">
      <h2 id="sell-evidence-title" className="font-semibold">
        {t('reservations:evidence.title')}
      </h2>
      <p className="mt-1 break-words text-muted">{unbroken(t('reservations:evidence.body'))}</p>
      {state !== null && (
        <ol aria-label={t('reservations:evidence.stepsLabel')} className="mt-2 space-y-1">
          {steps.map((n) => {
            const later = n > 2;
            const current = n === reached;
            return (
              <li key={n} className="flex min-w-0 items-start gap-2" data-testid={`sell-step-${n}`} data-current={current} data-available={!later}>
                {later || n > reached ? <CircleDashed aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" /> : <BadgeCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />}
                <span className="min-w-0 break-words">
                  {unbroken(t(`reservations:evidence.step${n}`))}
                  {current && <span className="ms-1.5 font-semibold">({t('reservations:evidence.now')})</span>}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

const HOLD_BADGE: Record<HoldState, [StatusTone, LucideIcon]> = {
  active: ['warning', Hourglass],
  converted: ['info', Lock],
  expired: ['neutral', TimerOff],
  released: ['neutral', LockOpen],
  cancelled: ['neutral', ShieldAlert],
  seed: ['neutral', Sprout],
};

export function HoldBadge({ state, className }: { state: HoldState; className?: string }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const [tone, icon] = HOLD_BADGE[state];
  return (
    <Badge tone={tone} icon={icon} className={className} data-testid="hold-state" data-state={state}>
      {dt(`reservations:holdState.${state}`)}
    </Badge>
  );
}

const RESERVATION_BADGE: Record<ReservationState, [StatusTone, LucideIcon]> = {
  reserved: ['warning', Lock],
  proof_received: ['info', FileClock],
  expired: ['neutral', TimerOff],
  cancelled: ['neutral', XCircle],
};

export function ReservationBadge({ state, className }: { state: ReservationState; className?: string }) {
  const { t } = useT();
  const dt = dynamicT(t);
  const [tone, icon] = RESERVATION_BADGE[state];
  return (
    <Badge tone={tone} icon={icon} className={cn('max-w-full whitespace-normal text-start', className)} data-testid="reservation-state" data-state={state}>
      {dt(`reservations:state.${state}`)}
    </Badge>
  );
}

/** A reference that wraps only between its segments, never inside one (E.13's `RefSegments`, W2-D1). */
export function Ref({ value, className }: { value: string; className?: string }) {
  return <RefSegments value={value} className={cn('ltr-ref', className)} />;
}

/** The hold clock as the screen sees it: re-read once a minute (the server's own reading decides every action). */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

const NBSP = String.fromCharCode(0xa0);

export function useSellFormat() {
  const f = useCrmFormat();
  const { t } = useT();
  return {
    ...f,
    /** A date and time; the time stays whole with its AM/PM (Urdu uses Latin AM/PM; the S.2a lesson), the date may wrap. */
    when: (iso: string) => f.when(iso).replace(/\s+(AM|PM|am|pm)$/, `${NBSP}$1`),
    /** "47 h 12 min left" (whole minutes; under a minute reads "0 min"). */
    left: (until: string, now: number) => {
      const ms = Date.parse(until) - now;
      if (!(ms > 0)) return t('reservations:countdown.lapsed');
      const total = Math.floor(ms / 60_000);
      const h = Math.floor(total / 60);
      const m = total % 60;
      const time = h > 0 ? t('reservations:countdown.hm', { h: f.count(h), m: f.count(m) }) : t('reservations:countdown.m', { m: f.count(m) });
      return t('reservations:countdown.left', { time });
    },
  };
}

/**
 * An expiry and its countdown. The absolute time is the accessible text; the countdown ticks once a minute and is
 * not a live region (a screen reader reads it when it reaches it, nothing is announced on its own).
 */
export function Countdown({ until, now, testId = 'countdown', kind = 'expiresAt' }: { until: string; now: number; testId?: string; kind?: 'expiresAt' | 'deadline' }) {
  const f = useSellFormat();
  const slot = useSlot();
  const lapsed = Date.parse(until) <= now;
  const [before, after] = slot(`reservations:countdown.${lapsed ? 'expiredAt' : kind}`, 'when');
  return (
    <span className="inline-flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5" data-testid={testId} data-until={until} data-lapsed={lapsed}>
      <span className="min-w-0 break-words">
        {before}
        <bdi>{f.when(until)}</bdi>
        {after}
      </span>
      {!lapsed && (
        <span className="font-semibold whitespace-nowrap text-text" data-testid={`${testId}-left`}>
          {f.left(until, now)}
        </span>
      )}
    </span>
  );
}

const SLOT = '@@SLOT@@';

/**
 * A sentence and the value it names, in the sentence's own word order ("Expires {{when}}" in English, "{{when}} کو ختم
 * ہوگا" in Urdu): the value is rendered by the caller (a reference or a time, bidi-isolated) between the two parts.
 */
export function useSlot() {
  const { t } = useT();
  const dt = dynamicT(t);
  return (key: string, name: string, opts: Record<string, unknown> = {}): [string, string] => {
    const s = dt(key, { ...opts, [name]: SLOT });
    const i = s.indexOf(SLOT);
    return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + SLOT.length)];
  };
}

/** Who did something, per D-INT-05: a name the server gave, "you", or "a colleague". */
export function useWho() {
  const { t } = useT();
  return (name: string | undefined, mine: boolean) => (mine ? t('reservations:who.you') : (name ?? t('reservations:who.colleague')));
}

/** A blocked action in words (never a silent missing button). */
export function BlockedNote({ text, testId }: { text: string | undefined; testId: string }) {
  if (!text) return null;
  return (
    <p className="flex items-start gap-1.5 text-sm text-muted" data-testid={testId}>
      <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0 break-words">{unbroken(text)}</span>
    </p>
  );
}
