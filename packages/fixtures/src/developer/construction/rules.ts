import type { MilestoneState, PlanVersionState, ReportState, UpdateState } from '@repo/contracts';
import type { StoredPlan, StoredPlanLine, StoredPlanVersion } from './state';

/**
 * Gate E.10 pure rules (no context, no store): progress arithmetic and the states each action may start
 * from. The handlers and the tests use the same tables.
 */

/**
 * The project's certified progress (0..1): the plan's weighted sum of each milestone's CERTIFIED percent,
 * in integers (weights are whole percent summing to 100, progress whole percent), so nothing is rounded
 * until it is shown. Reported (uncertified) figures never enter it.
 */
export function weightedProgress(lines: readonly StoredPlanLine[], certifiedOf: (milestoneId: string) => number): number {
  const total = lines.reduce((s, l) => s + l.weight * Math.max(0, Math.min(100, certifiedOf(l.milestoneId))), 0);
  return total / 10_000;
}

export const milestoneState = (certifiedPercent: number): MilestoneState => (certifiedPercent >= 100 ? 'complete' : certifiedPercent > 0 ? 'in_progress' : 'not_started');

/** The plan version in force: the last approved one, else the baseline. */
export function currentVersion(plan: StoredPlan): StoredPlanVersion {
  const approved = [...plan.versions].reverse().find((v) => v.state === 'approved');
  return approved ?? plan.versions.find((v) => v.state === 'baseline') ?? plan.versions[0]!;
}

/** A revision waiting for a decision (one at a time). */
export const openRevision = (plan: StoredPlan): StoredPlanVersion | undefined => plan.versions.find((v) => v.state === 'submitted');

/** The planned completion: the latest planned date of the plan in force. */
export const completionOf = (plan: StoredPlan): string => currentVersion(plan).lines.reduce((d, l) => (l.plannedDate > d ? l.plannedDate : d), '');

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = (v: string) => DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

/** Weights are whole percent from 1 to 100 and sum to exactly 100. */
export const weightsValid = (weights: readonly number[]) => weights.every((w) => Number.isInteger(w) && w >= 1 && w <= 100) && weights.reduce((s, w) => s + w, 0) === 100;

export type ReportAction = 'attach' | 'submit' | 'withdraw' | 'certify' | 'return';
export const REPORT_FROM: Record<ReportAction, readonly ReportState[]> = {
  attach: ['draft', 'returned'],
  submit: ['draft', 'returned'],
  withdraw: ['draft', 'submitted', 'returned'],
  certify: ['submitted'],
  return: ['submitted'],
};

export type UpdateAction = 'edit' | 'submit' | 'approve' | 'return' | 'withdraw' | 'publish';
export const UPDATE_FROM: Record<UpdateAction, readonly UpdateState[]> = {
  edit: ['draft', 'returned'],
  submit: ['draft', 'returned'],
  approve: ['in_review'],
  return: ['in_review'],
  withdraw: ['draft', 'in_review', 'returned', 'approved'],
  // Never reached: publication is refused before the state is looked at (E-21).
  publish: ['approved'],
};

export type RevisionAction = 'approve' | 'reject' | 'withdraw';
export const REVISION_FROM: Record<RevisionAction, readonly PlanVersionState[]> = { approve: ['submitted'], reject: ['submitted'], withdraw: ['submitted'] };

export const may = <A extends string, S extends string>(table: Record<A, readonly S[]>, action: A, state: S) => table[action].includes(state);
