import type { UnitDetail } from '@repo/contracts';
import { AmountStrip, Badge, Button, Drawer, ErrorState, KeyValueList, Link, Photo, SkeletonBlock, StatusLabel, useAnnounce, useApiMutation, useApiQuery, useSession, useT, useToast } from '@repo/ui';
import { Clock3, Lock, LockOpen, Wallet } from 'lucide-react';
import { useCrmFormat } from './format';

/** A reference kept whole and bidi-isolated inside a sentence (the `unbroken` pattern of S.2a, Gate E.0). */
const isolatedRef = (ref: string) => `⁨${ref.replace(/[-–]/g, (c) => `${c}⁠`)}⁩`;

/**
 * Wave 1 integration (Issue #25, INV-002 at 320 px / 200 % text): the title shows the unit reference whole (it never
 * breaks after a hyphen); the visible text is exactly the plain title, which stays the drawer's name.
 */
const REF = '\u0001';
function WholeRef({ text, ref_ }: { text: string; ref_: string }) {
  const [before, after = ''] = text.split(REF);
  return (
    <>
      {before}
      <bdi dir="ltr" className="whitespace-nowrap">{ref_}</bdi>
      {after}
    </>
  );
}
/** An amount that may break at the space after its currency (the formatter joins them with a no-break space). */
const breakable = (money: string) => money.replace(/[\u00a0\u202f]/g, ' ');

/**
 * Unit quick view (INV-002) opened from a lead (`?unit=…`): photo, location, size, price and the
 * illustrative payment plan, with a demo hold for this lead (48 hours, session only).
 */
export function UnitQuickView({ unitId, lead, onClose }: { unitId: string | null; lead: { id: string; ref: string; name: string }; onClose: () => void }) {
  const { t } = useT();
  const { can } = useSession();
  const f = useCrmFormat();
  const toast = useToast();
  const announce = useAnnounce();
  const unit = useApiQuery<UnitDetail>(unitId ? { method: 'GET', path: `/units/${unitId}` } : null);
  const act = useApiMutation<{ ok: boolean; until?: string }>();
  const u = unit.data;
  // Gate E.0 (Issue #23): only the person who placed the hold may release it; the server says so.
  const releasable = u?.hold?.source === 'live' && !!u.hold.releasable && u.hold.leadRef === lead.ref;

  const hold = async () => {
    if (!u) return;
    const res = await act.mutateAsync({ method: 'POST', path: `/units/${u.id}/hold`, body: { leadId: lead.id } });
    const msg = t('crm:unit.holdDone', { unit: u.ref, name: lead.name, until: f.when(res.until!) });
    toast.success(msg);
    announce(msg);
  };
  const release = async () => {
    if (!u) return;
    await act.mutateAsync({ method: 'POST', path: `/units/${u.id}/release` });
    const msg = t('crm:unit.released', { unit: u.ref });
    toast.success(msg);
    announce(msg);
  };

  const location = u ? (u.towerName ? t('crm:unit.tower', { tower: u.towerName, floor: u.floor ?? '' }) : t('crm:unit.block', { block: u.block ?? '' })) : '';

  return (
    <Drawer
      isOpen={!!unitId}
      onOpenChange={(open) => !open && onClose()}
      title={u ? t('crm:unit.title', { ref: u.ref }) : t('crm:lead.quickView')}
      heading={u ? <WholeRef text={t('crm:unit.title', { ref: REF })} ref_={u.ref} /> : undefined}
      subtitle={u ? t('crm:unit.subtitle', { project: u.projectName, location }) : undefined}
      testId="unit-quick-view"
      footer={
        u &&
        can('unit.hold') &&
        (releasable ? (
          <Button variant="secondary" icon={LockOpen} onPress={release} isPending={act.isPending} className="max-w-full whitespace-normal text-start" data-testid="unit-release">
            {t('crm:unit.release')}
          </Button>
        ) : (
          <Button variant="primary" icon={Lock} onPress={hold} isPending={act.isPending} isDisabled={u.status !== 'available'} className="max-w-full whitespace-normal text-start" data-testid="unit-hold">
            {t('crm:unit.hold', { name: lead.name })}
          </Button>
        ))
      }
    >
      {unit.isError ? (
        <ErrorState error={unit.error} onRetry={() => unit.refetch()} />
      ) : !u ? (
        <SkeletonBlock lines={6} />
      ) : (
        <div className="space-y-5">
          <Photo imageKey={u.imageKey} sizes="(min-width: 768px) 30rem, 100vw" className="aspect-[16/9] w-full rounded-card" />
          <div className="flex flex-wrap items-center gap-2">
            <StatusLabel kind="unit" status={u.status} />
            {u.hold?.source === 'live' && (
              <Badge tone="warning" icon={Clock3} data-testid="unit-hold-badge">
                {u.hold.leadRef ? t('crm:unit.heldFor', { lead: isolatedRef(u.hold.leadRef), until: f.when(u.hold.until) }) : t('crm:unit.heldUntil', { until: f.when(u.hold.until) })}
              </Badge>
            )}
          </div>
          {/* ---- Gate E.4 (candidate): the unit's hold details, history and reservation (CRM-016 over CRM-015). ---- */}
          {u.hold?.source === 'live' && (
            <Link href={`/backoffice/crm/hold-list?record=${u.id}`} className="inline-flex text-sm" data-testid="unit-hold-details">
              {t('reservations:links.holdDetails')}
            </Link>
          )}
          {/* ---- end Gate E.4 ---- */}
          <KeyValueList
            className="@container"
            items={[
              { label: t('crm:unit.type'), value: t(`crm:types.${u.type}`) },
              { label: t('crm:unit.area'), value: <bdi dir="ltr" className="ltr-ref">{f.area(u.areaSqft)}</bdi> },
              { label: t('crm:unit.price'), value: <bdi dir="ltr" className="ltr-ref font-semibold">{f.moneyExact(u.price)}</bdi> },
            ]}
          />
          <section aria-labelledby="unit-plan" className="space-y-2">
            <h3 id="unit-plan" className="text-sm font-semibold text-text">
              {t('crm:unit.plan')}
            </h3>
            <AmountStrip
              tone="primary"
              icon={Wallet}
              label={t('crm:unit.downPayment', { percent: u.plan.downPaymentPercent })}
              amount={<bdi dir="ltr" className="ltr-ref">{breakable(f.moneyExact(u.plan.downPayment))}</bdi>}
              wrap
            />
            <AmountStrip
              tone="neutral"
              icon={Clock3}
              label={t('crm:unit.installments', { count: u.plan.installments })}
              amount={<bdi dir="ltr" className="ltr-ref">{breakable(f.moneyExact(u.plan.perInstallment))}</bdi>}
              wrap
            />
          </section>
          <p className="rounded-control bg-sunken p-3 text-sm text-muted">{t('crm:unit.holdNote')}</p>
        </div>
      )}
    </Drawer>
  );
}
