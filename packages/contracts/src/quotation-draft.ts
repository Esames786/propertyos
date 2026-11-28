import type { Money } from './money';
import type { PlanAllocationInput, PlanPreviewRow, UnitPricePickerItem } from './pricing';

/**
 * E.4 CRM-013: inert quotation worksheet, not an issued or approved quotation.
 * No versioned price or plan has been legally/effectively approved.
 */
export interface QuotationWorksheet {
  lead: { id: string; ref: string };
  opportunity: { id: string; ref: string };
  unit: UnitPricePickerItem;
  priceSource: 'fictional_seed';
  approvedPriceVersionId: null;
  approvedPlanVersionId: null;
  allocations: PlanAllocationInput[];
  lines: PlanPreviewRow[];
  listedPrice: Money;
  totalAllocated: Money;
  status: 'illustrative_draft';
  canSend: false;
  canAccept: false;
  canReserve: false;
  postingAllowed: false;
  previewOnly: true;
}
export interface QuotationWorksheetInput {
  opportunityId: string;
  unitId: string;
  allocations: PlanAllocationInput[];
}
