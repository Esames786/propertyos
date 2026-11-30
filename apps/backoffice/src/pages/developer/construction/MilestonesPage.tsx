import { ApiError, CONSTRUCTION_LIMITS as LIM, type ConstructionProjects, type DocumentCreated, type DocumentsList, type MilestoneFilter, type MilestoneRow, type MilestonesView, type MilestoneView, type PlanVersionView, type ReportView } from '@repo/contracts';
import { Button, Drawer, EmptyState, ErrorState, FilterPills, InlineAlert, isKeyReused, Link, NotFoundState, PageHeader, Panel, PlainTextArea, PlainTextField, UrlTabs, useApiQuery, useCan, useCreateKey, useQueryParam, useQueryParams, useT } from '@repo/ui';
import { BadgeCheck, FilePlus2, Flag, Paperclip, Send, Undo2, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FileTrigger } from 'react-aria-components';
import {
  BlockedNote,
  CON,
  ConNav,
  fieldKey,
  History,
  KEEP,
  LinkButton,
  Loading,
  MilestoneBadge,
  NoInstalmentNote,
  Pct,
  PlanBadge,
  PolicyBand,
  ProblemAlert,
  ProjectPicker,
  ProvisionalNotice,
  Ref,
  ReportBadge,
  SearchSelect,
  useAction,
  useConFormat,
  useFieldError,
  useMilestoneName,
  useProjectParam,
  WRAP,
} from './ckit';

/**
 * CON-002 Milestones: the versioned milestone plan and progress tracking of one project. Certified progress is
 * the only figure that counts; a reported figure is shown apart, to the people who work the project, until a
 * second person certifies it with its evidence document (E.13). `?record=` opens a milestone (`cms_`) or a
 * progress report (`cmc_`); `?filter=` narrows the milestones; `?tab=plan` opens the plan and its revisions.
 */
export default function MilestonesPage() {
  const { t } = useT();
  const [projectParam, setProject] = useProjectParam();
  const projects = useApiQuery<ConstructionProjects>({ method: 'GET', path: '/construction/projects' });
  const project = projectParam ?? projects.data?.projects[0]?.id;
  const q = useApiQuery<MilestonesView>(project ? { method: 'GET', path: `/construction/projects/${project}/milestones` } : null, { retry: false, ...KEEP });
  const header = <PageHeader title={t('construction:milestones.title')} description={t('construction:milestones.description')} />;
  if (projects.isError) return <ErrorState error={projects.error} onRetry={() => void projects.refetch()} />;
  if (q.isError) {
    return (
      <div className="@container space-y-5">
        {header}
        {q.error instanceof ApiError && q.error.problem.status === 404 ? <NotFoundState actions={<LinkButton href={CON.milestones()}>{t('construction:milestones.back')}</LinkButton>} /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      </div>
    );
  }
  const d = q.data;
  return (
    <div className="@container space-y-5" data-testid="con-milestones" data-project={d?.project.id}>
      {header}
      <ConNav current="milestones" project={project} />
      {!projects.data ? (
        <Loading lines={10} />
      ) : !projects.data.projects.length ? (
        <EmptyState title={t('construction:dashboard.noneTitle')} body={t('construction:dashboard.noneBody')} />
      ) : !d ? (
        <Loading lines={10} />
      ) : (
        <>
          <ProjectPicker projects={projects.data.projects} value={d.project.id} onChange={(id) => setProject(id)} />
          <Summary d={d} />
          <UrlTabs label={t('construction:milestones.tabsLabel')} items={[{ id: 'milestones', label: t('construction:milestones.tabs.milestones') }, { id: 'plan', label: t('construction:milestones.tabs.plan') }, { id: 'reports', label: t('construction:milestones.tabs.reports') }]}>
            {(tab) => (tab === 'plan' ? <PlanTab d={d} /> : tab === 'reports' ? <ReportsTab d={d} /> : <MilestonesTab d={d} />)}
          </UrlTabs>
          <PolicyBand policy={d.policy} compact />
          <RecordDrawers d={d} />
        </>
      )}
      <ProvisionalNotice screen="milestones" />
    </div>
  );
}

function Summary({ d }: { d: MilestonesView }) {
  const { t } = useT();
  const fmt = useConFormat();
  return (
    <p className="text-sm break-words text-text" data-testid="con-ms-summary" data-progress={d.progress}>
      {t('construction:milestones.summary', { project: d.project.name, percent: fmt.percent(d.progress), version: fmt.count(d.plan.current), date: fmt.date(d.completion) })}
    </p>
  );
}

// ---- milestones -------------------------------------------------------------------------------------------

const FILTERS: readonly MilestoneFilter[] = ['all', 'complete', 'in_progress', 'not_started', 'awaiting'];
const inFilter = (m: MilestoneRow, f: MilestoneFilter) => f === 'all' || (f === 'awaiting' ? m.open?.state === 'submitted' : m.state === f);

function MilestonesTab({ d }: { d: MilestonesView }) {
  const { t } = useT();
  const fmt = useConFormat();
  const name = useMilestoneName();
  const set = useQueryParams();
  const [raw] = useQueryParam('filter');
  const filter: MilestoneFilter = (FILTERS as readonly string[]).includes(raw ?? '') ? (raw as MilestoneFilter) : 'all';
  const filters = FILTERS.filter((f) => f !== 'awaiting' || d.full);
  const [reportFor, setReportFor] = useState<MilestoneRow | null>(null);
  const shown = d.milestones.filter((m) => inFilter(m, filter));
  return (
    <div className="mt-4 space-y-4">
      <FilterPills label={t('construction:milestones.filterLabel')} options={filters.map((f) => ({ id: f, label: t(`construction:milestones.filter.${f}`), count: d.milestones.filter((m) => inFilter(m, f)).length }))} value={filter} onChange={(f) => set({ filter: f === 'all' ? null : f })} testId="con-ms-filter" />
      {!shown.length ? (
        <p className="text-sm text-muted" data-testid="con-ms-none">
          {t('construction:milestones.noneFiltered')}
        </p>
      ) : (
        <ol className="grid grid-cols-1 gap-3 @3xl:grid-cols-2" aria-label={t('construction:milestones.listLabel')} data-testid="con-ms-list">
          {shown.map((m) => (
            <li key={m.id} className="flex min-w-0 flex-col gap-2 rounded-tile border border-border/70 bg-panel p-4 shadow-card" data-testid="con-ms-card" data-milestone={m.id} data-state={m.state} data-certified={m.certified}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="min-w-0 text-base font-semibold break-words text-text">
                  <Link href={CON.milestones({ project: d.project.id, record: m.id })} data-testid="con-ms-open">
                    {name(m.key)}
                  </Link>
                </h3>
                <MilestoneBadge state={m.state} />
              </div>
              <div aria-hidden className="h-2 overflow-hidden rounded-pill bg-primary-soft">
                <div className={m.state === 'complete' ? 'h-full rounded-pill bg-success' : 'h-full rounded-pill bg-primary'} style={{ width: `${Math.round(m.certified * 100)}%` }} />
              </div>
              <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm @md:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-xs text-muted">{t('construction:milestones.certified')}</dt>
                  <dd>
                    <Pct value={m.certified} className="font-semibold" />
                    {m.certifiedByName && (
                      <span className="block text-xs break-words text-muted">
                        {t('construction:milestones.certifiedBy', { name: m.certifiedByName, date: fmt.instant(m.certifiedAt!) })}
                      </span>
                    )}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-muted">{t('construction:milestones.planned')}</dt>
                  <dd>
                    {fmt.date(m.plannedDate)} · {t('construction:milestones.weightShort', { weight: fmt.count(m.weight) })}
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-muted">
                <Ref value={m.ref} />
              </p>
              {m.open && (
                <p className="rounded-control bg-sunken/60 p-2 text-sm break-words text-text" data-testid="con-open-report" data-state={m.open.state}>
                  <Link href={CON.milestones({ project: d.project.id, record: m.open.id })}>{t(`construction:milestones.open.${m.open.state}`, { percent: fmt.percent(m.open.progress) })}</Link>
                </p>
              )}
              {d.can.manage && m.certified < 1 && !m.open?.mine && (
                <div>
                  <Button className={WRAP} size="sm" variant="secondary" icon={FilePlus2} onPress={() => setReportFor(m)} data-testid="con-ms-report">
                    {t('construction:report.new')}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {reportFor && <NewReportDrawer d={d} m={reportFor} onClose={() => setReportFor(null)} />}
    </div>
  );
}

// ---- the plan ---------------------------------------------------------------------------------------------

function PlanTab({ d }: { d: MilestonesView }) {
  const { t } = useT();
  const fmt = useConFormat();
  const name = useMilestoneName();
  const [revise, setRevise] = useState(false);
  return (
    <div className="mt-4 space-y-5" data-testid="con-plan">
      <Panel headingLevel={2} title={t('construction:plan.currentTitle', { version: fmt.count(d.plan.current) })}>
        <ol className="space-y-2" data-testid="con-plan-lines">
          {d.milestones.map((m) => (
            <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 rounded-control border border-border/60 p-2 text-sm">
              <span className="min-w-0 font-medium break-words text-text">{name(m.key)}</span>
              <span className="text-muted">
                {t('construction:milestones.weightShort', { weight: fmt.count(m.weight) })} · {fmt.date(m.plannedDate)}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs break-words text-muted">{t('construction:plan.weightsNote')}</p>
        {d.can.manage && !d.plan.open && (
          <Button className={`${WRAP} mt-3`} variant="secondary" icon={Flag} onPress={() => setRevise(true)} data-testid="con-plan-revise">
            {t('construction:plan.revise')}
          </Button>
        )}
      </Panel>
      {d.plan.open && <OpenRevision d={d} v={d.plan.open} />}
      <Panel headingLevel={2} title={t('construction:plan.versionsTitle')}>
        <ol className="space-y-3" data-testid="con-plan-versions">
          {d.plan.versions.map((v) => (
            <li key={v.n} className="text-sm" data-testid="con-plan-version" data-n={v.n} data-state={v.state}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{t('construction:plan.version', { n: fmt.count(v.n) })}</span>
                <PlanBadge state={v.state} />
              </div>
              <p className="break-words text-muted">
                {v.seed ? t('construction:plan.seedLine', { date: fmt.instant(v.at) }) : t('construction:plan.byLine', { name: v.byName ?? '', date: fmt.instant(v.at) })}
                {v.decidedByName ? ` · ${t('construction:plan.decidedLine', { name: v.decidedByName, date: fmt.instant(v.decidedAt!) })}` : ''}
              </p>
              {!v.seed && (
                <p className="break-words text-text">
                  {v.reason === 'changed' ? t('construction:plan.reasonHidden') : <bdi>{v.reason}</bdi>}
                </p>
              )}
              {v.decisionNote && (
                <p className="text-xs break-words text-muted">
                  <bdi>{v.decisionNote}</bdi>
                </p>
              )}
            </li>
          ))}
        </ol>
      </Panel>
      {revise && <ReviseDrawer d={d} onClose={() => setRevise(false)} />}
    </div>
  );
}

function OpenRevision({ d, v }: { d: MilestonesView; v: PlanVersionView }) {
  const { t } = useT();
  const fmt = useConFormat();
  const name = useMilestoneName();
  const a = useAction<MilestonesView>();
  const [note, setNote] = useState('');
  const own = !!v.mine;
  const decide = (action: 'approve' | 'reject' | 'withdraw') =>
    a.run(`/construction/projects/${d.project.id}/plan/${v.n}/${action}`, { note }, t(`construction:plan.done.${action}`, { n: fmt.count(v.n) }));
  return (
    <Panel headingLevel={2} title={t('construction:plan.openTitle', { n: fmt.count(v.n) })}>
      <div className="space-y-3 text-sm" data-testid="con-plan-open" data-n={v.n}>
        <p className="break-words text-muted">{t('construction:plan.byLine', { name: v.byName ?? '', date: fmt.instant(v.at) })}</p>
        <p className="break-words text-text">
          <bdi>{v.reason}</bdi>
        </p>
        <ol className="space-y-1">
          {(v.lines ?? []).map((l) => {
            const cur = d.milestones.find((m) => m.id === l.milestoneId);
            const changed = !!cur && (cur.weight !== l.weight || cur.plannedDate !== l.plannedDate);
            return (
              <li key={l.milestoneId} className={changed ? 'rounded-control bg-warning-soft/50 p-1.5' : 'p-1.5'} data-changed={String(changed)}>
                <span className="font-medium">{name(l.key)}</span> · {t('construction:milestones.weightShort', { weight: fmt.count(l.weight) })} · {fmt.date(l.plannedDate)}
                {changed && cur && <span className="block text-xs text-muted">{t('construction:plan.was', { weight: fmt.count(cur.weight), date: fmt.date(cur.plannedDate) })}</span>}
              </li>
            );
          })}
        </ol>
        {d.can.certify && !own && (
          <>
            <PlainTextArea label={t('construction:plan.noteLabel')} description={t('construction:plan.noteHint')} value={note} onChange={setNote} optional errorKey={fieldKey(a.error, 'note')} testId="con-plan-note" />
            <div className="flex flex-wrap gap-2">
              <Button className={WRAP} variant="primary" icon={BadgeCheck} isDisabled={a.pending} onPress={() => void decide('approve')} data-testid="con-plan-approve">
                {t('construction:plan.approve')}
              </Button>
              <Button className={WRAP} variant="secondary" icon={XCircle} isDisabled={a.pending} onPress={() => void decide('reject')} data-testid="con-plan-reject">
                {t('construction:plan.reject')}
              </Button>
            </div>
          </>
        )}
        {d.can.certify && own && <BlockedNote reason="own_revision" />}
        {own && d.can.manage && (
          <Button className={WRAP} variant="quiet" icon={Undo2} isDisabled={a.pending} onPress={() => void decide('withdraw')} data-testid="con-plan-withdraw">
            {t('construction:plan.withdraw')}
          </Button>
        )}
        {!d.can.certify && !own && <p className="text-xs text-muted">{t('construction:plan.waiting')}</p>}
      </div>
    </Panel>
  );
}

function ReviseDrawer({ d, onClose }: { d: MilestonesView; onClose: () => void }) {
  const { t } = useT();
  const fmt = useConFormat();
  const name = useMilestoneName();
  const a = useAction<MilestonesView>();
  const [key, renewKey] = useCreateKey('con-plan');
  useEffect(() => {
    if (isKeyReused(a.error)) renewKey();
  }, [a.error, renewKey]);
  const [lines, setLines] = useState(d.milestones.map((m) => ({ milestoneId: m.id, key: m.key, weight: String(m.weight), plannedDate: m.plannedDate })));
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const sum = lines.reduce((s, l) => s + (Number(l.weight) || 0), 0);
  const weightsOk = lines.every((l) => /^\d+$/.test(l.weight) && Number(l.weight) >= 1 && Number(l.weight) <= 100) && sum === 100;
  const reasonOk = reason.trim().length >= LIM.reasonMin && reason.trim().length <= LIM.reasonMax;
  const fieldError = useFieldError(a.error);
  const save = async () => {
    setTried(true);
    if (!weightsOk || !reasonOk) return;
    const r = await a.run(`/construction/projects/${d.project.id}/plan`, { lines: lines.map((l) => ({ milestoneId: l.milestoneId, weight: Number(l.weight), plannedDate: l.plannedDate })), reason: reason.trim() }, t('construction:plan.done.submitted'), key);
    if (r) {
      renewKey();
      onClose();
    }
  };
  return (
    <Drawer isOpen onOpenChange={(o) => !o && onClose()} title={t('construction:plan.reviseTitle')} size="lg" testId="con-plan-drawer" footer={
      <div className="flex flex-wrap gap-2">
        <Button className={WRAP} variant="primary" icon={Send} isDisabled={a.pending} onPress={() => void save()} data-testid="con-plan-submit">
          {t('construction:plan.submit')}
        </Button>
        <Button className={WRAP} variant="quiet" onPress={onClose}>
          {t('construction:common.cancel')}
        </Button>
      </div>
    }>
      <div className="space-y-4">
        <p className="text-sm break-words text-muted">{t('construction:plan.reviseIntro')}</p>
        {lines.map((l, i) => (
          <fieldset key={l.milestoneId} className="grid min-w-0 grid-cols-1 gap-2 rounded-tile border border-border p-3 @md:grid-cols-2" data-testid="con-plan-line">
            <legend className="px-1 text-sm font-semibold">{name(l.key)}</legend>
            <PlainTextField label={t('construction:plan.weight')} inputMode="numeric" dir="ltr" value={l.weight} onChange={(v) => setLines(lines.map((x, j) => (j === i ? { ...x, weight: v } : x)))} errorKey={fieldKey(a.error, `lines.${i}.weight`) ?? (tried && !/^\d+$/.test(l.weight) ? 'construction:errors.weight' : undefined)} testId={`con-plan-weight-${i}`} />
            <div className="space-y-1">
              <label htmlFor={`con-plan-date-${i}`} className="block text-sm font-medium text-text">
                {t('construction:plan.plannedDate')}
              </label>
              <input id={`con-plan-date-${i}`} type="date" value={l.plannedDate} min="2020-01-01" max="2040-12-31" onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, plannedDate: e.currentTarget.value } : x)))} className="block min-h-11 w-full max-w-xs rounded-control border border-border-control bg-bg px-3 text-text" data-testid={`con-plan-date-${i}`} />
              {fieldError(`lines.${i}.plannedDate`) && <p className="text-xs font-medium text-error">{fieldError(`lines.${i}.plannedDate`)}</p>}
            </div>
          </fieldset>
        ))}
        <p className={sum === 100 ? 'text-sm text-muted' : 'text-sm font-medium text-error'} role="status" data-testid="con-plan-sum" data-sum={sum}>
          {t('construction:plan.sum', { sum: fmt.count(sum) })}
        </p>
        {(fieldError('lines') || (tried && !weightsOk)) && <p className="text-sm font-medium text-error">{fieldError('lines') ?? t('construction:errors.weightsSum')}</p>}
        <PlainTextArea label={t('construction:plan.reason')} description={t('construction:plan.reasonHint')} value={reason} onChange={setReason} errorKey={fieldKey(a.error, 'reason') ?? (tried && !reasonOk ? 'construction:errors.reasonLength' : undefined)} testId="con-plan-reason" />
        {a.error instanceof ApiError && a.error.problem.status === 409 && <ProblemAlert error={a.error} />}
      </div>
    </Drawer>
  );
}

// ---- reports ----------------------------------------------------------------------------------------------

function ReportsTab({ d }: { d: MilestonesView }) {
  const { t } = useT();
  const fmt = useConFormat();
  const name = useMilestoneName();
  if (!d.reports.length) return <p className="mt-4 text-sm text-muted">{d.full ? t('construction:report.noneFull') : t('construction:report.noneNarrow')}</p>;
  return (
    <ol className="mt-4 space-y-2" data-testid="con-reports">
      {d.reports.map((r) => (
        <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 rounded-tile border border-border/70 bg-panel p-3 text-sm" data-testid="con-report-row" data-report={r.id} data-state={r.state}>
          <div className="min-w-0 flex-1 basis-56 space-y-0.5">
            <Link href={r.href} className="font-medium break-words">
              {t('construction:report.rowTitle', { milestone: name(r.milestoneKey), percent: fmt.percent(r.progress) })}
            </Link>
            <p className="text-xs break-words text-muted">
              <Ref value={r.ref} /> · {t('construction:report.makerLine', { name: r.makerName, date: fmt.instant(r.at) })}
              {r.decidedByName ? ` · ${t('construction:report.decidedLine', { name: r.decidedByName })}` : ''}
            </p>
          </div>
          <ReportBadge state={r.state} />
        </li>
      ))}
    </ol>
  );
}

function RecordDrawers({ d }: { d: MilestonesView }) {
  const set = useQueryParams();
  const [record] = useQueryParam('record');
  const close = () => set({ record: null });
  if (record?.startsWith('cms_')) return <MilestoneDrawer id={record} d={d} onClose={close} />;
  if (record?.startsWith('cmc_')) return <ReportDrawer id={record} d={d} onClose={close} />;
  return null;
}

function MilestoneDrawer({ id, d, onClose }: { id: string; d: MilestonesView; onClose: () => void }) {
  const { t } = useT();
  const fmt = useConFormat();
  const name = useMilestoneName();
  const q = useApiQuery<MilestoneView>({ method: 'GET', path: `/construction/milestones/${id}` }, { retry: false });
  const [report, setReport] = useState(false);
  const m = q.data?.milestone;
  return (
    <Drawer isOpen onOpenChange={(o) => !o && onClose()} title={m ? name(m.key) : t('construction:milestones.drawerTitle')} subtitle={m ? <Ref value={m.ref} /> : undefined} testId="con-ms-drawer">
      {q.isError ? (
        q.error instanceof ApiError && q.error.problem.status === 404 ? <NotFoundState /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.data || !m ? (
        <Loading lines={6} />
      ) : (
        <div className="space-y-4 text-sm" data-testid="con-ms-detail" data-milestone={m.id}>
          <div className="flex flex-wrap items-center gap-2">
            <MilestoneBadge state={m.state} />
            <span>
              {t('construction:milestones.certified')}: <Pct value={m.certified} className="font-semibold" />
            </span>
          </div>
          <p className="break-words text-muted">{t('construction:milestones.drawerPlan', { weight: fmt.count(m.weight), date: fmt.date(m.plannedDate) })}</p>
          {q.data.can.report && !m.open?.mine && (
            <Button className={WRAP} variant="secondary" icon={FilePlus2} onPress={() => setReport(true)} data-testid="con-ms-drawer-report">
              {t('construction:report.new')}
            </Button>
          )}
          <section aria-labelledby="ms-reports">
            <h3 id="ms-reports" className="font-semibold">
              {t('construction:milestones.reportsTitle')}
            </h3>
            {q.data.reports.length ? (
              <ul className="mt-1 space-y-1">
                {q.data.reports.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2">
                    <Link href={r.href}>
                      <Ref value={r.ref} />
                    </Link>
                    <ReportBadge state={r.state} />
                    <Pct value={r.progress} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">{t('construction:milestones.noReports')}</p>
            )}
          </section>
          <section aria-labelledby="ms-plan">
            <h3 id="ms-plan" className="font-semibold">
              {t('construction:milestones.planTitle')}
            </h3>
            <ul className="mt-1 space-y-1">
              {q.data.plan.map((v) => (
                <li key={v.n} className="flex flex-wrap items-center gap-2">
                  {t('construction:plan.version', { n: fmt.count(v.n) })} <PlanBadge state={v.state} /> {t('construction:milestones.weightShort', { weight: fmt.count(v.weight) })} · {fmt.date(v.plannedDate)}
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="ms-history">
            <h3 id="ms-history" className="mb-2 font-semibold">
              {t('construction:history.title')}
            </h3>
            <History events={q.data.history} />
          </section>
        </div>
      )}
      {report && m && <NewReportDrawer d={d} m={m} onClose={() => setReport(false)} />}
    </Drawer>
  );
}

function NewReportDrawer({ d, m, onClose }: { d: MilestonesView; m: MilestoneRow; onClose: () => void }) {
  const { t } = useT();
  const fmt = useConFormat();
  const name = useMilestoneName();
  const set = useQueryParams();
  const a = useAction<ReportView>();
  const [key, renewKey] = useCreateKey('con-report');
  useEffect(() => {
    if (isKeyReused(a.error)) renewKey();
  }, [a.error, renewKey]);
  const [progress, setProgress] = useState('');
  const [note, setNote] = useState('');
  const [doc, setDoc] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const n = Number(progress);
  const progressKey = !/^\d+$/.test(progress) || n < 1 || n > 100 ? 'construction:errors.percent' : n <= Math.round(m.certified * 100) ? 'construction:errors.progressNotAbove' : undefined;
  const save = async () => {
    setTried(true);
    if (progressKey || note.length > LIM.noteMax) return;
    const r = await a.run(`/construction/milestones/${m.id}/reports`, { progress: n, note: note.trim(), ...(doc ? { evidenceDocumentId: doc } : {}) }, t('construction:report.done.drafted'), key);
    if (r) {
      renewKey();
      onClose();
      set({ record: r.id });
    }
  };
  return (
    <Drawer isOpen onOpenChange={(o) => !o && onClose()} title={t('construction:report.newTitle', { milestone: name(m.key) })} testId="con-report-new" footer={
      <div className="flex flex-wrap gap-2">
        <Button className={WRAP} variant="primary" isDisabled={a.pending} onPress={() => void save()} data-testid="con-report-save">
          {t('construction:report.saveDraft')}
        </Button>
        <Button className={WRAP} variant="quiet" onPress={onClose}>
          {t('construction:common.cancel')}
        </Button>
      </div>
    }>
      <div className="space-y-4">
        <p className="text-sm break-words text-muted">{t('construction:report.intro', { percent: fmt.percent(m.certified) })}</p>
        <PlainTextField label={t('construction:report.progress')} description={t('construction:report.progressHint')} inputMode="numeric" dir="ltr" value={progress} onChange={setProgress} errorKey={fieldKey(a.error, 'progress') ?? (tried ? progressKey : undefined)} testId="con-report-progress" />
        <PlainTextArea label={t('construction:report.note')} value={note} onChange={setNote} optional errorKey={fieldKey(a.error, 'note') ?? (tried && note.length > LIM.noteMax ? 'construction:errors.noteLength' : undefined)} testId="con-report-note" />
        <EvidencePicker projectId={d.project.id} value={doc} onChange={setDoc} errorKey={fieldKey(a.error, 'evidenceDocumentId')} optional />
        {a.error instanceof ApiError && a.error.problem.status === 409 && <ProblemAlert error={a.error} />}
      </div>
    </Drawer>
  );
}

/** Choose a document of the project (E.13) or upload a demo file to it (E.13's own upload, linked to the project). */
function EvidencePicker({ projectId, value, onChange, errorKey, optional = false }: { projectId: string; value: string | null; onChange: (id: string | null) => void; errorKey?: string; optional?: boolean }) {
  const { t } = useT();
  const can = useCan();
  const canView = can('document.view');
  const canUpload = can('document.upload');
  const docs = useApiQuery<DocumentsList>(canView ? { method: 'GET', path: '/documents', query: { record: projectId } } : null);
  const a = useAction<DocumentCreated>();
  const [key, renewKey] = useCreateKey('con-evidence');
  useEffect(() => {
    if (isKeyReused(a.error)) renewKey();
  }, [a.error, renewKey]);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<{ fileName: string; mimeType: string; sizeBytes: number; content: string } | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  if (!canView) return <InlineAlert tone="info">{t('construction:evidence.noDocuments')}</InlineAlert>;
  const read = (f: File) => {
    setFileProblem(null);
    if (!['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain'].includes(f.type)) return setFileProblem(t('construction:evidence.fileType'));
    if (f.size > 1_048_576) return setFileProblem(t('construction:evidence.fileSize'));
    const reader = new FileReader();
    reader.onload = () => setFile({ fileName: f.name, mimeType: f.type, sizeBytes: f.size, content: String(reader.result) });
    reader.readAsDataURL(f);
  };
  const upload = async () => {
    if (!file || title.trim().length < 3) return setFileProblem(t('construction:evidence.titleNeeded'));
    const r = await a.run('/documents', { recordId: projectId, title: title.trim(), kind: file.mimeType.startsWith('image/') ? 'photo' : 'other', ...file }, t('construction:evidence.uploaded'), key);
    if (r) {
      renewKey();
      await docs.refetch();
      onChange(r.id);
      setFile(null);
      setTitle('');
    }
  };
  return (
    <fieldset className="min-w-0 space-y-2 rounded-tile border border-border p-3" data-testid="con-evidence">
      <legend className="px-1 text-sm font-semibold">
        {t('construction:evidence.label')} {optional && <span className="font-normal text-muted">{t('construction:evidence.optionalForDraft')}</span>}
      </legend>
      <p className="text-xs break-words text-muted">{t('construction:evidence.hint')}</p>
      <SearchSelect
        label={t('construction:evidence.choose')}
        options={(docs.data?.items ?? []).map((x) => ({ id: x.id, label: x.title, hint: x.ref }))}
        value={value}
        onChange={(id) => onChange(id)}
        testId="con-evidence-select"
        {...(errorKey ? { errorText: t(errorKey as 'construction:errors.unknownDocument') } : {})}
      />
      {canUpload && (
        <div className="space-y-2 border-t border-border pt-2">
          <p className="text-sm font-medium">{t('construction:evidence.uploadTitle')}</p>
          <PlainTextField label={t('construction:evidence.docTitle')} value={title} onChange={setTitle} optional testId="con-evidence-title" />
          <div className="flex flex-wrap items-center gap-2">
            <FileTrigger acceptedFileTypes={['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain']} onSelect={(files) => files?.[0] && read(files[0])}>
              <Button className={WRAP} variant="secondary" size="sm" icon={Paperclip}>
                {t('construction:evidence.pick')}
              </Button>
            </FileTrigger>
            <Button className={WRAP} variant="secondary" size="sm" isDisabled={!file || a.pending} onPress={() => void upload()} data-testid="con-evidence-upload">
              {t('construction:evidence.upload')}
            </Button>
          </div>
          <p className="text-xs break-words text-muted" role="status" data-testid="con-evidence-file">
            {file ? t('construction:evidence.picked', { name: file.fileName }) : t('construction:evidence.demoOnly')}
          </p>
          {fileProblem && <p className="text-xs font-medium text-error">{fileProblem}</p>}
          {a.error ? <ProblemAlert error={a.error} /> : null}
        </div>
      )}
    </fieldset>
  );
}

function ReportDrawer({ id, d, onClose }: { id: string; d: MilestonesView; onClose: () => void }) {
  const { t } = useT();
  const fmt = useConFormat();
  const name = useMilestoneName();
  const q = useApiQuery<ReportView>({ method: 'GET', path: `/construction/reports/${id}` }, { retry: false });
  const a = useAction<ReportView>();
  const [note, setNote] = useState('');
  const [doc, setDoc] = useState<string | null>(null);
  const r = q.data;
  const act = async (action: 'evidence' | 'submit' | 'withdraw' | 'certify' | 'return', body: Record<string, unknown> = {}) => {
    const done = await a.run(`/construction/reports/${id}/${action}`, body, t(`construction:report.done.${action}`));
    if (done) {
      setNote('');
      void q.refetch();
    }
  };
  return (
    <Drawer isOpen onOpenChange={(o) => !o && onClose()} title={r ? t('construction:report.title', { milestone: name(r.milestone.key) }) : t('construction:report.titlePlain')} subtitle={r ? <Ref value={r.ref} /> : undefined} size="lg" testId="con-report-drawer">
      {q.isError ? (
        q.error instanceof ApiError && q.error.problem.status === 404 ? <NotFoundState /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !r ? (
        <Loading lines={8} />
      ) : (
        <div className="space-y-4 text-sm" data-testid="con-report-detail" data-report={r.id} data-state={r.state}>
          <div className="flex flex-wrap items-center gap-2">
            <ReportBadge state={r.state} />
            <span className="break-words">{t('construction:report.figures', { reported: fmt.percent(r.progress), previous: fmt.percent(r.previous) })}</span>
          </div>
          {r.state !== 'certified' && <p className="text-xs break-words text-muted">{t('construction:report.notCounted')}</p>}
          <dl className="grid grid-cols-1 gap-2 @md:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-xs text-muted">{t('construction:report.maker')}</dt>
              <dd className="break-words">
                <bdi>{r.makerName}</bdi> · {fmt.instant(r.submittedAt ?? r.createdAt)}
              </dd>
            </div>
            {r.decidedByName && (
              <div className="min-w-0">
                <dt className="text-xs text-muted">{t(r.state === 'certified' ? 'construction:report.certifiedBy' : 'construction:report.returnedBy')}</dt>
                <dd className="break-words">
                  <bdi>{r.decidedByName}</bdi> · {fmt.instant(r.decidedAt!)}
                </dd>
              </div>
            )}
            <div className="min-w-0 @md:col-span-2">
              <dt className="text-xs text-muted">{t('construction:evidence.label')}</dt>
              <dd className="break-words" data-testid="con-report-evidence" data-attached={String(r.evidence.attached)}>
                {r.evidence.document ? (
                  <Link href={r.evidence.document.href}>
                    <bdi>{r.evidence.document.title}</bdi> · <Ref value={r.evidence.document.ref} />
                  </Link>
                ) : r.evidence.attached ? (
                  t('construction:evidence.attachedHidden')
                ) : (
                  t('construction:evidence.none')
                )}
              </dd>
            </div>
            {r.note && (
              <div className="min-w-0 @md:col-span-2">
                <dt className="text-xs text-muted">{t('construction:report.note')}</dt>
                <dd className="break-words">
                  <bdi>{r.note}</bdi>
                </dd>
              </div>
            )}
            {r.decisionNote && (
              <div className="min-w-0 @md:col-span-2">
                <dt className="text-xs text-muted">{t('construction:report.decisionNote')}</dt>
                <dd className="break-words">
                  <bdi>{r.decisionNote}</bdi>
                </dd>
              </div>
            )}
          </dl>
          {(r.can.certify || r.can.return) && <NoInstalmentNote />}
          <BlockedNote reason={r.blocked} />
          {r.can.attach && (
            <div className="space-y-2">
              <EvidencePicker projectId={r.project.id} value={doc} onChange={setDoc} errorKey={fieldKey(a.error, 'documentId') ?? fieldKey(a.error, 'evidenceDocumentId')} />
              <Button className={WRAP} size="sm" variant="secondary" icon={Paperclip} isDisabled={!doc || a.pending} onPress={() => void act('evidence', { documentId: doc })} data-testid="con-report-attach">
                {t('construction:report.attach')}
              </Button>
            </div>
          )}
          {(r.can.certify || r.can.return || r.can.withdraw) && (
            <PlainTextArea label={t('construction:report.decisionLabel')} description={t('construction:report.decisionHint')} value={note} onChange={setNote} optional errorKey={fieldKey(a.error, 'note')} testId="con-report-decision-note" />
          )}
          <div className="flex flex-wrap gap-2">
            {r.can.submit && (
              <Button className={WRAP} variant="primary" icon={Send} isDisabled={a.pending} onPress={() => void act('submit')} data-testid="con-report-submit">
                {t('construction:report.submit')}
              </Button>
            )}
            {r.mine && !r.can.submit && (r.state === 'draft' || r.state === 'returned') && <p className="text-xs text-muted">{t('construction:report.needEvidence')}</p>}
            {r.can.certify && (
              <Button className={WRAP} variant="primary" icon={BadgeCheck} isDisabled={a.pending} onPress={() => void act('certify', { note })} data-testid="con-report-certify">
                {t('construction:report.certify')}
              </Button>
            )}
            {r.can.return && (
              <Button className={WRAP} variant="secondary" icon={Undo2} isDisabled={a.pending} onPress={() => void act('return', { note })} data-testid="con-report-return">
                {t('construction:report.return')}
              </Button>
            )}
            {r.can.withdraw && (
              <Button className={WRAP} variant="quiet" icon={XCircle} isDisabled={a.pending} onPress={() => void act('withdraw', { note })} data-testid="con-report-withdraw">
                {t('construction:report.withdraw')}
              </Button>
            )}
          </div>
          {a.error instanceof ApiError && a.error.problem.status !== 422 ? <ProblemAlert error={a.error} /> : null}
          <section aria-labelledby="report-history">
            <h3 id="report-history" className="mb-2 font-semibold">
              {t('construction:history.title')}
            </h3>
            <History events={r.history} testId="con-report-history" />
          </section>
          <p className="text-xs text-muted">
            <Link href={CON.milestones({ project: d.project.id, record: r.milestone.id })}>{t('construction:report.openMilestone', { milestone: name(r.milestone.key) })}</Link>
          </p>
        </div>
      )}
    </Drawer>
  );
}
