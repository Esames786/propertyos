import { STARTER_ROLE_SETS, type PreviewSession } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { PERSONAS } from './people';
import { PlatformStore } from './platform/store';
import { PlatformMockTransport } from './platform/transport';
import { LARKSPUR_ERP_ROLES, rolesOf, starterRoles } from './role-templates';
import { TENANT_DIRECTORY } from './tenant-directory';

/**
 * Owner decision (CP2 review): tenant-defined role templates. Workspaces start from a starter set
 * for their kind of organisation and own their roles; the HQ preview uses those roles, and the
 * people holding a role have exactly its permissions.
 */
describe('tenant roles', () => {
  it('starter sets match the owner’s lists', () => {
    expect(starterRoles('t', 'developer').map((r) => r.id)).toEqual(['administration', 'sales', 'project_management', 'inventory', 'finance', 'construction']);
    expect(starterRoles('t', 'association').map((r) => r.id)).toEqual(['administrator', 'manager', 'treasurer', 'maintenance', 'technician', 'security']);
    expect(STARTER_ROLE_SETS.society).toHaveLength(6);
  });

  it('every workspace has roles of its own kind; Shalimar defined its own facility manager; Al-Noor added an accounts officer', () => {
    for (const t of TENANT_DIRECTORY) {
      const roles = rolesOf(t.id, t.type);
      // Gate E.0 (E-06) + Wave 1 integration: Larkspur keeps its six starters and adds the developer ERP's own
      // roles. The count is derived from the reconciled roster (LARKSPUR_ERP_ROLES), never a branch's constant;
      // the roster itself is pinned by id below, so a role cannot slip in unnoticed.
      expect(roles.length, t.id).toBe(t.id === 'tnt_alnoor' ? 7 : t.id === 'tnt_larkspur' ? STARTER_ROLE_SETS.developer.length + LARKSPUR_ERP_ROLES.length : 6);
      expect(roles.every((r) => r.tenantId === t.id)).toBe(true);
    }
    // Wave 1 integration (Issue #25): the one developer-ERP roster, each role held by exactly one fictional person.
    expect(LARKSPUR_ERP_ROLES.map((r) => [r.id, r.holders])).toEqual([
      ['sales_manager', ['lsp_sales_manager']],
      ['project_manager', ['lsp_project_manager']],
      ['accounts_officer', ['lsp_accounts']],
      ['finance_controller', ['lsp_finance_controller']],
      ['ledger_clerk', ['lsp_ledger_clerk']],
      ['records_clerk', ['lsp_records_clerk']],
      // Gate E.8 (integration candidate; owner decision E-06, provisional): the Larkspur Heights budget holder.
      ['budget_holder', ['lsp_budget_holder']],
      // ---- Gate E.9 (candidate; owner decision E-06, provisional): procurement's four roles ----
      ['procurement_officer', ['lsp_procurement_officer']],
      ['procurement_approver', ['lsp_procurement_approver']],
      ['storekeeper', ['lsp_storekeeper']],
      ['invoice_matcher', ['lsp_invoice_matcher']],
      // ---- end Gate E.9 ----
      // Gate E.10 (candidate; owner decision E-06, provisional): the construction maker and its two checkers.
      ['site_engineer', ['lsp_site_engineer']],
      ['certifying_engineer', ['lsp_certifying_engineer']],
      ['communications_reviewer', ['lsp_comms_reviewer']],
      // Gate E.4 (candidate; owner decision E-06, provisional): the reservation maker and the hold-override supervisor.
      ['sales_executive', ['lsp_sales_executive']],
      ['sales_supervisor', ['lsp_sales_supervisor']],
    ]);
    expect(rolesOf('tnt_alnoor', 'association').find((r) => r.id === 'accounts_officer')).toMatchObject({ starter: null, holders: ['alnoor_accounts'] });
    // Posting is finance's (owner decision, C.1 review): the building manager no longer holds it.
    expect(rolesOf('tnt_alnoor', 'association').find((r) => r.id === 'manager')!.permissions).not.toContain('billing_run.post');
    const shalimar = rolesOf('tnt_shalimar', 'association');
    expect(shalimar.find((r) => r.id === 'facility_manager')).toMatchObject({ starter: null, holders: ['facility_manager'] });
    expect(shalimar.some((r) => r.id === 'manager')).toBe(false);
  });

  it('every staff identity holds a role of its own tenant and has exactly its permissions', () => {
    for (const p of PERSONAS.filter((x) => x.app === 'backoffice')) {
      const role = rolesOf(p.tenantId, 'developer').find((r) => r.id === p.roleId);
      expect(role, p.id).toBeTruthy();
      expect(role!.holders, p.id).toContain(p.id);
      expect(p.permissions).toEqual(role!.permissions);
      expect(p.roleKey).toBe(role!.labelKey);
    }
  });

  it('HQ previews a tenant’s own roles with their real permissions (no allow-list)', async () => {
    let personaId = 'supreme_admin';
    const t = new PlatformMockTransport({ getContext: () => ({ personaId, projectId: 'all' }), getMode: () => 'fast', store: new PlatformStore(false) });
    const shalimar = await t.request<PreviewSession>({ method: 'POST', path: '/platform/tenants/tnt_shalimar/preview', body: { role: 'facility_manager' } });
    expect(shalimar.roles.map((r) => r.id)).toEqual(['administrator', 'facility_manager', 'treasurer', 'maintenance', 'technician', 'security']);
    expect(shalimar.access.permissions).toEqual(PERSONAS.find((p) => p.id === 'facility_manager')!.permissions);
    const cedar = await t.request<PreviewSession>({ method: 'POST', path: '/platform/tenants/tnt_cedar/preview', body: { role: 'treasurer' } });
    expect(cedar.access.tenant.status).toBe('suspended');
    expect(cedar.access.permissions).toEqual(PERSONAS.find((p) => p.id === 'cedar_treasurer')!.permissions);
    await expect(t.request({ method: 'POST', path: '/platform/tenants/tnt_larkspur/preview', body: { role: 'resident' } })).rejects.toMatchObject({ problem: { status: 422 } });
    personaId = 'commercial_approver';
    await expect(t.request({ method: 'POST', path: '/platform/tenants/tnt_larkspur/preview', body: {} })).rejects.toMatchObject({ problem: { status: 403 } });
  });
});
