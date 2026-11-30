import { describe, expect, it } from 'vitest';
import { datasetFor } from '../../datasets';
import { AUDIENCE_RULES_FOR, holdingsOf, publicationAudience, type AudienceHolding } from './audience';
import vectors from './publication.vectors.json';
import { completionOf, currentVersion, isDate, milestoneState, weightedProgress, weightsValid } from './rules';
import { seedConstruction } from './state';

/** Gate E.10 pure rules: the publication audience vectors (E-21) and the certified-progress arithmetic. */
describe('publication audience (publication.vectors.json)', () => {
  const holdings = vectors.holdings.map(({ id: _id, ...h }) => h) as AudienceHolding[];
  for (const c of vectors.cases) {
    it(c.name, () => {
      const r = publicationAudience(holdings, c.scope, vectors.on);
      expect(r.count).toBe(c.count);
      expect(r.excluded).toEqual(c.excluded);
      // Every holding is either counted or excluded for one reason.
      const excluded = Object.values(r.excluded).reduce((s, n) => s + n, 0);
      expect(excluded + holdings.filter((h) => publicationAudience([h], c.scope, vectors.on).count === 1).length).toBe(holdings.length);
    });
  }

  it('the rules a tower update adds; the answer is a count and reasons, never a list of people', () => {
    expect(AUDIENCE_RULES_FOR({ projectId: 'p' })).not.toContain('tower_only');
    expect(AUDIENCE_RULES_FOR({ projectId: 'p', towerId: 't' })).toContain('tower_only');
    expect(Object.keys(publicationAudience(holdings, { projectId: 'prj_x' }, vectors.on)).sort()).toEqual(['count', 'excluded']);
  });

  it('the demo’s holdings are the buyer portal’s verified links: Usman’s flat counts, his transferred plot and the unverified claim do not', () => {
    const data = datasetFor('tnt_larkspur')!;
    const h = holdingsOf(data);
    expect(h).toHaveLength(3);
    expect(h.map((x) => [x.projectId, x.booking, x.verified])).toEqual([
      ['prj_heights', 'in_force', true],
      ['prj_gardens', 'transferred', true],
      ['prj_heights', 'in_force', false],
    ]);
    expect(publicationAudience(h, { projectId: 'prj_heights' }, '2026-10-26').count).toBe(1);
    expect(publicationAudience(h, { projectId: 'prj_gardens' }, '2026-10-26').count).toBe(0);
  });
});

describe('certified progress', () => {
  const st = seedConstruction('tnt_larkspur', datasetFor('tnt_larkspur')!.projects, 'LSP');
  const heights = st.plans.find((p) => p.projectId === 'prj_heights')!;

  it('the seeded baselines reuse the dashboard’s milestones and weigh 100 % each', () => {
    for (const p of st.plans) expect(weightsValid(currentVersion(p).lines.map((l) => l.weight)), p.projectId).toBe(true);
    expect(st.milestones.filter((m) => m.projectId === 'prj_heights').map((m) => [m.ref, m.key])).toEqual([
      ['LH-M01', 'land'],
      ['LH-M02', 'foundation'],
      ['LH-M03', 'structure'],
      ['LH-M04', 'facade'],
      ['LH-M05', 'interiors'],
      ['LH-M06', 'handover'],
    ]);
    expect(completionOf(heights)).toBe('2028-06-30');
  });

  it('is the weighted sum of certified percents, in integers', () => {
    const certified: Record<string, number> = { cms_lh_land: 100, cms_lh_foundation: 100, cms_lh_structure: 82, cms_lh_facade: 34, cms_lh_interiors: 8 };
    // 10·100 + 20·100 + 35·82 + 12·34 + 18·8 + 5·0 = 6 422 → 64.22 %
    expect(weightedProgress(currentVersion(heights).lines, (id) => certified[id] ?? 0)).toBe(0.6422);
    expect(weightedProgress(currentVersion(heights).lines, () => 0)).toBe(0);
    expect(weightedProgress(currentVersion(heights).lines, () => 150)).toBe(1);
  });

  it('states and checks', () => {
    expect([0, 1, 99, 100].map(milestoneState)).toEqual(['not_started', 'in_progress', 'in_progress', 'complete']);
    expect(weightsValid([50, 50])).toBe(true);
    expect(weightsValid([50, 49])).toBe(false);
    expect(weightsValid([100, 0])).toBe(false);
    expect(weightsValid([33.5, 66.5])).toBe(false);
    expect([isDate('2027-02-28'), isDate('2027-02-30'), isDate('27-02-28')]).toEqual([true, false, false]);
  });
});
