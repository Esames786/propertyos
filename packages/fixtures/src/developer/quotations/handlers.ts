import type { QuotationWorksheet, UnitPricePickerItem } from '@repo/contracts';
import { invalid, notFound, requires, type Handler, type HandlerContext } from '../../handler-types';
import { crmScopeOf } from '../crm/scope';
import { allLeads } from '../crm/views';
import { PIPELINE_SECTION, PIPELINE_VERSION, type PipelineState } from '../crm/state';
import { inventoryVisible } from '../inventory/scope';
import { quotationWorksheet } from './snapshot';
import { InvalidPlanError } from '../pricing/calculator';

/**
 * E.4 CRM-013 preview only. Never open a demo state section: read a seeded CRM
 * section only if it already exists, otherwise this preview cannot name an
 * opportunity. The existing E.1 opportunity API initializes CRM state.
 */
function opportunityFor(ctx: HandlerContext, id: string) {
  const section = ctx.demo.peekSection<PipelineState>(PIPELINE_SECTION);
  const opportunity = section?.version === PIPELINE_VERSION ? section.opportunities.find((o) => o.id === id) : undefined;
  const lead = opportunity ? allLeads(ctx).find((l) => l.id === opportunity.leadId) : undefined;
  if (!opportunity || !lead || opportunity.projectId !== lead.projectId || !crmScopeOf(ctx).leadOpen(lead)) notFound(ctx);
  return { opportunity, lead };
}
export const QUOTATION_HANDLERS: readonly Handler[] = [
  {
    method: 'POST', pattern: /^\/quotations\/preview$/,
    access: requires('crm', 'lead.view', 'operational'),
    handle: (ctx): QuotationWorksheet => {
      const raw = ctx.req.body;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) invalid(ctx, 'quotation');
      const body = raw as Record<string, unknown>;
      const opportunityId = body.opportunityId;
      if (typeof opportunityId !== 'string') notFound(ctx);
      const { opportunity, lead } = opportunityFor(ctx, opportunityId);
      const unitId = body.unitId;
      const unit = typeof unitId === 'string'
        ? ctx.data.units.find((u) => u.id === unitId && u.projectId === lead.projectId && inventoryVisible(ctx, u.projectId))
        : undefined;
      if (!unit) notFound(ctx);
      if (Object.keys(body).some((k) => !['opportunityId', 'unitId', 'allocations'].includes(k))) invalid(ctx, 'quotation');
      const projectName = ctx.data.projects.find((p) => p.id === unit.projectId)?.name;
      if (!projectName) notFound(ctx);
      const row: UnitPricePickerItem = {
        id: unit.id, ref: unit.ref, projectId: unit.projectId, projectName,
        currentListedPrice: { ...unit.price },
      };
      try {
        return quotationWorksheet(
          { id: lead.id, ref: lead.ref },
          { id: opportunity.id, ref: opportunity.ref }, row, body.allocations,
        );
      } catch (error) {
        if (error instanceof InvalidPlanError) invalid(ctx, 'allocations');
        throw error;
      }
    },
  },
];
