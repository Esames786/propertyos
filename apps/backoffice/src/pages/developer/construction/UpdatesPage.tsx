import { ApiError, UPDATE_STATES, type UpdatesList, type UpdateState, type UpdateSummary } from '@repo/contracts';
import { ErrorState, FilterPills, Link, NotFoundState, PageHeader, PlainTextField, useApiQuery, useQueryParam, useQueryParams, useT } from '@repo/ui';
import { PlusCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AudienceText, CON, ConNav, KEEP, LinkButton, Loading, PolicyBand, ProjectPicker, ProvisionalNotice, Ref, unbroken, UpdateBadge, useConFormat, useMilestoneName } from './ckit';

/**
 * CON-003 Construction update list: drafts, updates in review, approved for publication (never published,
 * E-21), returned and withdrawn, each shown apart with its own count (of what this reader may see only).
 * `?state=` shows one state (the dashboard's figures open it); `?project=` one project; `?q=` searches
 * references and titles. Drafts are their author's; a reader who only reads construction sees approved updates
 * and the tombstones of withdrawn ones. The management dashboard's site-report link (`?record=<project>`) is
 * read as the project.
 */
export default function UpdatesPage() {
  const { t } = useT();
  const [projectParam, setProject] = useQueryParam('project');
  const [legacy] = useQueryParam('record');
  const project = projectParam ?? (legacy?.startsWith('prj_') ? legacy : null);
  const [stateParam] = useQueryParam('state');
  const [qParam] = useQueryParam('q');
  const set = useQueryParams();
  const [term, setTerm] = useState(qParam ?? '');
  useEffect(() => {
    const id = setTimeout(() => {
      if ((qParam ?? '') !== term.trim()) set({ q: term.trim() || null });
    }, 300);
    return () => clearTimeout(id);
  }, [term, qParam, set]);
  const q = useApiQuery<UpdatesList>({ method: 'GET', path: '/construction/updates', query: { ...(project ? { project } : {}), ...(qParam ? { q: qParam } : {}) } }, { retry: false, ...KEEP });
  const header = (
    <PageHeader
      title={t('construction:updates.title')}
      description={t('construction:updates.description')}
      actions={
        q.data?.canCreate ? (
          <LinkButton variant="primary" icon={PlusCircle} href={CON.newUpdate(project ? { project } : {})} testId="con-updates-new">
            {t('construction:dashboard.newUpdate')}
          </LinkButton>
        ) : undefined
      }
    />
  );
  if (q.isError) {
    return (
      <div className="@container space-y-5">
        {header}
        {q.error instanceof ApiError && q.error.problem.status === 404 ? <NotFoundState actions={<LinkButton href={CON.updates()}>{t('construction:updates.allProjects')}</LinkButton>} /> : <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      </div>
    );
  }
  const d = q.data;
  const states = d?.states ?? [];
  const selected = (states as readonly string[]).includes(stateParam ?? '') ? (stateParam as UpdateState) : 'all';
  return (
    <div className="@container space-y-5" data-testid="con-updates" data-project={project ?? 'all'}>
      {header}
      <ConNav current="updates" project={project ?? undefined} />
      {!d ? (
        <Loading lines={10} />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <ProjectPicker projects={d.projects} value={project ?? undefined} onChange={(id) => setProject(id)} allowAll />
            <div className="w-full max-w-sm">
              <PlainTextField label={t('construction:updates.search')} value={term} onChange={setTerm} optional testId="con-updates-search" />
            </div>
          </div>
          <FilterPills
            label={t('construction:updates.stateLabel')}
            options={[{ id: 'all', label: t('construction:updates.state.all'), count: states.reduce((n, s) => n + (d.groups[s]?.length ?? 0), 0) }, ...states.map((s) => ({ id: s, label: t(`construction:updateState.${s}`), count: d.groups[s]?.length ?? 0 }))]}
            value={selected}
            onChange={(s) => set({ state: s === 'all' ? null : s })}
            testId="con-updates-filter"
          />
          {!d.full && <p className="text-sm break-words text-muted" data-testid="con-updates-narrow">{unbroken(t('construction:updates.narrow'))}</p>}
          {UPDATE_STATES.filter((s) => states.includes(s) && (selected === 'all' || selected === s)).map((s) => (
            <Group key={s} state={s} items={d.groups[s] ?? []} />
          ))}
          <PolicyBand policy={d.policy} compact />
        </>
      )}
      <ProvisionalNotice screen="updates" />
    </div>
  );
}

function Group({ state, items }: { state: UpdateState; items: UpdateSummary[] }) {
  const { t } = useT();
  const fmt = useConFormat();
  const name = useMilestoneName();
  const id = `con-group-${state}`;
  return (
    <section aria-labelledby={id} data-testid="con-updates-group" data-state={state} data-count={items.length}>
      <h2 id={id} className="mb-1 flex flex-wrap items-center gap-2 text-lg font-bold text-text">
        {t(`construction:updates.groups.${state}`)} <span className="text-sm font-normal text-muted">({fmt.count(items.length)})</span>
      </h2>
      <p className="mb-2 text-xs break-words text-muted">{unbroken(t(`construction:updates.groupHint.${state}`))}</p>
      {!items.length ? (
        <p className="text-sm text-muted">{t('construction:updates.empty')}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((u) => (
            <li key={u.id} className="flex flex-wrap items-start justify-between gap-2 rounded-tile border border-border/70 bg-panel p-3 shadow-card" data-testid="con-update-row" data-update={u.id} data-state={u.state}>
              <div className="min-w-0 flex-1 basis-56 space-y-0.5 text-sm">
                <p className="font-semibold break-words text-text">
                  <Link href={u.href} data-testid="con-update-open">
                    {u.title === null ? t('construction:updates.tombstone') : <bdi>{unbroken(u.title)}</bdi>}
                  </Link>
                </p>
                <p className="text-xs break-words text-muted">
                  <Ref value={u.ref} /> · <bdi>{u.projectName}</bdi> · {name(u.milestoneKey)} · <AudienceText audience={u.audience} />
                </p>
                <p className="text-xs break-words text-muted">
                  {t(`construction:updates.when.${u.state}`, { date: fmt.instant(u.at), name: u.authorName })}
                  {u.mediaCount ? ` · ${t('construction:updates.media', { count: u.mediaCount })}` : ''}
                </p>
              </div>
              <UpdateBadge state={u.state} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
