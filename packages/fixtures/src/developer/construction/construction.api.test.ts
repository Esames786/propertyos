import { PERMISSION_MODULE, PERMISSIONS, type ConstructionDashboard, type ConstructionProjects, type MediaTimeline, type MilestonesView, type Permission, type ProjectConstructionOverview, type PublicationPreview, type ReportView, type UpdatesList, type UpdateView } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { datasetFor } from '../../datasets';
import { ALL_PERSONAS, findPersona } from '../../people';
import { compareProjection } from '../../projection.testkit';
import { holdingsOf, publicationAudience } from './audience';
import { BOTH_HATS, conWorld, HEIGHTS_VIEWER, minus, NO_DOCS_CERTIFIER, projectsOnly, refusal, refusedUnchanged, SECOND_MAKER, uploadEvidence, type ConWorld } from './con-test-kit';
import { seedConstruction } from './state';

/**
 * Gate E.10 API tests (plan §4.2–4.7 negatives and the owner's Wave 3 rules): project scope with no oracle,
 * progress from certified milestones only, certification evidence and maker ≠ checker, the fail-closed owner
 * decisions E-20 and E-21, bound idempotency and the narrow-vs-full projection. Every refusal is checked to
 * leave the whole store byte-identical.
 */
const E10: Permission[] = ['construction.manage', 'construction.certify', 'construction.publication.approve'];
const HOLDERS = ['lsp_site_engineer', 'lsp_certifying_engineer', 'lsp_comms_reviewer'];
const ADEEL = 'lsp_site_engineer';
const RABIA = 'lsp_certifying_engineer';
const KAMIL = 'lsp_comms_reviewer';
const NADIA = 'manager';
const LAND_DRAFT = 'cmc_lsp_0001';
const IN_REVIEW = 'cup_lsp_0001';
const RETURNED = 'cup_lsp_0002';
const DRAFT_UPDATE = 'cup_lsp_0003';

/** Adeel attaches a demo evidence document to his land report and submits it. */
async function submittedLand(w: ConWorld) {
  w.as(ADEEL);
  const doc = await uploadEvidence(w);
  await w.post(`/construction/reports/${LAND_DRAFT}/evidence`, { documentId: doc });
  await w.post(`/construction/reports/${LAND_DRAFT}/submit`);
  return doc;
}

const updateBody = (over: Record<string, unknown> = {}) => ({
  projectId: 'prj_heights',
  audience: { kind: 'tower', towerId: 'twr_lh_a' },
  milestoneKey: 'structure',
  title: 'Tower A: roof slab poured',
  body: 'The roof slab of Tower A was poured this week and is curing. (Demo update, fictional.)',
  media: [{ kind: 'library', imageKey: 'construction-cranes', alt: 'Tower cranes above the frame (illustrative)' }],
  ...over,
});

describe('permissions and personas (E-06, E-07 conservative defaults)', () => {
  it('every E.10 permission is in the catalogue and maps to the construction module (none falls back to core)', () => {
    for (const p of E10) {
      expect(PERMISSIONS).toContain(p);
      expect(PERMISSION_MODULE[p], p).toBe('construction');
    }
  });

  it('no existing person gains an E.10 permission; each new person holds one side of each pair only', () => {
    for (const p of ALL_PERSONAS) {
      const held = p.permissions.filter((x) => E10.includes(x));
      if (!HOLDERS.includes(p.id)) expect(held, p.id).toEqual([]);
    }
    expect(findPersona(ADEEL)!.permissions.filter((x) => E10.includes(x))).toEqual(['construction.manage']);
    expect(findPersona(RABIA)!.permissions.filter((x) => E10.includes(x))).toEqual(['construction.certify']);
    expect(findPersona(KAMIL)!.permissions.filter((x) => E10.includes(x))).toEqual(['construction.publication.approve']);
    expect(findPersona(ADEEL)!.projectScope).toEqual(['prj_heights']);
  });
});

describe('project scope: construction is site-scoped and ids out of scope answer like ids never issued', () => {
  it('the Heights-only site engineer sees Heights only; a Gardens project, milestone or report is the 404 of an invented one', async () => {
    const w = conWorld(ADEEL);
    const list = await w.get<ConstructionProjects>('/construction/projects');
    expect(list.projects.map((p) => p.id)).toEqual(['prj_heights']);
    const never = await refusal(w.get('/construction/projects/prj_never_e10/milestones'));
    expect(never.status).toBe(404);
    expect((await refusal(w.get('/construction/projects/prj_gardens/milestones'))).text).toBe(never.text);
    expect((await refusal(w.get('/construction/milestones/cms_lg_roads'))).text).toBe((await refusal(w.get('/construction/milestones/cms_never_e10'))).text);
    expect((await refusal(w.get('/construction/dashboard', { project: 'prj_gardens' }))).text).toBe(never.text);
    expect((await refusal(w.get('/construction/updates', { project: 'prj_gardens' }))).text).toBe(never.text);
  });

  it('Crescent Bay: Towers is licensed for construction, Plaza is refused exactly like a project never issued; Larkspur ids are unknown', async () => {
    const w = conWorld('cb_manager');
    const list = await w.get<ConstructionProjects>('/construction/projects');
    expect(list.projects.map((p) => p.id)).toEqual(['prj_cb_towers']);
    const never = (await refusal(w.get('/construction/projects/prj_never_e10/milestones'))).text;
    expect((await refusal(w.get('/construction/projects/prj_cb_plaza/milestones'))).text).toBe(never);
    expect((await refusal(w.get('/construction/projects/prj_heights/milestones'))).text).toBe(never);
    expect((await refusal(w.get(`/construction/updates/${IN_REVIEW}`))).text).toBe((await refusal(w.get('/construction/updates/cup_never_e10'))).text);
    const towers = await w.get<MilestonesView>('/construction/projects/prj_cb_towers/milestones');
    expect(towers.milestones.map((m) => m.key)).toEqual(['land', 'foundation', 'structure', 'facade', 'interiors', 'handover']);
  });

  it('an organisation without the construction module is refused by the transport (module_not_licensed)', async () => {
    const w = conWorld('facility_manager');
    expect(await refusal(w.get('/construction/projects'))).toMatchObject({ status: 403, code: 'module_not_licensed' });
  });

  it('lists follow the header project; a record named by id keeps the person’s grant (E.2’s named-id rule)', async () => {
    const w = conWorld().as(RABIA, 'prj_gardens');
    expect((await w.get<ConstructionProjects>('/construction/projects')).projects.map((p) => p.id)).toEqual(['prj_gardens']);
    await expect(w.get<MilestonesView>('/construction/projects/prj_heights/milestones')).resolves.toMatchObject({ project: { id: 'prj_heights' } });
  });

  it('revocation applies at once: without construction.view the transport refuses; with Gardens only, Heights is the 404 of an unknown id', async () => {
    const w = conWorld(RABIA);
    await w.get('/construction/projects/prj_heights/milestones');
    w.change(RABIA, minus('construction.view'));
    expect(await refusal(w.get('/construction/projects/prj_heights/milestones'))).toMatchObject({ status: 403, code: 'permission_missing' });
    w.change(RABIA, projectsOnly('prj_gardens'));
    expect((await refusal(w.get('/construction/projects/prj_heights/milestones'))).text).toBe((await refusal(w.get('/construction/projects/prj_never_e10/milestones'))).text);
  });
});

describe('progress comes from certified milestones only', () => {
  it('every project starts at 0 % certified: nothing is seeded as certified or approved', async () => {
    const st = seedConstruction('tnt_larkspur', datasetFor('tnt_larkspur')!.projects, 'LSP');
    expect(st.milestones.every((m) => m.certified === 0)).toBe(true);
    expect(st.reports.every((r) => r.state === 'draft' && !r.evidenceDocumentId)).toBe(true);
    expect(st.updates.some((u) => u.approvedAt)).toBe(false);
    expect(st.plans.every((p) => p.versions.every((v) => v.state === 'baseline' || v.state === 'submitted'))).toBe(true);
    const w = conWorld(NADIA);
    const d = await w.get<ConstructionDashboard>('/construction/dashboard');
    expect(d.portfolio.map((p) => [p.project.id, p.progress])).toEqual([['prj_heights', 0], ['prj_gardens', 0]]);
  });

  it('a submitted report counts for nothing; its certification by a second person sets the milestone and the weighted progress', async () => {
    const w = conWorld();
    await submittedLand(w);
    expect((await w.as(NADIA).get<MilestonesView>('/construction/projects/prj_heights/milestones')).progress).toBe(0);
    const r = await w.as(RABIA).post<ReportView>(`/construction/reports/${LAND_DRAFT}/certify`, { note: 'Registry extract and fence photos checked (demo).' });
    expect(r).toMatchObject({ state: 'certified', decidedByName: 'Rabia Siddiq', progress: 1 });
    const m = await w.as(NADIA).get<MilestonesView>('/construction/projects/prj_heights/milestones');
    expect(m.progress).toBe(0.1);
    expect(m.milestones.find((x) => x.key === 'land')).toMatchObject({ certified: 1, state: 'complete', certifiedByName: 'Rabia Siddiq' });
  });

  it('E-20: certification creates or changes no instalment, demand, invoice or due date (finance and the buyer portal are byte-identical)', async () => {
    const w = conWorld();
    const finance = async () => JSON.stringify(await w.as('finance').get('/finance/invoices'));
    const portal = async () => JSON.stringify([await w.as('resident').get('/portal/payments'), await w.as('resident').get('/portal/home'), await w.as('resident').get('/portal/construction')]);
    const before = [await finance(), await portal()];
    await submittedLand(w);
    await w.as(RABIA).post(`/construction/reports/${LAND_DRAFT}/certify`);
    expect([await finance(), await portal()]).toEqual(before);
  });
});

describe('certification: evidence, maker ≠ checker, order of checks, nothing changes on a refusal', () => {
  it('a report is submitted only with an evidence document of its project the maker may open', async () => {
    const w = conWorld(ADEEL);
    expect(await refusedUnchanged(w, () => w.post(`/construction/reports/${LAND_DRAFT}/submit`))).toMatchObject({ status: 422, errors: { evidenceDocumentId: [{ code: 'construction:errors.evidenceRequired' }] } });
    // Another project's document and a document never issued are the same field problem (no oracle).
    const other = await refusedUnchanged(w, () => w.post(`/construction/reports/${LAND_DRAFT}/evidence`, { documentId: 'doc_lsp_0004' }));
    const never = await refusedUnchanged(w, () => w.post(`/construction/reports/${LAND_DRAFT}/evidence`, { documentId: 'doc_never_e10' }));
    expect(other.text).toBe(never.text);
    expect(other.errors).toEqual({ evidenceDocumentId: [{ code: 'construction:errors.unknownDocument' }] });
    // A maker who may open Larkspur Gardens' documents still cannot use one as evidence for a Heights report.
    w.as(BOTH_HATS.id);
    const own = await w.post<ReportView>('/construction/milestones/cms_lh_structure/reports', { progress: 30 });
    const gardensDoc = await refusedUnchanged(w, () => w.post(`/construction/reports/${own.id}/evidence`, { documentId: 'doc_lsp_0004' }));
    expect(gardensDoc.text).toBe((await refusedUnchanged(w, () => w.post(`/construction/reports/${own.id}/evidence`, { documentId: 'doc_never_e10' }))).text);
    expect(await refusedUnchanged(w, () => w.post('/construction/milestones/cms_lh_facade/reports', { progress: 10, evidenceDocumentId: 'doc_lsp_0004' }))).toMatchObject({ errors: { evidenceDocumentId: [{ code: 'construction:errors.unknownDocument' }] } });
  });

  it('the maker cannot certify (no permission); a person holding both sides is still refused on their own report', async () => {
    const w = conWorld();
    await submittedLand(w);
    expect(await refusedUnchanged(w, () => w.as(ADEEL).post(`/construction/reports/${LAND_DRAFT}/certify`))).toMatchObject({ status: 403, code: 'permission_missing' });
    w.as(BOTH_HATS.id);
    const doc = await uploadEvidence(w, 'prj_heights', 'Evidence — Foundation (Demo)');
    const own = await w.post<ReportView>('/construction/milestones/cms_lh_foundation/reports', { progress: 100, evidenceDocumentId: doc });
    await w.post(`/construction/reports/${own.id}/submit`);
    expect(await refusedUnchanged(w, () => w.post(`/construction/reports/${own.id}/certify`))).toMatchObject({ status: 403, code: 'separation_of_duties' });
    expect(await refusedUnchanged(w, () => w.post(`/construction/reports/${own.id}/return`, { note: 'Returning my own report' }))).toMatchObject({ status: 403, code: 'separation_of_duties' });
    // Their view says why, in words.
    expect(await w.get<ReportView>(`/construction/reports/${own.id}`)).toMatchObject({ can: { certify: false }, blocked: 'own_report' });
    // Someone else certifies it.
    await expect(w.as(RABIA).post<ReportView>(`/construction/reports/${own.id}/certify`)).resolves.toMatchObject({ state: 'certified' });
  });

  it('a certifier who cannot open the evidence document may not certify it', async () => {
    const w = conWorld();
    await submittedLand(w);
    w.as(NO_DOCS_CERTIFIER.id);
    expect(await w.get<ReportView>(`/construction/reports/${LAND_DRAFT}`)).toMatchObject({ evidence: { attached: true }, can: { certify: false }, blocked: 'evidence_not_visible' });
    expect((await w.get<ReportView>(`/construction/reports/${LAND_DRAFT}`)).evidence.document).toBeUndefined();
    expect(await refusedUnchanged(w, () => w.post(`/construction/reports/${LAND_DRAFT}/certify`))).toMatchObject({ status: 422, errors: { evidenceDocumentId: [{ code: 'construction:errors.evidenceNotVisible' }] } });
  });

  it('order of checks: an id out of scope (a colleague’s draft) is the 404 of one never issued, before the state is looked at', async () => {
    const w = conWorld(RABIA);
    const never = await refusedUnchanged(w, () => w.post('/construction/reports/cmc_never_e10/certify'));
    expect(never.status).toBe(404);
    // Adeel's draft is his alone: to the certifier it does not exist.
    expect((await refusedUnchanged(w, () => w.post(`/construction/reports/${LAND_DRAFT}/certify`))).text).toBe(never.text);
    expect((await refusal(w.get(`/construction/reports/${LAND_DRAFT}`))).text).toBe((await refusal(w.get('/construction/reports/cmc_never_e10'))).text);
    // A submitted report that is already certified: state conflict.
    await submittedLand(w);
    await w.as(RABIA).post(`/construction/reports/${LAND_DRAFT}/certify`);
    expect(await refusedUnchanged(w, () => w.post(`/construction/reports/${LAND_DRAFT}/certify`))).toMatchObject({ status: 409, code: 'state_conflict' });
  });

  it('validation: a figure not above the certified one, a missing return reason; another maker may not touch the report', async () => {
    const w = conWorld();
    await submittedLand(w);
    await w.as(RABIA).post(`/construction/reports/${LAND_DRAFT}/certify`);
    w.as(ADEEL);
    expect(await refusedUnchanged(w, () => w.post('/construction/milestones/cms_lh_land/reports', { progress: 50 }))).toMatchObject({ status: 422, errors: { progress: [{ code: 'construction:errors.progressNotAbove' }] } });
    const s = await w.post<ReportView>('/construction/milestones/cms_lh_structure/reports', { progress: 40 });
    expect(await refusedUnchanged(w, () => w.post('/construction/milestones/cms_lh_structure/reports', { progress: 41 }))).toMatchObject({ status: 409, code: 'state_conflict' });
    expect(await refusedUnchanged(w, () => w.post('/construction/milestones/cms_lh_facade/reports', { progress: 0 }))).toMatchObject({ status: 422, errors: { progress: [{ code: 'construction:errors.percent' }] } });
    await w.post(`/construction/reports/${s.id}/evidence`, { documentId: await uploadEvidence(w, 'prj_heights', 'Evidence — Structure (Demo)') });
    await w.post(`/construction/reports/${s.id}/submit`);
    expect(await refusedUnchanged(w, () => w.as(SECOND_MAKER.id).post(`/construction/reports/${s.id}/withdraw`, { note: 'Not mine to withdraw' }))).toMatchObject({ status: 403, code: 'not_own' });
    expect(await refusedUnchanged(w, () => w.as(RABIA).post(`/construction/reports/${s.id}/return`, {}))).toMatchObject({ status: 422 });
    await expect(w.as(RABIA).post<ReportView>(`/construction/reports/${s.id}/return`, { note: 'Add the Tower C slab photos (demo).' })).resolves.toMatchObject({ state: 'returned' });
  });

  it('practice mode changes nothing', async () => {
    const w = conWorld(ADEEL).practice(true);
    expect(await refusedUnchanged(w, () => w.post('/construction/milestones/cms_lh_structure/reports', { progress: 40 }))).toMatchObject({ status: 403, code: 'training_not_supported' });
  });
});

describe('the milestone plan: versioned, revised by a maker, approved by someone else', () => {
  it('the certifying engineer approves the facade revision; the baseline is superseded; the maker cannot decide it', async () => {
    const w = conWorld(ADEEL);
    expect(await refusedUnchanged(w, () => w.post('/construction/projects/prj_heights/plan/2/approve'))).toMatchObject({ status: 403, code: 'permission_missing' });
    const v = await w.as(RABIA).post<MilestonesView>('/construction/projects/prj_heights/plan/2/approve');
    expect(v.plan.current).toBe(2);
    expect(v.milestones.find((m) => m.key === 'facade')!.plannedDate).toBe('2027-08-31');
    expect(v.plan.versions.map((x) => [x.n, x.state])).toEqual([[2, 'approved'], [1, 'superseded']]);
    expect(v.completion).toBe('2028-06-30');
  });

  it('a revision must name every milestone once, weights summing to 100, and change something; one open at a time', async () => {
    const w = conWorld(ADEEL);
    const cur = (await w.get<MilestonesView>('/construction/projects/prj_heights/milestones')).milestones;
    const lines = cur.map((m) => ({ milestoneId: m.id, weight: m.weight, plannedDate: m.plannedDate }));
    const changed = lines.map((l, i) => (i === 5 ? { ...l, plannedDate: '2028-08-31' } : l));
    expect(await refusedUnchanged(w, () => w.post('/construction/projects/prj_heights/plan', { lines: changed, reason: 'Another revision' }))).toMatchObject({ status: 409, code: 'state_conflict' });
    await w.as(RABIA).post('/construction/projects/prj_heights/plan/2/reject', { note: 'Delivery date not confirmed yet (demo).' });
    w.as(ADEEL);
    const bad = await refusedUnchanged(w, () => w.post('/construction/projects/prj_heights/plan', { lines: lines.map((l, i) => (i === 0 ? { ...l, weight: l.weight + 5 } : l)), reason: 'Weights' }));
    expect(bad.errors).toEqual({ lines: [{ code: 'construction:errors.weightsSum' }] });
    const foreign = await refusedUnchanged(w, () => w.post('/construction/projects/prj_heights/plan', { lines: [{ ...lines[0]!, milestoneId: 'cms_lg_roads' }, ...lines.slice(1)], reason: 'Foreign milestone' }));
    const never = await refusedUnchanged(w, () => w.post('/construction/projects/prj_heights/plan', { lines: [{ ...lines[0]!, milestoneId: 'cms_never' }, ...lines.slice(1)], reason: 'Foreign milestone' }));
    expect(foreign.text).toBe(never.text);
    expect((await refusedUnchanged(w, () => w.post('/construction/projects/prj_heights/plan', { lines, reason: 'No change at all' }))).errors).toEqual({ lines: [{ code: 'construction:errors.noChange' }] });
    const moved = lines.map((l, i) => (i === 3 ? { ...l, weight: l.weight - 2 } : i === 4 ? { ...l, weight: l.weight + 2 } : l));
    const after = await w.post<MilestonesView>('/construction/projects/prj_heights/plan', { lines: moved, reason: 'Interiors carry more of the remaining work (demo)' });
    expect(after.plan.open).toMatchObject({ n: 3, state: 'submitted', mine: true });
  });

  it('a person holding both sides may not approve their own revision', async () => {
    const w = conWorld(RABIA);
    await w.post('/construction/projects/prj_heights/plan/2/reject', { note: 'Not yet (demo).' });
    w.as(BOTH_HATS.id);
    const cur = (await w.get<MilestonesView>('/construction/projects/prj_heights/milestones')).milestones;
    const lines = cur.map((m, i) => ({ milestoneId: m.id, weight: m.weight, plannedDate: i === 5 ? '2028-09-30' : m.plannedDate }));
    const v = await w.post<MilestonesView>('/construction/projects/prj_heights/plan', { lines, reason: 'Handover moves to September 2028 (demo)' });
    expect(await refusedUnchanged(w, () => w.post(`/construction/projects/prj_heights/plan/${v.plan.open!.n}/approve`))).toMatchObject({ status: 403, code: 'separation_of_duties' });
  });
});

describe('construction updates: draft → review → approved for publication by someone else; withdrawal leaves a tombstone', () => {
  it('E-21: publishing is refused with an explicit code after the scope checks, whatever the state; nothing reaches the portal', async () => {
    const w = conWorld(KAMIL);
    const portal = async () => JSON.stringify(await w.as('resident').get('/portal/construction'));
    const before = await portal();
    w.as(KAMIL);
    await w.post<UpdateView>(`/construction/updates/${IN_REVIEW}/approve`, {});
    for (const id of [IN_REVIEW, RETURNED]) expect(await refusedUnchanged(w, () => w.post(`/construction/updates/${id}/publish`))).toMatchObject({ status: 409, code: 'publication_not_enabled' });
    // An update never issued and a colleague's draft answer alike (404): the code names nothing.
    const never = await refusedUnchanged(w, () => w.post('/construction/updates/cup_never_e10/publish'));
    expect(never.status).toBe(404);
    expect((await refusedUnchanged(w, () => w.post(`/construction/updates/${DRAFT_UPDATE}/publish`))).text).toBe(never.text);
    expect(await refusedUnchanged(w, () => w.as(ADEEL).post(`/construction/updates/${IN_REVIEW}/publish`))).toMatchObject({ status: 403, code: 'permission_missing' });
    expect(await portal()).toBe(before);
    expect((await w.as(KAMIL).get<UpdateView>(`/construction/updates/${IN_REVIEW}`)).policy.publication).toEqual({ enabled: false, decision: 'E-21' });
  });

  it('the author cannot approve; a person holding both sides is refused on their own update', async () => {
    const w = conWorld(ADEEL);
    expect(await refusedUnchanged(w, () => w.post(`/construction/updates/${IN_REVIEW}/approve`))).toMatchObject({ status: 403, code: 'permission_missing' });
    w.as(BOTH_HATS.id);
    const u = await w.post<UpdateView>('/construction/updates', { ...updateBody(), submit: true });
    expect(u.state).toBe('in_review');
    expect(await refusedUnchanged(w, () => w.post(`/construction/updates/${u.id}/approve`))).toMatchObject({ status: 403, code: 'separation_of_duties' });
    expect((await w.get<UpdateView>(`/construction/updates/${u.id}`)).blocked).toBe('own_update');
    await expect(w.as(KAMIL).post<UpdateView>(`/construction/updates/${u.id}/approve`)).resolves.toMatchObject({ state: 'approved', decidedByName: 'Kamil Hashmi' });
  });

  it('validation of every field at once; a tower or milestone of another project is the problem of one never issued', async () => {
    const w = conWorld(ADEEL);
    const r = await refusedUnchanged(w, () => w.post('/construction/updates', updateBody({ title: 'Hi', body: 'Short', media: [{ kind: 'library', imageKey: 'view-dusk-window', alt: 'x' }] })));
    expect(Object.keys(r.errors).sort()).toEqual(['body', 'media.0.alt', 'media.0.imageKey', 'title']);
    const foreign = await refusedUnchanged(w, () => w.post('/construction/updates', updateBody({ audience: { kind: 'tower', towerId: 'twr_cb_a' } })));
    const never = await refusedUnchanged(w, () => w.post('/construction/updates', updateBody({ audience: { kind: 'tower', towerId: 'twr_never' } })));
    expect(foreign.text).toBe(never.text);
    expect(await refusedUnchanged(w, () => w.post('/construction/updates', updateBody({ milestoneKey: 'roads' })))).toMatchObject({ errors: { milestoneKey: [{ code: 'construction:errors.unknownMilestone' }] } });
    // A project outside the maker's scope answers like one never issued.
    expect((await refusedUnchanged(w, () => w.post('/construction/updates', updateBody({ projectId: 'prj_gardens' })))).text).toBe((await refusedUnchanged(w, () => w.post('/construction/updates', updateBody({ projectId: 'prj_never_e10' })))).text);
  });

  it('drafts are their author’s: a colleague, a reviewer and a reader get the 404 of an id never issued', async () => {
    const w = conWorld(KAMIL);
    const never = (await refusal(w.get('/construction/updates/cup_never_e10'))).text;
    for (const who of [KAMIL, SECOND_MAKER.id, NADIA]) expect((await refusal(w.as(who).get(`/construction/updates/${DRAFT_UPDATE}`))).text, who).toBe(never);
    expect((await w.as(KAMIL).get<UpdatesList>('/construction/updates')).groups.draft).toEqual([]);
    expect((await w.as(ADEEL).get<UpdatesList>('/construction/updates')).groups.draft!.map((u) => u.id)).toEqual([DRAFT_UPDATE]);
    expect(await refusedUnchanged(w, () => w.as(SECOND_MAKER.id).post(`/construction/updates/${DRAFT_UPDATE}/edit`, updateBody()))).toMatchObject({ status: 404 });
  });

  it('withdrawal of an approved update leaves a tombstone: readers keep the reference, not the content or the reason', async () => {
    const w = conWorld(KAMIL);
    await w.post(`/construction/updates/${IN_REVIEW}/approve`);
    expect((await w.as(NADIA).get<MediaTimeline>('/construction/media')).items.map((i) => i.kind)).toEqual(['media']);
    expect(await refusedUnchanged(w, () => w.as(KAMIL).post(`/construction/updates/${IN_REVIEW}/withdraw`, {}))).toMatchObject({ status: 422 });
    await w.as(KAMIL).post(`/construction/updates/${IN_REVIEW}/withdraw`, { note: 'Slab photo shows the wrong tower (demo).' });
    const narrow = await w.as(NADIA).get<MediaTimeline>('/construction/media');
    expect(narrow.items).toEqual([expect.objectContaining({ kind: 'tombstone', updateRef: 'LSP-CU-2026-0001', mediaCount: 1 })]);
    expect(JSON.stringify(narrow)).not.toContain('wrong tower');
    expect((await w.as(NADIA).get<UpdatesList>('/construction/updates')).groups.withdrawn![0]).toMatchObject({ title: null, mediaCount: 0 });
    const view = await w.as(NADIA).get<UpdateView>(`/construction/updates/${IN_REVIEW}`);
    expect(view.title).toBeUndefined();
    expect(view.media).toEqual([]);
    expect((await w.as(KAMIL).get<MediaTimeline>('/construction/media')).items[0]).toMatchObject({ kind: 'tombstone', reason: 'Slab photo shows the wrong tower (demo).' });
  });
});

describe('the customer publication preview: what buyers would see, and the audience as rules and a count', () => {
  it('renders the PORTAL-012 model from certified progress and counts verified buyers in force, never listing one', async () => {
    const w = conWorld(KAMIL);
    const p = await w.get<PublicationPreview>(`/construction/updates/${IN_REVIEW}/preview`);
    const data = datasetFor('tnt_larkspur')!;
    expect(p.audience.count).toBe(publicationAudience(holdingsOf(data), { projectId: 'prj_heights', towerId: 'twr_lh_b' }, '2026-10-26').count);
    expect(p.audience.rules).toEqual(['verified_buyers', 'booking_in_force', 'tower_only', 'co_buyers_included', 'cancelled_excluded', 'transferred_excluded']);
    expect(p.buyerView).toMatchObject({ projectName: 'Larkspur Heights', progress: 0, completion: '2028-06-30' });
    expect(p.buyerView.updates).toEqual([expect.objectContaining({ id: IN_REVIEW, title: 'Tower B: 12th-floor slab poured', imageKey: 'construction-cranes', milestone: 'structure' })]);
    const json = JSON.stringify(p);
    for (const party of data.parties.slice(0, 40)) {
      expect(json).not.toContain(party.displayName);
      expect(json).not.toContain(party.id);
    }
    for (const l of data.partyLinks) expect(json).not.toContain(l.unitId);
  });
});

describe('bound idempotency (E.0 idempotency.ts)', () => {
  it('a replay returns the same record; the same key with another input or target is refused without a change; revoked access before replay is a 404', async () => {
    const w = conWorld(ADEEL);
    const a = await w.post<UpdateView>('/construction/updates', updateBody(), 'e10-key-1');
    const b = await w.post<UpdateView>('/construction/updates', updateBody(), 'e10-key-1');
    expect(b.id).toBe(a.id);
    expect((await w.get<UpdatesList>('/construction/updates')).groups.draft!.filter((u) => u.title === 'Tower A: roof slab poured')).toHaveLength(1);
    expect(await refusedUnchanged(w, () => w.post('/construction/updates', updateBody({ title: 'Tower A: roof slab poured again' }), 'e10-key-1'))).toMatchObject({ status: 409, code: 'idempotency_key_reused' });
    expect(await refusedUnchanged(w, () => w.post('/construction/milestones/cms_lh_structure/reports', { progress: 30 }, 'e10-key-1'))).toMatchObject({ status: 409, code: 'idempotency_key_reused' });
    const r1 = await w.post<ReportView>('/construction/milestones/cms_lh_structure/reports', { progress: 30 }, 'e10-key-2');
    expect((await w.post<ReportView>('/construction/milestones/cms_lh_structure/reports', { progress: 30 }, 'e10-key-2')).id).toBe(r1.id);
    w.change(ADEEL, projectsOnly('prj_gardens'));
    expect((await refusedUnchanged(w, () => w.post('/construction/updates', updateBody(), 'e10-key-1'))).status).toBe(404);
  });

  it('another person reusing someone’s key gets the non-disclosing 409', async () => {
    const w = conWorld(ADEEL);
    await w.post('/construction/updates', updateBody(), 'e10-key-3');
    expect(await refusedUnchanged(w, () => w.as(SECOND_MAKER.id).post('/construction/updates', updateBody(), 'e10-key-3'))).toMatchObject({ status: 409, code: 'idempotency_key_reused' });
  });
});

describe('nested-history projection: a construction reader against the people who work the project', () => {
  it('the narrow reader’s answers name no return note, withheld body, revision reason, pending figure or evidence document; the full readers see them', async () => {
    const w = conWorld();
    const doc = await submittedLand(w);
    await w.as(RABIA).post(`/construction/reports/${LAND_DRAFT}/certify`, { note: 'Registry extract checked (demo).' });
    // A second report waiting for certification (its figure is not certified).
    w.as(ADEEL);
    const s = await w.post<ReportView>('/construction/milestones/cms_lh_structure/reports', { progress: 64, note: 'Cores of towers A and B topped out (demo)', evidenceDocumentId: await uploadEvidence(w, 'prj_heights', 'Evidence — Structure slabs (Demo)') });
    await w.post(`/construction/reports/${s.id}/submit`);
    await w.as(KAMIL).post(`/construction/updates/${IN_REVIEW}/approve`, { note: 'Approved wording (demo).' });
    // The facade revision is approved (its reason stays with the people who work the plan); a third is proposed.
    await w.as(RABIA).post('/construction/projects/prj_heights/plan/2/approve');
    const now = (await w.as(ADEEL).get<MilestonesView>('/construction/projects/prj_heights/milestones')).milestones;
    await w.post('/construction/projects/prj_heights/plan', { lines: now.map((m) => ({ milestoneId: m.id, weight: m.weight, plannedDate: m.key === 'facade' ? '2027-10-15' : m.plannedDate })), reason: 'Scaffold permit pending (demo)' });
    // An answer, or the refusal's status (a narrow reader is refused records it may not open).
    const safe = (p: Promise<unknown>) => p.catch((e: { problem?: { status: number } }) => ({ refused: e.problem?.status }));
    const read = async (who: string) => {
      w.as(who);
      return {
        returned: await safe(w.get(`/construction/updates/${RETURNED}`)),
        structureReport: await safe(w.get(`/construction/reports/${s.id}`)),
        dashboard: await w.get('/construction/dashboard'),
        milestones: await w.get('/construction/projects/prj_heights/milestones'),
        land: await w.get('/construction/milestones/cms_lh_land'),
        facade: await w.get('/construction/milestones/cms_lh_facade'),
        landReport: await w.get(`/construction/reports/${LAND_DRAFT}`),
        updates: await w.get('/construction/updates'),
        approved: await w.get(`/construction/updates/${IN_REVIEW}`),
        preview: await w.get(`/construction/updates/${IN_REVIEW}/preview`),
        media: await w.get('/construction/media'),
        activity: await w.get('/workspace/activity', { range: '30d' }),
        search: await w.get('/workspace/search', { q: 'LSP-C' }),
        overview: who === 'lsp_project_manager' ? await w.get('/construction/overview/prj_heights') : null,
      };
    };
    const construction = ['Please remove the contractor', 'Ravi Builders', 'Tower C: sixth-floor columns', 'Facade panel delivery moved', 'Scaffold permit pending', '2027-10-15', '0.64', 'Cores of towers A and B', 'Registry extract checked', 'Approved wording'];
    const evidence = ['Evidence — Land', doc, 'Evidence — Structure'];
    const full = { rabia: await read(RABIA), kamil: await read(KAMIL) };
    // Nadia holds no document.view: the evidence is named to her nowhere. Mehwish holds it (E.13 lets her open
    // the project's documents), so the certified report names its evidence to her, as E.13 does.
    for (const [narrow, hidden] of [[NADIA, [...construction, ...evidence]], ['lsp_project_manager', construction]] as const) {
      const report = compareProjection({ narrow: await read(narrow), full, hidden });
      expect(report.leaks, narrow).toEqual([]);
      expect(report.unexercised, narrow).toEqual([]);
    }
    // The narrow reader still sees the legitimate record: certified progress, who certified, the approved update.
    const n = (await read(NADIA)) as unknown as { milestones: MilestonesView; landReport: ReportView };
    expect(n.milestones.progress).toBe(0.1);
    expect(n.landReport).toMatchObject({ state: 'certified', decidedByName: 'Rabia Siddiq', evidence: { attached: true } });
    expect(n.milestones.plan.versions.every((v) => v.reason === 'changed' || v.seed)).toBe(true);
    expect(((await read('lsp_project_manager')) as unknown as { landReport: ReportView }).landReport.evidence.document).toMatchObject({ id: doc, title: 'Evidence — Land, Larkspur Heights (Demo)' });
  });

  it('a Heights-only reader never sees a Gardens name, reference or milestone', async () => {
    const w = conWorld(HEIGHTS_VIEWER.id);
    const answers = { projects: await w.get('/construction/projects'), dashboard: await w.get('/construction/dashboard'), updates: await w.get('/construction/updates'), media: await w.get('/construction/media'), search: await w.get('/workspace/search', { q: 'LG-M' }) };
    const full = { projects: await w.as(RABIA).get('/construction/projects'), gardens: await w.get('/construction/projects/prj_gardens/milestones') };
    const report = compareProjection({ narrow: answers, full, hidden: ['Larkspur Gardens', 'LG-M01', 'prj_gardens', 'cms_lg_roads'] });
    expect(report.leaks).toEqual([]);
    expect(report.unexercised).toEqual([]);
  });
});

describe('PRJ-008: the Projects area’s construction overview', () => {
  it('a project.view holder without construction.view sees the project and "no permission"; Crescent Plaza is "not in the plan"', async () => {
    const w = conWorld('lsp_sales_manager');
    expect((await w.get<ProjectConstructionOverview>('/construction/overview/prj_heights')).construction).toEqual({ state: 'no_permission' });
    const m = await w.as('lsp_project_manager').get<ProjectConstructionOverview>('/construction/overview/prj_heights');
    expect(m.construction).toMatchObject({ state: 'live', progress: 0, full: false, canCreate: false });
    // Nadia has construction.view but not project.view: the Projects area refuses her at the transport.
    expect(await refusal(w.as(NADIA).get('/construction/overview/prj_heights'))).toMatchObject({ status: 403, code: 'permission_missing' });
    expect((await refusal(w.as(ADEEL).get('/construction/overview/prj_gardens'))).text).toBe((await refusal(w.get('/construction/overview/prj_never_e10'))).text);
  });
});

describe('E.13: tasks go to the checker, never the maker', () => {
  it('certification, plan and update reviews reach the right checker; the maker gets none of them', async () => {
    const w = conWorld();
    await submittedLand(w);
    const kinds = async (who: string) => ((await w.as(who).get<{ items: Array<{ kind: string; id: string; owner: { mine: boolean } | null }> }>('/workspace/tasks')).items).filter((i) => ['certification_review', 'plan_review', 'update_review'].includes(i.kind)).map((i) => i.id).sort();
    expect(await kinds(RABIA)).toEqual([`certification_review:${LAND_DRAFT}`, 'plan_review:prj_heights:v2']);
    expect(await kinds(KAMIL)).toEqual([`update_review:${IN_REVIEW}`]);
    expect(await kinds(ADEEL)).toEqual([]);
    // A person holding both sides gets no task for their own report.
    w.as(BOTH_HATS.id);
    const own = await w.post<ReportView>('/construction/milestones/cms_lh_foundation/reports', { progress: 100, evidenceDocumentId: await uploadEvidence(w, 'prj_heights', 'Evidence — Foundation (Demo)') });
    await w.post(`/construction/reports/${own.id}/submit`);
    expect(await kinds(BOTH_HATS.id)).not.toContain(`certification_review:${own.id}`);
    expect(await kinds(RABIA)).toContain(`certification_review:${own.id}`);
  });
});
