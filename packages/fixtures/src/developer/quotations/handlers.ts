import type { QuotationWorksheet, UnitPricePickerItem } from '@repo/contracts';
import { invalid, notFound, requires, type Handler, type HandlerContext } from '../../handler-types';
import { crmScopeOf } from '../crm/scope';
import { allLeads } from '../crm/views';
import { pipelineState } from '../crm/state';
import { inventoryVisible } from '../inventory/scope';
import { quotationWorksheet } from './snapshot';
import { InvalidPlanError } from '../pricing/calculator';

/**
 * E.4 CRM-013 calculation only. Reuse E.1's canonical seeded opportunity state,
 * even on a direct request before opening the opportunity list. The only
 * initialization is E.1's normal demo seed, never a quotation or financial write.
 */
function opportunityFor(ctx: HandlerContext, id: string) {
  const opportunity = pipelineState(ctx).opportunities.find((o) => o.id === id);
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
