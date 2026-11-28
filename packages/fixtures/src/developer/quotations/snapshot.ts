import type { QuotationWorksheet, UnitPricePickerItem } from '@repo/contracts';
import { allocationsOf, calculatePlanPreview } from '../pricing/calculator';

/** Pure, money-exact calculation on already authorized records. No writes or effective policy. */
export function quotationWorksheet(
  lead: { id: string; ref: string },
  opportunity: { id: string; ref: string },
  unit: UnitPricePickerItem,
  untrustedAllocations: unknown,
): QuotationWorksheet {
  const allocations = allocationsOf(untrustedAllocations);
  const plan = calculatePlanPreview(unit.currentListedPrice, allocations);
  return {
    lead: { ...lead }, opportunity: { ...opportunity }, unit: structuredClone(unit),
    allocations: structuredClone(allocations),
    lines: structuredClone(plan.lines),
    listedPrice: { ...unit.currentListedPrice },
    totalAllocated: { ...plan.totalAllocated },
    priceSource: 'fictional_seed', approvedPriceVersionId: null, approvedPlanVersionId: null,
    status: 'illustrative_draft', canSend: false, canAccept: false, canReserve: false,
    postingAllowed: false, previewOnly: true,
  };
}
