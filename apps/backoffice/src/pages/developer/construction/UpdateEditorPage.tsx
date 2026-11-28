import { ApiError, CONSTRUCTION_LIMITS as LIM, type ConstructionImageKey, type MilestoneKey, type UpdateOptions, type UpdateView } from '@repo/contracts';
import { Button, ErrorState, InlineAlert, isKeyReused, Link, NotFoundState, PageHeader, Panel, Photo, PlainCheckbox, PlainTextArea, PlainTextField, useApiQuery, useCreateKey, useNavigation, useQueryParam, useT } from '@repo/ui';
import { Save, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PhotoPicker } from '../../society/operations/okit';
import { CON, ConNav, fieldKey, LinkButton, Loading, PolicyBand, ProblemAlert, ProvisionalNotice, Ref, SearchSelect, UpdateBadge, useAction, useFieldError, useMilestoneName, WRAP } from './ckit';

/**
 * CON-004 New update: the construction update editor. A site engineer drafts an update for one project (all
 * its buyers, or one tower's), names the milestone it belongs to, writes the title and message buyers would
 * read, and adds up to four photos: fictional library images (no people, no real places) or demo uploads (the
 * prototype keeps only the name, size and description). It is saved as a draft or submitted for review by
 * someone else; nothing is published (E-21). `?record=<update>` reopens the author's own draft or returned
 * update; anyone else is shown it read-only with a link to its preview.
 */
interface Form {
  projectId: string | null;
  audience: 'project' | 'tower';
  towerId: string | null;
  milestoneKey: MilestoneKey | null;
  title: string;
  body: string;
  library: Array<{ imageKey: ConstructionImageKey; alt: string }>;
  uploads: Array<{ name: string; type: string; sizeBytes: number; alt: string }>;
}

const empty = (projectId: string | null): Form => ({ projectId, audience: 'project', towerId: null, milestoneKey: null, title: '', body: '', library: [], uploads: [] });

const fromView = (u: UpdateView): Form => ({
  projectId: u.project.id,
  audience: u.audience.kind,
  towerId: u.audience.kind === 'tower' ? u.audience.towerId : null,
  milestoneKey: u.milestoneKey,
  title: u.title ?? '',
  body: u.body ?? '',
  library: u.media.filter((m) => m.kind === 'library' && m.imageKey).map((m) => ({ imageKey: m.imageKey!, alt: m.alt })),
  uploads: u.media.filter((m) => m.kind === 'upload').map((m) => ({ name: m.name ?? '', type: 'image/jpeg', sizeBytes: m.sizeBytes ?? 0, alt: m.alt })),
});

export default function UpdateEditorPage() {
  const { t } = useT();
  const [record] = useQueryParam('record');
  const [projectParam] = useQueryParam('project');
  const options = useApiQuery<UpdateOptions>({ method: 'GET', path: '/construction/updates/options' }, { retry: false });
  const existing = useApiQuery<UpdateView>(record ? { method: 'GET', path: `/construction/updates/${record}` } : null, { retry: false });
  const header = <PageHeader title={record ? t('construction:editor.editTitle') : t('construction:editor.title')} description={t('construction:editor.description')} breadcrumbs={[{ label: t('construction:updates.title'), href: CON.updates() }, { label: record ? t('construction:editor.editTitle') : t('construction:editor.title') }]} />;
  const shell = (body: React.ReactNode) => (
    <div className="@container space-y-5" data-testid="con-editor">
      {header}
      <ConNav current="newUpdate" project={projectParam ?? undefined} />
      {body}
      <ProvisionalNotice screen="newUpdate" />
    </div>
  );
  // A reader who may not draft updates (construction.view only) is told so in words.
  if (options.isError) {
    if (options.error instanceof ApiError && options.error.problem.status === 403) return shell(<InlineAlert tone="info" data-testid="con-editor-readonly">{t('construction:editor.notMaker')}</InlineAlert>);
    return shell(<ErrorState error={options.error} onRetry={() => void options.refetch()} />);
  }
  if (record && existing.isError) return shell(existing.error instanceof ApiError && existing.error.problem.status === 404 ? <NotFoundState actions={<LinkButton href={CON.updates()}>{t('construction:updates.allProjects')}</LinkButton>} /> : <ErrorState error={existing.error} onRetry={() => void existing.refetch()} />);
  if (!options.data || (record && !existing.data)) return shell(<Loading lines={10} />);
  if (existing.data && !existing.data.can.edit) {
    const u = existing.data;
    return shell(
      <Panel headingLevel={2} title={t('construction:editor.notEditableTitle')}>
        <div className="space-y-2 text-sm" data-testid="con-editor-locked" data-state={u.state}>
          <div className="flex flex-wrap items-center gap-2">
            <UpdateBadge state={u.state} />
            <Ref value={u.ref} className="text-muted" />
          </div>
          <p className="break-words">{t('construction:editor.notEditable')}</p>
          <Link href={CON.preview(u.id)}>{t('construction:editor.openPreview')}</Link>
        </div>
      </Panel>,
    );
  }
  if (!options.data.projects.length) return shell(<InlineAlert tone="info">{t('construction:editor.noProjects')}</InlineAlert>);
  const start = existing.data ? fromView(existing.data) : empty(options.data.projects.some((p) => p.id === projectParam) ? projectParam : options.data.projects.length === 1 ? options.data.projects[0]!.id : null);
  return shell(<Editor options={options.data} start={start} existing={existing.data ?? null} />);
}

function Editor({ options, start, existing }: { options: UpdateOptions; start: Form; existing: UpdateView | null }) {
  const { t } = useT();
  const name = useMilestoneName();
  const { navigate } = useNavigation();
  const [f, setF] = useState<Form>(start);
  const [tried, setTried] = useState(false);
  const a = useAction<UpdateView>();
  const [key, renewKey] = useCreateKey('con-update');
  const fieldError = useFieldError(a.error);
  useEffect(() => {
    if (isKeyReused(a.error)) renewKey();
  }, [a.error, renewKey]);
  const project = options.projects.find((p) => p.id === f.projectId);
  const media = f.library.length + f.uploads.length;
  const problems = {
    projectId: !f.projectId ? 'forms:errors.required' : undefined,
    towerId: f.audience === 'tower' && !f.towerId ? 'forms:errors.required' : undefined,
    milestoneKey: !f.milestoneKey ? 'forms:errors.required' : undefined,
    title: f.title.trim().length < LIM.titleMin || f.title.trim().length > LIM.titleMax ? 'construction:errors.titleLength' : undefined,
    body: f.body.trim().length < LIM.bodyMin || f.body.trim().length > LIM.bodyMax ? 'construction:errors.bodyLength' : undefined,
    media: media > LIM.mediaMax ? 'construction:errors.mediaMax' : undefined,
    alt: [...f.library, ...f.uploads].some((m) => m.alt.trim().length < LIM.altMin || m.alt.trim().length > LIM.altMax) ? 'construction:errors.altLength' : undefined,
  };
  const show = (k: keyof typeof problems, server?: string) => fieldKey(a.error, server ?? k) ?? (tried ? problems[k] : undefined);
  const payload = () => ({
    projectId: f.projectId,
    audience: f.audience === 'tower' ? { kind: 'tower', towerId: f.towerId } : { kind: 'project' },
    milestoneKey: f.milestoneKey,
    title: f.title.trim(),
    body: f.body.trim(),
    media: [...f.library.map((m) => ({ kind: 'library', imageKey: m.imageKey, alt: m.alt.trim() })), ...f.uploads.map((m) => ({ kind: 'upload', name: m.name, sizeBytes: m.sizeBytes, alt: m.alt.trim() }))],
  });
  const save = async (submit: boolean) => {
    setTried(true);
    if (Object.values(problems).some(Boolean)) return;
    let r: UpdateView | null;
    if (existing) {
      r = await a.run(`/construction/updates/${existing.id}/edit`, payload(), t('construction:editor.done.edited'));
      if (r && submit) r = await a.run(`/construction/updates/${existing.id}/submit`, {}, t('construction:editor.done.submitted'));
    } else {
      r = await a.run('/construction/updates', { ...payload(), submit }, submit ? t('construction:editor.done.submitted') : t('construction:editor.done.drafted'), key);
    }
    if (r) {
      renewKey();
      navigate(CON.preview(r.id));
    }
  };
  const toggleImage = (imageKey: ConstructionImageKey, on: boolean) =>
    setF({ ...f, library: on ? [...f.library, { imageKey, alt: t(`construction:images.${imageKey}`) }] : f.library.filter((m) => m.imageKey !== imageKey) });
  return (
    <form
      className="space-y-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save(false);
      }}
      data-testid="con-editor-form"
    >
      {existing && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <UpdateBadge state={existing.state} /> <Ref value={existing.ref} className="text-muted" />
        </p>
      )}
      {existing?.decisionNote && existing.state === 'returned' && (
        <InlineAlert tone="warning" title={t('construction:editor.returnedTitle', { name: existing.decidedByName ?? '' })} data-testid="con-editor-returned">
          <bdi>{existing.decisionNote}</bdi>
        </InlineAlert>
      )}
      <Panel headingLevel={2} title={t('construction:editor.whereTitle')}>
        <div className="grid grid-cols-1 gap-4 @2xl:grid-cols-2">
          {existing || options.projects.length === 1 ? (
            <p className="text-sm" data-testid="con-editor-project-fixed">
              <span className="text-muted">{t('construction:project.label')}:</span> <bdi className="font-semibold">{existing?.project.name ?? options.projects[0]!.name}</bdi>
            </p>
          ) : (
            <SearchSelect label={t('construction:project.label')} options={options.projects.map((p) => ({ id: p.id, label: p.name, hint: p.city }))} value={f.projectId} onChange={(id) => setF({ ...f, projectId: id, towerId: null, milestoneKey: null })} testId="con-editor-project" {...(show('projectId') ? { errorText: t(show('projectId') as 'forms:errors.required') } : {})} />
          )}
          <SearchSelect
            label={t('construction:editor.milestone')}
            options={(project?.milestones ?? []).map((k) => ({ id: k, label: name(k) }))}
            value={f.milestoneKey}
            onChange={(id) => setF({ ...f, milestoneKey: id as MilestoneKey })}
            testId="con-editor-milestone"
            description={t('construction:editor.milestoneHint')}
            {...(show('milestoneKey') ? { errorText: t(show('milestoneKey') as 'forms:errors.required') } : {})}
          />
        </div>
        <fieldset className="mt-4 space-y-2" data-testid="con-editor-audience">
          <legend className="text-sm font-medium text-text">{t('construction:editor.audience')}</legend>
          <p className="text-xs break-words text-muted">{t('construction:editor.audienceHint')}</p>
          {(['project', 'tower'] as const).map((k) => (
            <label key={k} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="radio" name="con-audience" value={k} checked={f.audience === k} onChange={() => setF({ ...f, audience: k, towerId: k === 'project' ? null : f.towerId })} disabled={k === 'tower' && !project?.towers.length} className="size-4 accent-[var(--color-primary)]" data-testid={`con-editor-audience-${k}`} />
              {t(`construction:editor.audienceOption.${k}`)}
            </label>
          ))}
          {f.audience === 'tower' && project && (
            <div className="max-w-sm">
              <SearchSelect label={t('construction:editor.tower')} options={project.towers.map((tw) => ({ id: tw.id, label: t('construction:audience.towerName', { tower: tw.name }) }))} value={f.towerId} onChange={(id) => setF({ ...f, towerId: id })} testId="con-editor-tower" {...(show('towerId', 'audience.towerId') ? { errorText: t(show('towerId', 'audience.towerId') as 'forms:errors.required') } : {})} />
            </div>
          )}
        </fieldset>
      </Panel>
      <Panel headingLevel={2} title={t('construction:editor.textTitle')}>
        <div className="space-y-4">
          <PlainTextField label={t('construction:editor.titleLabel')} description={t('construction:editor.titleHint', { count: f.title.trim().length, max: LIM.titleMax })} value={f.title} onChange={(v) => setF({ ...f, title: v })} errorKey={show('title')} testId="con-editor-title" />
          <PlainTextArea label={t('construction:editor.bodyLabel')} description={t('construction:editor.bodyHint', { count: f.body.trim().length, max: LIM.bodyMax })} rows={5} value={f.body} onChange={(v) => setF({ ...f, body: v })} errorKey={show('body')} testId="con-editor-body" />
          <p className="text-xs break-words text-muted">{t('construction:editor.textNote')}</p>
        </div>
      </Panel>
      <Panel headingLevel={2} title={t('construction:editor.mediaTitle')}>
        <p className="mb-3 text-sm break-words text-muted">{t('construction:editor.mediaHint', { max: LIM.mediaMax })}</p>
        <ul className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @4xl:grid-cols-3" data-testid="con-editor-library">
          {options.images.map((k) => {
            const chosen = f.library.find((m) => m.imageKey === k);
            return (
              <li key={k} className="min-w-0 space-y-2 rounded-tile border border-border p-2" data-testid="con-editor-image" data-image={k} data-chosen={String(!!chosen)}>
                <Photo imageKey={k} sizes="(min-width: 1024px) 320px, 90vw" className="aspect-[16/9] rounded-control" decorative />
                <PlainCheckbox isSelected={!!chosen} onChange={(on) => toggleImage(k, on)} isDisabled={!chosen && media >= LIM.mediaMax} testId={`con-editor-image-${k}`}>
                  {t(`construction:images.${k}`)}
                </PlainCheckbox>
                {chosen && (
                  <PlainTextField
                    label={t('construction:editor.alt')}
                    description={t('construction:editor.altHint')}
                    value={chosen.alt}
                    onChange={(v) => setF({ ...f, library: f.library.map((m) => (m.imageKey === k ? { ...m, alt: v } : m)) })}
                    errorKey={tried && (chosen.alt.trim().length < LIM.altMin || chosen.alt.trim().length > LIM.altMax) ? 'construction:errors.altLength' : undefined}
                    testId={`con-editor-alt-${k}`}
                  />
                )}
              </li>
            );
          })}
        </ul>
        {/* okit's picker buttons do not wrap on their own: here they do (320 px with 200 % text). */}
        <div className="mt-4 [&_button]:max-w-full [&_button]:text-center [&_button]:whitespace-normal">
          <PhotoPicker files={f.uploads} onChange={(files) => setF({ ...f, uploads: files.slice(0, Math.max(0, LIM.mediaMax - f.library.length)) })} label={t('construction:editor.uploads')} max={Math.max(0, LIM.mediaMax - f.library.length)} testId="con-editor-uploads" />
          <p className="mt-1 text-xs break-words text-muted">{t('construction:editor.uploadsNote')}</p>
        </div>
        {(show('media') || show('alt') || fieldError('media')) && <p className="mt-2 text-sm font-medium text-error">{fieldError('media') ?? t((show('media') ?? show('alt')) as 'construction:errors.mediaMax')}</p>}
      </Panel>
      <PolicyBand policy={existing?.policy ?? { publication: { enabled: false, decision: 'E-21' }, instalments: { enabled: false, decision: 'E-20' } }} compact />
      {a.error instanceof ApiError && Object.keys(a.error.problem.errors ?? {}).length > 0 && <ProblemAlert error={a.error} />}
      <div className="flex flex-wrap gap-2">
        <Button className={WRAP} type="submit" variant="secondary" icon={Save} isDisabled={a.pending} data-testid="con-editor-save">
          {existing ? t('construction:editor.saveChanges') : t('construction:editor.saveDraft')}
        </Button>
        <Button className={WRAP} variant="primary" icon={Send} isDisabled={a.pending} onPress={() => void save(true)} data-testid="con-editor-submit">
          {t('construction:editor.saveSubmit')}
        </Button>
      </div>
    </form>
  );
}
