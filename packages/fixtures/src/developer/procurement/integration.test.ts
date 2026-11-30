import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NAMESPACES } from '@repo/i18n';
import { PERMISSION_MODULE, PERMISSIONS, TASK_KINDS, WORKSPACE_RECORD_TYPES } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { ALL_PERSONAS } from '../../people';
import { E3QA_TEST_PRINCIPALS } from '../pricing/test-principals';
import { PROVIDERS } from '../workspace/registry';
import { E9QA_TEST_PRINCIPALS } from './test-principals';

/**
 * Gate E.9 (candidate) seams: one owner per procurement record kind in E.13's registry, the reserved names, the
 * test-only principals kept out of the demo, and procurement served to the DEV edition only.
 */
const REPO = resolve(__dirname, '../../../../..');
const source = (path: string) => readFileSync(resolve(REPO, path), 'utf8');

describe('Gate E.9 seams', () => {
  it('each procurement kind has exactly one provider; quotes have none; nothing else owns a procurement prefix', () => {
    for (const [id, type] of [['prq_lsp_0001', 'purchase_request'], ['rfq_n0001', 'rfq'], ['pco_n0001', 'purchase_order'], ['grn_n0001', 'goods_receipt'], ['mte_n0001', 'match_exception']] as const) {
      expect(PROVIDERS.filter((p) => p.owns(id)).map((p) => p.type), id).toEqual([type]);
    }
    expect(PROVIDERS.filter((p) => p.owns('sqt_n0001'))).toEqual([]);
    for (const t of ['purchase_request', 'rfq', 'purchase_order', 'goods_receipt', 'match_exception'] as const) expect(WORKSPACE_RECORD_TYPES).toContain(t);
    for (const k of ['pr_approval', 'po_approval', 'match_exception_approval', 'goods_receipt_due'] as const) expect(TASK_KINDS).toContain(k);
  });

  it('the six E.9 permissions are unique and map to procurement; the namespace is registered; no Quotation names', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
    for (const p of ['procurement.manage', 'purchase_request.approve', 'purchase_order.approve', 'goods_receipt.record', 'procurement.match', 'match_exception.approve'] as const) expect(PERMISSION_MODULE[p]).toBe('procurement');
    expect(NAMESPACES).toContain('procurement');
    // GPT owns E.4's customer quotations: supplier quotes are SupplierQuote*, never Quotation*.
    expect(source('packages/contracts/src/procurement.ts')).not.toMatch(/\binterface Quotation|\btype Quotation|quotation-draft/);
  });

  it('the test-only principals are never demo identities and never share an id with E.3’s', () => {
    const demoIds = new Set(ALL_PERSONAS.map((p) => p.id));
    const demoPrincipals = new Set(ALL_PERSONAS.map((p) => p.principalId));
    const e3 = new Set(E3QA_TEST_PRINCIPALS.flatMap((p) => [p.id, p.principalId]));
    for (const p of E9QA_TEST_PRINCIPALS) {
      expect(demoIds.has(p.id), p.id).toBe(false);
      expect(demoPrincipals.has(p.principalId), p.principalId).toBe(false);
      expect(e3.has(p.id) || e3.has(p.principalId), p.id).toBe(false);
      expect(p.unlisted, p.id).toBe(true);
      expect((p as { roleId?: string }).roleId, p.id).toBeUndefined();
    }
  });

  it('they reach only Playwright’s build, beside E.3’s (E.3’s swap kept as it was); the shipped sources never name them', () => {
    const main = source('apps/backoffice/src/main.tsx');
    const shippedList = source('apps/backoffice/src/prototype/build-personas.ts');
    const e2eList = source('apps/backoffice/src/prototype/build-personas.e2e.ts');
    // Nothing the principal scan looks for (scripts/check-test-principals.mjs), comments included: the sources travel in the sourcemaps.
    for (const shipped of [main, shippedList]) expect(shipped).not.toMatch(/E9QA|e9qa|E3QA|e3qa|fixtures\/testing|test-principals|build-personas\.e2e/);
    expect(shippedList).toContain('export const BUILD_PERSONAS_E9: readonly Persona[] = [];');
    expect(e2eList).toContain("export { E3QA_TEST_PRINCIPALS as BUILD_PERSONAS } from '@repo/fixtures/testing';");
    expect(e2eList).toContain("export { E9QA_TEST_PRINCIPALS as BUILD_PERSONAS_E9 } from '@repo/fixtures/testing';");
    expect(main).toContain("import { BUILD_PERSONAS_E9 } from './prototype/build-personas';");
    expect(main).toContain('[...ALL_PERSONAS, ...BUILD_PERSONAS, ...BUILD_PERSONAS_E9]');
  });

  it('procurement is DEV only and registered once in DEVELOPER_AREAS', () => {
    const routes = source('apps/backoffice/src/pages/developer/procurement/routes.tsx');
    expect(routes).toContain('<DevScreen');
    expect(routes).not.toMatch(/edition=/);
    const text = source('apps/backoffice/src/prototype/routes.developer.tsx');
    const block = text.slice(text.indexOf('export const DEVELOPER_AREAS'), text.indexOf('export const DEVELOPER_ROUTES'));
    expect([...block.matchAll(/\{ area: 'procurement'/g)]).toHaveLength(1);
  });
});
