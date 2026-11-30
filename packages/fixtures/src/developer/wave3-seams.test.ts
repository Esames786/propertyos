import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { UnifiedSearchResponse } from '@repo/contracts';
import { ACTIVITY_GROUPS, PERMISSION_MODULE, PERMISSIONS, TASK_KINDS, WORKSPACE_RECORD_TYPES } from '@repo/contracts';
import { NAMESPACES } from '@repo/i18n';
import { describe, expect, it } from 'vitest';
import { HANDLERS } from '../handlers';
import { ALL_PERSONAS, findPersona } from '../people';
import { LARKSPUR_ERP_ROLES, rolesOf } from '../role-templates';
import { E3QA_TEST_PRINCIPALS } from './pricing/test-principals';
import { E9QA_TEST_PRINCIPALS } from './procurement/test-principals';
import { e13Session } from './workspace/e13-test-kit';
import { PROVIDERS } from './workspace/registry';

/**
 * Wave 3 integration (Issue #35 §2, `integration/e-wave3`): the seams between the tested Wave 2 base (`b9fdffa`) and
 * the three Wave 3 candidates, E.9 procurement (`922c1df`), E.10 construction (`a1062e5`) and E.4 holds and
 * reservations (`61aded5`), that none of them could test alone:
 * - one canonical roster: the nine new people keep their ids; the overlapping first names are resolved (E.9's
 *   officer and approver are shown as Sidra Farooq and Taimur Rafiq; owner decision E-06, provisional);
 * - one canonical set of permissions, each held only by its own gate's new people, and no Wave 3 person holding
 *   another Wave 3 gate's permission;
 * - the shared files carry each gate's block once, in merge order (base … E.8 → E.9 → E.10 → E.4);
 * - the E.13 registry: one owner per record kind across all areas; one search across areas, per reader;
 * - GPT's quotation names stay unused (QUOTATION_COMPATIBILITY.md).
 */
const REPO = resolve(__dirname, '../../../..');
const source = (path: string) => readFileSync(resolve(REPO, path), 'utf8');
const givenName = (displayName: string) => displayName.split(' ')[0]!;
const LARKSPUR = ALL_PERSONAS.filter((p) => p.tenantId === 'tnt_larkspur');

/** The nine Wave 3 people: principal → [persona key, role, display name]. Ids are the gates' own; names are canonical. */
const WAVE3_PEOPLE: Record<string, [string, string, string]> = {
  // E.10 construction
  usr_lsp_0030: ['lsp_site_engineer', 'site_engineer', 'Adeel Shafiq'],
  usr_lsp_0031: ['lsp_certifying_engineer', 'certifying_engineer', 'Rabia Siddiq'],
  usr_lsp_0032: ['lsp_comms_reviewer', 'communications_reviewer', 'Kamil Hashmi'],
  // E.9 procurement (0040 and 0041 renamed at the integration: they were Areeba Farooq and Danish Rafiq)
  usr_lsp_0040: ['lsp_procurement_officer', 'procurement_officer', 'Sidra Farooq'],
  usr_lsp_0041: ['lsp_procurement_approver', 'procurement_approver', 'Taimur Rafiq'],
  usr_lsp_0042: ['lsp_storekeeper', 'storekeeper', 'Yasir Nawaz'],
  usr_lsp_0043: ['lsp_invoice_matcher', 'invoice_matcher', 'Sobia Hanif'],
  // E.4 holds and reservations
  usr_lsp_0050: ['lsp_sales_executive', 'sales_executive', 'Areeba Shaikh'],
  usr_lsp_0051: ['lsp_sales_supervisor', 'sales_supervisor', 'Danish Malik'],
};
const WAVE3_IDS = Object.values(WAVE3_PEOPLE).map(([id]) => id);

/** The eleven Wave 3 permissions: module and the only people who may hold them. */
const WAVE3_PERMISSIONS: Record<string, { gate: 'E.9' | 'E.10' | 'E.4'; module: string; holders: string[] }> = {
  'procurement.manage': { gate: 'E.9', module: 'procurement', holders: ['lsp_procurement_officer'] },
  'purchase_request.approve': { gate: 'E.9', module: 'procurement', holders: ['lsp_procurement_approver'] },
  'purchase_order.approve': { gate: 'E.9', module: 'procurement', holders: ['lsp_procurement_approver'] },
  'goods_receipt.record': { gate: 'E.9', module: 'procurement', holders: ['lsp_storekeeper'] },
  'procurement.match': { gate: 'E.9', module: 'procurement', holders: ['lsp_invoice_matcher'] },
  'match_exception.approve': { gate: 'E.9', module: 'procurement', holders: ['lsp_procurement_approver'] },
  'construction.manage': { gate: 'E.10', module: 'construction', holders: ['lsp_site_engineer'] },
  'construction.certify': { gate: 'E.10', module: 'construction', holders: ['lsp_certifying_engineer'] },
  'construction.publication.approve': { gate: 'E.10', module: 'construction', holders: ['lsp_comms_reviewer'] },
  'unit.hold.override': { gate: 'E.4', module: 'sales', holders: ['lsp_sales_supervisor'] },
  'reservation.manage': { gate: 'E.4', module: 'sales', holders: ['lsp_sales_executive'] },
};
const GATE_OF_PERSON: Record<string, 'E.9' | 'E.10' | 'E.4'> = {
  lsp_procurement_officer: 'E.9', lsp_procurement_approver: 'E.9', lsp_storekeeper: 'E.9', lsp_invoice_matcher: 'E.9',
  lsp_site_engineer: 'E.10', lsp_certifying_engineer: 'E.10', lsp_comms_reviewer: 'E.10',
  lsp_sales_executive: 'E.4', lsp_sales_supervisor: 'E.4',
};

describe('one canonical roster across the base, E.9, E.10 and E.4', () => {
  it('the nine Wave 3 people keep their gates’ ids, persona keys and roles; each principal is one person', () => {
    for (const [principal, [id, role, name]] of Object.entries(WAVE3_PEOPLE)) {
      expect(ALL_PERSONAS.filter((p) => p.principalId === principal).map((p) => [p.id, p.roleId, p.displayName, p.tenantId, p.app]), principal).toEqual([[id, role, name, 'tnt_larkspur', 'backoffice']]);
    }
    // The roster pin's principal ranges hold exactly these nine (E.10 0030–0032, E.9 0040–0043, E.4 0050–0051).
    const inRanges = ALL_PERSONAS.filter((p) => /^usr_lsp_00[345]\d$/.test(p.principalId)).map((p) => p.principalId).sort();
    expect(inRanges).toEqual(Object.keys(WAVE3_PEOPLE).sort());
  });

  it('display names: no two people of one organisation and app share one; across the demo only three pre-existing names repeat', () => {
    const per = new Map<string, string[]>();
    for (const p of ALL_PERSONAS) {
      const k = `${p.tenantId}|${p.app}|${p.displayName}`;
      per.set(k, [...(per.get(k) ?? []), p.id]);
    }
    expect([...per].filter(([, ids]) => ids.length > 1)).toEqual([]);
    // Across organisations and apps, the only repeats are the base's own (an Al-Noor treasurer and an Al-Noor
    // resident; Al-Noor's administrator who is also an owner; a Riverbend director and an Al-Noor resident). A new
    // collision fails here.
    const names = new Map<string, number>();
    for (const p of ALL_PERSONAS) names.set(p.displayName, (names.get(p.displayName) ?? 0) + 1);
    expect([...names].filter(([, n]) => n > 1).map(([name]) => name).sort()).toEqual(['Ayesha Malik', 'Faisal Butt', 'Rabia Hashmi']);
    for (const name of Object.values(WAVE3_PEOPLE).map(([, , n]) => n)) expect(names.get(name), name).toBe(1);
  });

  it('given names: unique within Larkspur (all apps); seven of the nine Wave 3 given names appear nowhere else in the demo', () => {
    const larkspurGiven = LARKSPUR.map((p) => givenName(p.displayName));
    expect(larkspurGiven.filter((g, i) => larkspurGiven.indexOf(g) !== i)).toEqual([]);
    // The renamed pair and E.4's pair no longer share first names.
    expect(['Sidra', 'Taimur', 'Areeba', 'Danish'].map((g) => larkspurGiven.filter((x) => x === g).length)).toEqual([1, 1, 1, 1]);
    // In the whole demo, E.10's Adeel and Rabia are also first names of people of other organisations (Riverbend,
    // Al-Noor; the base's names), never of another Larkspur person. Every other Wave 3 given name is unique.
    const sharedOutside = Object.values(WAVE3_PEOPLE)
      .map(([id, , name]) => [givenName(name), ALL_PERSONAS.filter((p) => p.id !== id && givenName(p.displayName) === givenName(name))] as const)
      .filter(([, others]) => others.length > 0);
    expect(sharedOutside.map(([g]) => g).sort()).toEqual(['Adeel', 'Rabia']);
    for (const [g, others] of sharedOutside) for (const o of others) expect(o.tenantId, `${g}: ${o.id}`).not.toBe('tnt_larkspur');
  });

  it('roles: unique per organisation; each new Larkspur role held by its one new person', () => {
    const roles = rolesOf('tnt_larkspur', 'developer');
    expect(new Set(roles.map((r) => r.id)).size).toBe(roles.length);
    for (const [id, role] of Object.values(WAVE3_PEOPLE)) expect(LARKSPUR_ERP_ROLES.find((r) => r.id === role)?.holders, role).toEqual([id]);
  });

  it('test-only principals (E.3, E.9) are never demo identities and never take a Wave 3 id', () => {
    const demo = new Set(ALL_PERSONAS.flatMap((p) => [p.id, p.principalId]));
    for (const p of [...E3QA_TEST_PRINCIPALS, ...E9QA_TEST_PRINCIPALS]) {
      expect(demo.has(p.id) || demo.has(p.principalId), p.id).toBe(false);
      expect(p.principalId, p.id).not.toMatch(/^usr_lsp_00[345]\d$/);
    }
  });
});

describe('one canonical set of permissions', () => {
  it('the eleven Wave 3 permissions are unique, each in its module, each held only by its own gate’s new people', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
    for (const [perm, { module, holders }] of Object.entries(WAVE3_PERMISSIONS)) {
      expect(PERMISSIONS as readonly string[], perm).toContain(perm);
      expect((PERMISSION_MODULE as Record<string, string>)[perm], perm).toBe(module);
      expect(ALL_PERSONAS.filter((p) => (p.permissions as readonly string[]).includes(perm)).map((p) => p.id), perm).toEqual(holders);
      // No starter set and no other Larkspur role holds it.
      for (const r of rolesOf('tnt_test_dev', 'developer')) expect((r.permissions as readonly string[]).includes(perm), `${perm} ${r.id}`).toBe(false);
      const roleHolders = LARKSPUR_ERP_ROLES.filter((r) => (r.permissions as readonly string[]).includes(perm)).flatMap((r) => r.holders);
      expect(roleHolders, perm).toEqual(holders);
    }
  });

  it('no Wave 3 person holds another Wave 3 gate’s permission, nor an E.8 maker/checker or E.3 pricing permission', () => {
    const e8 = ['supplier.manage', 'supplier_bill.approve', 'supplier_payment.approve', 'expense.create', 'expense.approve', 'budget.manage', 'budget.approve', 'pricing.manage'];
    for (const id of WAVE3_IDS) {
      const p = findPersona(id)!;
      const gates = new Set(Object.entries(WAVE3_PERMISSIONS).filter(([perm]) => (p.permissions as readonly string[]).includes(perm)).map(([, v]) => v.gate));
      expect([...gates], id).toEqual([GATE_OF_PERSON[id]]);
      expect(p.permissions.filter((x) => e8.includes(x)), id).toEqual([]);
    }
  });

  it('open item (not changed): Nadia and Mehwish read procurement and construction through permissions they already held, and act on neither', () => {
    for (const id of ['manager', 'lsp_project_manager']) {
      const p = findPersona(id)!;
      expect(p.permissions, id).toEqual(expect.arrayContaining(['procurement.view', 'construction.view']));
      expect(p.permissions.filter((x) => x in WAVE3_PERMISSIONS), id).toEqual([]);
    }
  });
});

describe('the shared files carry each gate’s block once, in merge order (base … E.8 → E.9 → E.10 → E.4)', () => {
  const MARK = {
    'E.8': '---- Gate E.8 (integration candidate) ----',
    'E.9': '---- Gate E.9 (candidate) ----',
    'E.10': '---- Gate E.10 (candidate) ----',
    'E.4': '---- Gate E.4 (candidate) ----',
  };
  for (const [file, times] of [
    ['packages/contracts/src/permissions.ts', 1],
    ['packages/contracts/src/access.ts', 1],
    ['packages/contracts/src/index.ts', 1],
    ['packages/fixtures/src/developer/handlers.ts', 2],
    ['apps/backoffice/src/prototype/routes.developer.tsx', 2],
    ['packages/i18n/src/resources.ts', 1],
  ] as const) {
    it(file, () => {
      const text = source(file);
      const lines = text.split('\n');
      for (const [gate, mark] of Object.entries(MARK)) expect(lines.filter((l) => l.includes(mark)).length, `${gate} in ${file}`).toBe(times);
      // Each occurrence of the four markers comes in order E.8, E.9, E.10, E.4.
      const order = lines.flatMap((l) => Object.entries(MARK).filter(([, m]) => l.includes(m)).map(([g]) => g));
      expect(order).toEqual(Array.from({ length: times }, () => ['E.8', 'E.9', 'E.10', 'E.4']).flat());
    });
  }

  it('the one-line lists hold every gate’s entries once: tours, task kinds, activity groups, record types', () => {
    const tours = source('apps/backoffice/src/prototype/RootLayout.tsx').match(/const TOURS = \[([^\]]+)\]/)![1]!.replace(/\/\*.*?\*\//g, '').split(',').map((s) => s.trim());
    expect(tours).toEqual(['GLOBAL_TOUR', 'CRM_TOUR', 'LAB_TOUR', 'SOCIETY_TOUR', 'PROC_TOUR', 'CONSTRUCTION_TOUR', 'HOLDS_TOUR']);
    expect(new Set(TASK_KINDS).size).toBe(TASK_KINDS.length);
    expect(TASK_KINDS).toEqual(expect.arrayContaining(['pr_approval', 'po_approval', 'match_exception_approval', 'goods_receipt_due', 'certification_review', 'plan_review', 'update_review', 'token_proof']));
    expect(ACTIVITY_GROUPS).toEqual(['crm', 'documents', 'templates', 'payables', 'procurement', 'construction', 'reservations']);
    expect(new Set(WORKSPACE_RECORD_TYPES).size).toBe(WORKSPACE_RECORD_TYPES.length);
    // The registry's display order lists every record type exactly once.
    const typeOrder = source('packages/fixtures/src/developer/workspace/registry.ts').match(/const TYPE_ORDER: readonly WorkspaceRecordType\[\] = \[([^\]]+)\]/)![1]!.replace(/\/\*.*?\*\//g, '').split(',').map((s) => s.trim().replace(/'/g, ''));
    expect(new Set(typeOrder).size, 'TYPE_ORDER repeats a type').toBe(typeOrder.length);
    expect([...typeOrder].sort()).toEqual([...WORKSPACE_RECORD_TYPES].sort());
  });

  it('i18n namespaces are unique and hold procurement, construction and reservations; GPT’s quotations namespace is not used', () => {
    expect(new Set(NAMESPACES).size).toBe(NAMESPACES.length);
    expect(NAMESPACES).toEqual(expect.arrayContaining(['procurement', 'construction', 'reservations']));
    expect(NAMESPACES as readonly string[]).not.toContain('quotations');
  });

  it('no mock-API endpoint uses GPT’s quotation paths (E.9’s supplier quotes are /rfqs/:id/quotes)', () => {
    expect(HANDLERS.filter((h) => /quotation/i.test(h.pattern.source)).map((h) => `${h.method} ${h.pattern.source}`)).toEqual([]);
  });
});

describe('the E.13 record registry with every Wave 3 area', () => {
  it('every record kind has exactly one owner across all areas; non-record ids have none', () => {
    const samples = [
      'led_0001', 'opp_0001', 'vst_0001', 'pty_0001', 'unt_lh_a_0101', 'prj_heights', 'stg_lh_c01', 'gla_lsp_c1000', 'jnl_lsp_0001', 'doc_lsp_0001', 'dtp_lsp_001', 'inv_0001',
      'sup_lsp_ravi', 'sbl_lsp_0001', 'spi_lsp_0001', 'exp_lsp_0001', 'bud_lsp_0001',
      // E.9
      'prq_lsp_0001', 'rfq_n0001', 'pco_n0001', 'grn_n0001', 'mte_n0001',
      // E.10
      'cms_lh_land', 'cmc_lsp_0001', 'cup_lsp_0001',
      // E.4
      'rsv_n0001',
    ];
    for (const id of samples) expect(PROVIDERS.filter((p) => p.owns(id)).length, id).toBe(1);
    // Supplier quotes (E.9), construction media (E.10), token proofs and derived hold ids (E.4), and GPT's reserved
    // quotation prefixes are not E.13 records.
    for (const id of ['sqt_n0001', 'cmd_n0001', 'tkp_n0001', 'hld_unt_lh_a_0101_1', 'qtn_n0001', 'quo_n0001']) expect(PROVIDERS.filter((p) => p.owns(id)).length, id).toBe(0);
  });

  it('one search across areas, per reader: Nadia finds purchase requests and milestones; Bilal neither; the Heights storekeeper only Heights requests', async () => {
    const types = (r: UnifiedSearchResponse) => r.groups.filter((g) => g.items.length > 0).map((g) => g.type);
    const s = e13Session('manager');
    expect(types(await s.get<UnifiedSearchResponse>('/workspace/search', { q: 'LSP-' }))).toContain('purchase_request');
    expect(types(await s.get<UnifiedSearchResponse>('/workspace/search', { q: 'Heights' }))).toContain('milestone');
    for (const q of ['LSP-', 'Heights', 'LH-']) {
      const bilal = types(await s.as('sales').get<UnifiedSearchResponse>('/workspace/search', { q }));
      for (const t of ['purchase_request', 'rfq', 'purchase_order', 'goods_receipt', 'match_exception', 'milestone', 'certification', 'construction_update', 'reservation']) expect(bilal, `${q} ${t}`).not.toContain(t);
    }
    const store = await s.as('lsp_storekeeper').get<UnifiedSearchResponse>('/workspace/search', { q: 'LSP-' });
    const all = await s.as('manager').get<UnifiedSearchResponse>('/workspace/search', { q: 'LSP-' });
    const ids = (r: UnifiedSearchResponse) => r.groups.filter((g) => g.type === 'purchase_request').flatMap((g) => g.items.map((i) => i.id)).sort();
    expect(ids(store).length).toBeGreaterThan(0);
    expect(ids(store).length).toBeLessThan(ids(all).length);
    for (const id of ids(store)) expect(ids(all), id).toContain(id);
  });
});
