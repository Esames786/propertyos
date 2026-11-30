import type { ProjectMilestone } from '@repo/contracts';
import { imageScrimGradient, IMAGE_SCRIM } from '@repo/tokens';
import { ArrowRight, CheckCircle2, HardHat, KeyRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { HueChip } from '../data/IconTile';
import { ProgressRing } from '../charts/ProgressRing';
import { cn } from '../lib/cn';
import { useT } from '../lib/useT';
import { RevealItem, Stagger } from '../motion/Reveal';
import { DirectionalIcon } from '../primitives/DirectionalIcon';
import { Link } from '../primitives/Link';
import { Photo } from '../property/Photo';

/**
 * Gate E.10 (candidate): the buyer portal's construction page body (PORTAL-012), extracted additively from
 * `apps/customer-web/src/pages/portal/ConstructionPage.tsx` so the office's customer publication preview
 * (CON-005) renders exactly what verified buyers see, with the same markup, words and photos. The portal page
 * now renders this component; its output is unchanged (same elements, classes, test ids and texts), so every
 * PORTAL-012 test is unchanged. `MilestoneList` and `Section` moved here from the portal's `shared.tsx`, which
 * re-exports them under their old names.
 *
 * The page's header is the caller's (`header`): the portal shows its `PageHeader` (the page's h1); the office
 * preview shows the same words inside its preview frame, under its own h1.
 */

/** The formatting the portal page uses (the portal's `usePortalFormat` has these and more). */
export interface PortalConstructionFormat {
  percent: (ratio: number, digits?: number) => string;
  date: (calendarDate: string) => string;
  instant: (iso: string) => string;
}

/** Milestones as a compact list: name, state in words, a bar (the words carry the meaning). */
export function PortalMilestoneList({ milestones, fmt, dense = false }: { milestones: ProjectMilestone[]; fmt: Pick<PortalConstructionFormat, 'percent' | 'date'>; dense?: boolean }) {
  const { t } = useT();
  return (
    <ol className={cn('grid gap-3', !dense && 'sm:grid-cols-2')}>
      {milestones.map((m) => {
        const state = m.progress >= 1 ? 'done' : m.progress > 0 ? 'active' : 'upcoming';
        return (
          <li key={m.key} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-1.5 font-medium text-text">
                {state === 'done' ? <CheckCircle2 aria-hidden className="size-4 shrink-0 text-success" /> : <span aria-hidden className={cn('size-2.5 shrink-0 rounded-pill', state === 'active' ? 'bg-primary' : 'bg-border-control')} />}
                <span className="truncate">{t(`portal:construction.milestone.${m.key}`)}</span>
              </span>
              <span className={cn('shrink-0 text-xs', state === 'done' ? 'text-success' : 'text-muted')}>
                {state === 'active' ? t('portal:construction.milestoneState.active', { percent: fmt.percent(m.progress) }) : t(`portal:construction.milestoneState.${state}`)}
              </span>
            </div>
            <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-pill bg-primary-soft">
              <div className={cn('h-full rounded-pill', state === 'done' ? 'bg-success' : 'bg-primary')} style={{ width: `${Math.round(m.progress * 100)}%` }} />
            </div>
            {!dense && <p className="mt-1 text-xs text-muted">{t('portal:construction.target', { date: fmt.date(m.date) })}</p>}
          </li>
        );
      })}
    </ol>
  );
}

/** Section wrapper: a real h2 heading with optional link, tour anchor and test id. */
export function PortalSection({
  id,
  title,
  action,
  tourId,
  testId,
  className,
  children,
}: {
  id: string;
  title: string;
  action?: { label: string; href: string };
  tourId?: string;
  testId?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} data-tour-id={tourId} data-testid={testId} className={cn('min-w-0', className)}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <h2 id={id} className="text-lg font-bold tracking-tight text-text sm:text-xl">
          {title}
        </h2>
        {action && (
          <Link href={action.href} variant="plain" className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-primary data-hovered:underline">
            {action.label}
            <DirectionalIcon icon={ArrowRight} className="size-4" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export interface PortalConstructionUpdateView {
  id: string;
  at: string;
  title: ReactNode;
  body: ReactNode;
  imageKey?: string;
  milestone: ProjectMilestone['key'];
}

export interface PortalConstructionViewProps {
  data: { projectName: string; progress: number; milestones: ProjectMilestone[]; updates: PortalConstructionUpdateView[] };
  fmt: PortalConstructionFormat;
  /** The page header (the portal's PageHeader; the preview's framed copy). */
  header: ReactNode;
  /** The signed-in owner's tower and possession date (the portal only). */
  yourTower?: { tower: string; date: string };
  /** Element ids: the preview may sit on a page that has its own sections. */
  ids?: { overall: string; milestones: string; updates: string };
  testId?: string;
}

/** PORTAL-012's construction updates body: overall progress, milestones and the site-update timeline. */
export function PortalConstructionView({ data, fmt, header, yourTower, ids = { overall: 'overall-title', milestones: 'milestones-title', updates: 'updates-title' }, testId = 'portal-construction-page' }: PortalConstructionViewProps) {
  const { t } = useT();
  const latest = data.updates[0];
  return (
    <div className="space-y-8" data-testid={testId}>
      {header}

      <section aria-labelledby={ids.overall} className="relative isolate overflow-hidden rounded-card bg-text shadow-raised">
        {latest?.imageKey && <Photo imageKey={latest.imageKey} sizes="(min-width: 1024px) 1100px, 100vw" priority className="absolute inset-0 -z-10 size-full" labelPosition="top-end" />}
        <div className="flex min-h-[15rem] flex-col justify-end sm:min-h-[18rem]">
          <div className="flex flex-wrap items-end justify-between gap-5 px-5 pb-5 text-on-image sm:px-7 sm:pb-6" style={{ paddingTop: IMAGE_SCRIM.fade, background: imageScrimGradient() }}>
            <div className="min-w-0">
              <h2 id={ids.overall} className="text-sm font-semibold tracking-wide text-on-image uppercase">
                {t('portal:construction.overall')}
              </h2>
              <p className="mt-1 font-display text-figure leading-tight sm:text-figure-lg">
                <bdi>{data.projectName}</bdi>
              </p>
              {yourTower && (
                <p className="mt-2 flex max-w-xl items-start gap-2 text-sm text-on-image">
                  <KeyRound aria-hidden className="mt-0.5 size-4 shrink-0" />
                  {t('portal:construction.yourTower', yourTower)}
                </p>
              )}
            </div>
            <ProgressRing
              value={data.progress}
              size={104}
              stroke={9}
              color="#efe0bf"
              track="rgb(255 255 255 / 0.22)"
              label={t('portal:construction.progressLabel', { project: data.projectName, percent: fmt.percent(data.progress) })}
            >
              <span className="leading-none">
                <bdi dir="ltr" className="ltr-ref block text-2xl font-bold">
                  {fmt.percent(data.progress)}
                </bdi>
                <span className="text-mini text-on-image">{t('portal:home.construction.built')}</span>
              </span>
            </ProgressRing>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-6">
        <PortalSection id={ids.milestones} title={t('portal:construction.milestonesTitle')} className="lg:col-span-5">
          <div className="rounded-card border border-border/70 bg-panel p-4 shadow-card sm:p-5">
            <PortalMilestoneList milestones={data.milestones} fmt={fmt} dense={false} />
          </div>
        </PortalSection>
        <PortalSection id={ids.updates} title={t('portal:construction.updatesTitle')} className="lg:col-span-7" testId="construction-updates">
          <Stagger as="ol" className="relative space-y-4 before:absolute before:inset-y-2 before:start-[1.1875rem] before:w-px before:bg-border">
            {data.updates.map((u) => (
              <RevealItem as="li" key={u.id} className="relative flex gap-4">
                <span aria-hidden className="relative z-10 mt-1 grid size-10 shrink-0 place-items-center rounded-pill border-4 border-bg bg-tile-amber-soft text-tile-amber-ink">
                  <HardHat className="size-4" />
                </span>
                <article className="min-w-0 flex-1 overflow-hidden rounded-card border border-border/70 bg-panel shadow-card">
                  {u.imageKey && u !== latest && <Photo imageKey={u.imageKey} sizes="(min-width: 1024px) 560px, 90vw" className="aspect-[16/6]" decorative />}
                  <div className="p-4 sm:p-5">
                    <p className="text-xs text-muted">
                      <time dateTime={u.at}>{fmt.instant(u.at)}</time>
                    </p>
                    <h3 className="mt-0.5 text-base leading-snug font-bold text-text">{u.title}</h3>
                    <p className="mt-1.5 text-sm text-text">{u.body}</p>
                    <HueChip hue="amber" className="mt-3">
                      {t('portal:construction.milestoneTag', { milestone: t(`portal:construction.milestone.${u.milestone}`) })}
                    </HueChip>
                  </div>
                </article>
              </RevealItem>
            ))}
          </Stagger>
        </PortalSection>
      </div>
    </div>
  );
}
