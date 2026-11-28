import { ApiError, type PublicationPreview, type UpdateView } from '@repo/contracts';
import { Button, ErrorState, InlineAlert, Link, NotFoundState, PageHeader, Panel, PlainTextArea, PortalConstructionView, useApiQuery, useQueryParam, useT } from '@repo/ui';
import { BadgeCheck, Ban, Globe2, PencilLine, Send, Undo2, Users } from 'lucide-react';
import { useState } from 'react';
import { AudienceText, BlockedNote, CON, ConNav, fieldKey, History, LinkButton, Loading, PolicyBand, ProblemAlert, ProvisionalNotice, Ref, unbroken, UpdateBadge, useAction, useConFormat, useMilestoneName, WRAP } from './ckit';

/**
 * CON-005 Customer publication preview, the update's record page (`?record=<update>`): exactly what verified
 * buyers would see on PORTAL-012 (the same component, words and photo), the audience as rules and a count
 * (never a buyer list), and the review: approve for publication or return (someone other than the author),
 * withdraw (leaving a tombstone). "Publish to buyers" is withheld and says why: owner decision E-21 is pending,
 * the server refuses it, and nothing reaches the buyer portal.
 */
export default function PreviewPage() {
  const { t } = useT();
  const [record] = useQueryParam('record');
  const q = useApiQuery<PublicationPreview>(record ? { method: 'GET', path: `/construction/updates/${record}/preview` } : null, { retry: false });
  const header = (title: string, badge?: React.ReactNode, ref?: string) => (
    <PageHeader
      title={title}
      badge={badge}
      breadcrumbs={[{ label: t('construction:updates.title'), href: CON.updates() }, { label: t('construction:preview.title') }]}
      {...(ref ? { description: <Ref value={ref} /> } : { description: t('construction:preview.description') })}
    />
  );
  if (!record) {
    return (
      <div className="@container space-y-5" data-testid="con-preview-choose">
        {header(t('construction:preview.title'))}
        <ConNav current={null} />
        <p className="text-sm break-words text-text">{t('construction:preview.choose')}</p>
        <LinkButton variant="primary" href={CON.updates()}>
          {t('construction:preview.openList')}
        </LinkButton>
        <ProvisionalNotice screen="preview" />
      </div>
    );
  }
  if (q.isError) {
    return (
      <div className="@container space-y-5">
        {q.error instanceof ApiError && q.error.problem.status === 404 ? <NotFoundState headingLevel={1} actions={<LinkButton href={CON.updates()}>{t('construction:preview.openList')}</LinkButton>} /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      </div>
    );
  }
  if (!q.data) return <Loading lines={12} />;
  const p = q.data;
  const u = p.update;
  return (
    <div className="@container space-y-5" data-testid="con-preview" data-update={u.id} data-state={u.state}>
      {header(unbroken(u.title ?? t('construction:updates.tombstone')), <UpdateBadge state={u.state} />, u.ref)}
      <ConNav current={null} project={u.project.id} />
      <Review p={p} onDone={() => void q.refetch()} />
      {/* The buyer frame takes the whole width: the portal's layout follows the window's width, so a narrower
          column would squeeze it into something buyers never see. */}
      <BuyerFrame p={p} />
      <div className="grid grid-cols-1 items-start gap-5 @4xl:grid-cols-2">
        <Audience p={p} />
        <Details u={u} />
      </div>
      <PolicyBand policy={p.policy} />
      <ProvisionalNotice screen="preview" />
    </div>
  );
}

/** The approval, withdrawal and the withheld publication, each said in words. */
function Review({ p, onDone }: { p: PublicationPreview; onDone: () => void }) {
  const { t } = useT();
  const u = p.update;
  const a = useAction<UpdateView>();
  const [note, setNote] = useState('');
  const act = async (action: 'submit' | 'approve' | 'return' | 'withdraw') => {
    const r = await a.run(`/construction/updates/${u.id}/${action}`, action === 'submit' ? {} : { note: note.trim() }, t(`construction:preview.done.${action}`));
    if (r) {
      setNote('');
      onDone();
    }
  };
  const decides = u.can.approve || u.can.return || u.can.withdraw;
  return (
    <Panel headingLevel={2} title={t('construction:preview.reviewTitle')}>
      <div className="space-y-3 text-sm" data-testid="con-review">
        <p className="break-words text-text">{unbroken(t(`construction:preview.stateLine.${u.state}`))}</p>
        <BlockedNote reason={u.blocked} />
        {decides && <PlainTextArea label={t('construction:preview.noteLabel')} description={t('construction:preview.noteHint')} value={note} onChange={setNote} optional errorKey={fieldKey(a.error, 'note')} testId="con-review-note" />}
        <div className="flex flex-wrap gap-2">
          {u.can.edit && (
            <LinkButton icon={PencilLine} href={CON.newUpdate({ record: u.id })} testId="con-review-edit">
              {t('construction:preview.edit')}
            </LinkButton>
          )}
          {u.can.submit && (
            <Button className={WRAP} variant="primary" icon={Send} isDisabled={a.pending} onPress={() => void act('submit')} data-testid="con-review-submit">
              {t('construction:preview.submit')}
            </Button>
          )}
          {u.can.approve && (
            <Button className={WRAP} variant="primary" icon={BadgeCheck} isDisabled={a.pending} onPress={() => void act('approve')} data-testid="con-review-approve">
              {t('construction:preview.approve')}
            </Button>
          )}
          {u.can.return && (
            <Button className={WRAP} variant="secondary" icon={Undo2} isDisabled={a.pending} onPress={() => void act('return')} data-testid="con-review-return">
              {t('construction:preview.return')}
            </Button>
          )}
          {u.can.withdraw && (
            <Button className={WRAP} variant="quiet" icon={Ban} isDisabled={a.pending} onPress={() => void act('withdraw')} data-testid="con-review-withdraw">
              {t('construction:preview.withdraw')}
            </Button>
          )}
        </div>
        <div className="space-y-1 rounded-tile border border-dashed border-border-control p-3" data-testid="con-publish-withheld" data-decision={p.policy.publication.decision}>
          <Button className={WRAP} variant="secondary" icon={Globe2} isDisabled aria-describedby="con-publish-why" data-testid="con-publish">
            {t('construction:preview.publish')}
          </Button>
          <p id="con-publish-why" className="text-sm font-medium break-words text-text">
            {unbroken(t('construction:preview.publishWithheld'))}
          </p>
          <p className="text-xs break-words text-muted">{unbroken(t('construction:preview.publishWithheldDetail'))}</p>
        </div>
        {a.error ? <ProblemAlert error={a.error} /> : null}
      </div>
    </Panel>
  );
}

/** What verified buyers would see on PORTAL-012: the buyer portal's own component, framed and labelled. */
function BuyerFrame({ p }: { p: PublicationPreview }) {
  const { t } = useT();
  const fmt = useConFormat();
  const b = p.buyerView;
  return (
    <section aria-labelledby="con-buyer-title" className="rounded-card border-2 border-dashed border-border-control p-3 sm:p-4" data-testid="con-buyer-frame">
      <h2 id="con-buyer-title" className="text-sm font-semibold tracking-wide text-muted uppercase">
        {t('construction:preview.frameTitle')}
      </h2>
      <p className="mb-4 text-xs break-words text-muted">{unbroken(t('construction:preview.frameNote'))}</p>
      {b.updates.length ? (
        <PortalConstructionView
          testId="con-buyer-view"
          ids={{ overall: 'con-buyer-overall', milestones: 'con-buyer-milestones', updates: 'con-buyer-updates' }}
          fmt={fmt}
          header={
            <div className="space-y-1">
              {/* The portal's own title runs off a 320 px screen at 200 % text (F-E10-01); this copy may wrap. */}
              <p className="text-figure-xs leading-tight font-bold tracking-tight break-words hyphens-auto text-text">
                {t('portal:construction.title')}
              </p>
              <p className="text-sm text-muted md:text-base">{t('portal:construction.description', { project: b.projectName, date: fmt.monthYear(b.completion) })}</p>
            </div>
          }
          data={{ projectName: b.projectName, progress: b.progress, milestones: b.milestones, updates: b.updates.map((x) => ({ ...x, title: <bdi>{unbroken(x.title)}</bdi>, body: <bdi>{unbroken(x.body)}</bdi> })) }}
        />
      ) : (
        <p className="text-sm break-words text-muted" data-testid="con-buyer-none">
          {t('construction:preview.nothingShown')}
        </p>
      )}
      {(p.notShown.libraryPhotos > 0 || p.notShown.uploads > 0) && (
        <InlineAlert tone="info" className="mt-4" data-testid="con-not-shown">
          {unbroken(t('construction:preview.notShown', { photos: p.notShown.libraryPhotos, uploads: p.notShown.uploads }))}
        </InlineAlert>
      )}
    </section>
  );
}

function Audience({ p }: { p: PublicationPreview }) {
  const { t } = useT();
  const fmt = useConFormat();
  return (
    <Panel headingLevel={2} title={t('construction:preview.audienceTitle')}>
      <div className="space-y-3 text-sm" data-testid="con-audience-panel" data-count={p.audience.count}>
        <p className="flex items-start gap-2 break-words">
          <Users aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
          <span>
            <span className="font-semibold">{t('construction:preview.audienceCount', { count: p.audience.count, n: fmt.count(p.audience.count) })}</span> · <AudienceText audience={p.audience.scope} />
          </span>
        </p>
        <ul className="list-disc space-y-1 ps-5" data-testid="con-audience-rules">
          {p.audience.rules.map((r) => (
            <li key={r} className="break-words" data-rule={r}>
              {t(`construction:audienceRule.${r}`)}
            </li>
          ))}
        </ul>
        <p className="text-xs break-words text-muted">{unbroken(t('construction:preview.audienceSource'))}</p>
        <p className="text-xs break-words text-muted">{t('construction:preview.noList')}</p>
      </div>
    </Panel>
  );
}

function Details({ u }: { u: UpdateView }) {
  const { t } = useT();
  const fmt = useConFormat();
  const name = useMilestoneName();
  return (
    <Panel headingLevel={2} title={t('construction:preview.detailsTitle')}>
      <div className="space-y-3 text-sm" data-testid="con-preview-details">
        <dl className="space-y-1">
          <div>
            <dt className="text-xs text-muted">{t('construction:project.label')}</dt>
            <dd>
              <Link href={CON.dashboard({ project: u.project.id })}>
                <bdi>{u.project.name}</bdi>
              </Link>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t('construction:editor.milestone')}</dt>
            <dd>
              <Link href={CON.milestones({ project: u.project.id })}>{name(u.milestoneKey)}</Link>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t('construction:preview.author')}</dt>
            <dd className="break-words">
              <bdi>{u.authorName}</bdi> · {fmt.instant(u.createdAt)}
            </dd>
          </div>
          {u.decidedByName && (
            <div>
              <dt className="text-xs text-muted">{t(u.approvedAt ? 'construction:preview.approvedBy' : 'construction:preview.returnedBy')}</dt>
              <dd className="break-words">
                <bdi>{u.decidedByName}</bdi> · {fmt.instant(u.decidedAt!)}
              </dd>
            </div>
          )}
          {u.withdrawn && (
            <div data-testid="con-preview-withdrawn">
              <dt className="text-xs text-muted">{t('construction:preview.withdrawnBy')}</dt>
              <dd className="break-words">
                <bdi>{u.withdrawn.byName}</bdi> · {fmt.instant(u.withdrawn.at)}
                {u.withdrawn.reason && (
                  <span className="block text-xs text-muted">
                    <bdi>{u.withdrawn.reason}</bdi>
                  </span>
                )}
              </dd>
            </div>
          )}
          {u.decisionNote && (
            <div>
              <dt className="text-xs text-muted">{t('construction:report.decisionNote')}</dt>
              <dd className="break-words">
                <bdi>{u.decisionNote}</bdi>
              </dd>
            </div>
          )}
        </dl>
        <Link href={CON.media({ project: u.project.id })}>{t('construction:preview.openMedia')}</Link>
        {u.versions.length > 0 && (
          <section aria-labelledby="con-versions">
            <h3 id="con-versions" className="font-semibold">
              {t('construction:preview.versionsTitle')}
            </h3>
            <ol className="mt-1 space-y-1 text-xs" data-testid="con-update-versions">
              {u.versions.map((v) => (
                <li key={v.n} className="break-words">
                  {t('construction:plan.version', { n: fmt.count(v.n) })} · <bdi>{v.byName}</bdi> · {fmt.instant(v.at)} · {t(`construction:preview.versionReason.${v.reason === 'first_draft' ? 'first_draft' : 'edited'}`)}
                  {v.title && (
                    <span className="block text-muted">
                      <bdi>{v.title}</bdi>
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}
        <section aria-labelledby="con-update-history">
          <h3 id="con-update-history" className="mb-2 font-semibold">
            {t('construction:history.title')}
          </h3>
          <History events={u.history} testId="con-update-history" />
        </section>
      </div>
    </Panel>
  );
}
