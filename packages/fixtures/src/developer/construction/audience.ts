import type { AudienceRule } from '@repo/contracts';
import type { TenantDataset } from '../../dataset-types';

/**
 * Gate E.10: the publication audience of a construction update (owner decision E-21, its proposed default,
 * NOT approved; publication stays off). Pure, so `publication.vectors.json` pins it.
 *
 * Who would receive an update: the verified buyers whose booking of a unit of the project (or of the
 * update's tower) is in force on the day, counting every buyer of a booking, the co-buyers included. A
 * cancelled or transferred-out booking, an unverified link and a link not yet (or no longer) in force never
 * count. The answer is a count, never a list: no name, unit or party id leaves this function.
 */
export interface AudienceHolding {
  partyId: string;
  projectId: string;
  towerId?: string;
  role: 'buyer' | 'co_buyer';
  /** The buyer's link to the unit was verified (an unverified claim never counts). */
  verified: boolean;
  /** The booking's state: only `in_force` counts. */
  booking: 'in_force' | 'cancelled' | 'transferred';
  /** The link's dates (YYYY-MM-DD); `to` is the last day it was in force. */
  from: string;
  to?: string;
}

export interface AudienceScope {
  projectId: string;
  towerId?: string;
}

export type AudienceExclusion = 'other_project' | 'other_tower' | 'unverified' | 'cancelled' | 'transferred' | 'not_in_force';

export interface AudienceResult {
  count: number;
  /** Holdings left out, by reason (tests only; screens show the rules and the count). */
  excluded: Record<AudienceExclusion, number>;
}

export const AUDIENCE_RULES_FOR = (scope: AudienceScope): AudienceRule[] => [
  'verified_buyers',
  'booking_in_force',
  ...(scope.towerId ? (['tower_only'] as const) : []),
  'co_buyers_included',
  'cancelled_excluded',
  'transferred_excluded',
];

const inForce = (h: AudienceHolding, on: string) => h.from <= on && (h.to === undefined || on < h.to);

/** Why a holding is left out, or null when it counts (checked in this order). */
export function exclusionOf(h: AudienceHolding, scope: AudienceScope, on: string): AudienceExclusion | null {
  if (h.projectId !== scope.projectId) return 'other_project';
  if (scope.towerId && h.towerId !== scope.towerId) return 'other_tower';
  if (h.booking === 'cancelled') return 'cancelled';
  if (h.booking === 'transferred') return 'transferred';
  if (!h.verified) return 'unverified';
  if (!inForce(h, on)) return 'not_in_force';
  return null;
}

/** The number of distinct people who would receive the update (a person with two units counts once). */
export function publicationAudience(holdings: readonly AudienceHolding[], scope: AudienceScope, on: string): AudienceResult {
  const excluded: Record<AudienceExclusion, number> = { other_project: 0, other_tower: 0, unverified: 0, cancelled: 0, transferred: 0, not_in_force: 0 };
  const people = new Set<string>();
  for (const h of holdings) {
    const why = exclusionOf(h, scope, on);
    if (why) excluded[why] += 1;
    else people.add(h.partyId);
  }
  return { count: people.size, excluded };
}

/**
 * The organisation's holdings as the demo knows them today. Bookings arrive with E.5, so the buyer portal's
 * verified liabilities (`partyLinks`, the links PORTAL-012 itself is opened with) stand in for them: a link in
 * force is a booking in force; a link that has ended was transferred out (the demo resident's former plot);
 * an unverified claim stays unverified. Each link is one buyer of one unit (the demo has no co-buyers yet).
 */
export function holdingsOf(data: TenantDataset): AudienceHolding[] {
  return data.partyLinks.flatMap((l): AudienceHolding[] => {
    const unit = data.units.find((u) => u.id === l.unitId);
    if (!unit) return [];
    return [{ partyId: l.partyId, projectId: unit.projectId, ...(unit.towerId ? { towerId: unit.towerId } : {}), role: 'buyer', verified: l.verified, booking: l.to ? 'transferred' : 'in_force', from: l.from, ...(l.to ? { to: l.to } : {}) }];
  });
}
