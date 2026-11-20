import type { PayablesEvidence, Permission } from '@repo/contracts';
import { can as holds, refused, type HandlerContext } from '../../handler-types';
import { problem } from '../../society/handlers';
import { AMOUNT, isDate, milliOf, money, paisaOf, qtyText } from './rules';

/**
 * Gate E.9 (candidate): the procurement API's request checks (field problems reported together, refusals that
 * change nothing). Messages are `procurement:` keys; a refusal never names a record the reader cannot see.
 */

export type Body = Record<string, unknown>;
export const body = (ctx: HandlerContext): Body => (ctx.req.body && typeof ctx.req.body === 'object' ? (ctx.req.body as Body) : {});
export const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
export const q = (ctx: HandlerContext, key: string) => {
  const v = ctx.req.query?.[key];
  return v === undefined ? '' : String(v).trim();
};

/** A refusal with a `procurement:problems.*` message (and the field it is about). Nothing changes. */
export function refuse(ctx: HandlerContext, status: number, code: string, key: string, field?: string, params?: Record<string, string>): never {
  problem(ctx, status, code, `procurement:problems.${key}`, field ? { [field]: [{ code: `procurement:problems.${key}`, ...(params ? { params } : {}) }] } : undefined);
}

/** Practice mode has no procurement records: every change is refused (reads stay open). */
export function official(ctx: HandlerContext): void {
  if (ctx.req.training) refuse(ctx, 403, 'training_not_supported', 'trainingNotSupported');
}

/** A change also needs the area's read permission (a maker sees what they make), and any other named one. */
export function alsoNeeds(ctx: HandlerContext, ...permissions: Permission[]): void {
  for (const permission of permissions) if (!holds(ctx, permission)) refused({ allowed: false, reason: 'permission_missing' }, ctx.correlationId);
}

export const stateConflict = (ctx: HandlerContext): never => refuse(ctx, 409, 'state_conflict', 'stateConflict');

/** Every field problem of a request, reported together (inline validation shows each at its field). */
export class Problems {
  readonly errors: Record<string, Array<{ code: string; params?: Record<string, string> }>> = {};
  add(field: string, code: string, params?: Record<string, string>) {
    (this.errors[field] ??= []).push({ code, ...(params ? { params } : {}) });
  }
  has(field: string) {
    return !!this.errors[field];
  }
  any() {
    return Object.keys(this.errors).length > 0;
  }
  throwIfAny(ctx: HandlerContext, code = 'validation_failed') {
    if (this.any()) problem(ctx, 422, code, 'errors:validation.summary', this.errors);
  }
}

export function text(pr: Problems, field: string, raw: unknown, min: number, max: number, optional = false): string {
  const v = str(raw);
  if (!v && optional) return '';
  if (!v) pr.add(field, 'forms:errors.required');
  else if (v.length < min) pr.add(field, 'procurement:errors.minLength', { min: String(min) });
  else if (v.length > max) pr.add(field, 'procurement:errors.maxLength', { max: String(max) });
  return v;
}

/** A positive amount (two places at most), normalised to "1234.50"; zero allowed only when asked. */
export function amountOf(pr: Problems, field: string, raw: unknown, allowZero = false): string {
  const v = str(raw).replace(/,/g, '');
  if (!v) {
    pr.add(field, 'forms:errors.required');
    return '0.00';
  }
  if (!AMOUNT.test(v) || (!allowZero && paisaOf(v) <= 0n)) {
    pr.add(field, 'procurement:errors.amount');
    return '0.00';
  }
  return money(paisaOf(v)).amount;
}

/** A positive quantity (three places at most), normalised to "12.500". */
export function quantityOf(pr: Problems, field: string, raw: unknown): string {
  const v = str(raw).replace(/,/g, '');
  const m = v ? milliOf(v) : null;
  if (!v) pr.add(field, 'forms:errors.required');
  else if (m === null || m <= 0n) pr.add(field, 'procurement:errors.quantity');
  return m !== null && m > 0n ? qtyText(m) : '0.000';
}

export function dateOf(pr: Problems, field: string, raw: unknown, today: string, rule: 'past' | 'future' | 'any' = 'any'): string {
  const v = str(raw);
  if (!v) pr.add(field, 'forms:errors.required');
  else if (!isDate(v)) pr.add(field, 'procurement:errors.date');
  else if (rule === 'past' && v > today) pr.add(field, 'procurement:errors.futureDate');
  else if (rule === 'future' && v < today) pr.add(field, 'procurement:errors.pastDate');
  return v;
}

export function oneOf<T extends string>(pr: Problems, field: string, raw: unknown, list: readonly T[], code: string): T {
  const v = str(raw);
  if (!v) pr.add(field, 'forms:errors.required');
  else if (!(list as readonly string[]).includes(v)) pr.add(field, code);
  return v as T;
}

/** Demo evidence: a file's name and size (the prototype keeps no file), or the labelled sample. */
export function evidenceOf(pr: Problems, raw: unknown, kinds: ReadonlyArray<PayablesEvidence['kind']> = ['invoice', 'receipt', 'other']): PayablesEvidence | undefined {
  if (raw === undefined || raw === null) return undefined;
  const e = raw as Record<string, unknown>;
  const name = str(e.name);
  const kind = str(e.kind);
  if (!name || name.length > 120 || !(kinds as readonly string[]).includes(kind)) {
    pr.add('evidence', 'procurement:errors.evidence');
    return undefined;
  }
  return { name, kind: kind as PayablesEvidence['kind'], size: Math.max(0, Math.min(Number(e.size) || 0, 10_000_000)), sample: e.sample === true };
}

/** A reason: required (3–300 characters) or optional. */
export function reasonOf(ctx: HandlerContext, required: boolean, min = 3): string {
  const pr = new Problems();
  const v = text(pr, 'reason', body(ctx).reason, required ? min : 0, 300, !required);
  pr.throwIfAny(ctx);
  return v;
}

/** A record named in a body: an array of distinct trimmed ids (at most `max`). */
export function idsOf(raw: unknown, max: number): string[] {
  const list = Array.isArray(raw) ? raw.map(str).filter(Boolean) : [];
  return [...new Set(list)].slice(0, max + 1);
}

/** The one refusal for a link across legal entities (A2 §5.1, I-19): nothing changes. */
export function crossEntityRefusal(ctx: HandlerContext, fields: readonly string[]): void {
  if (fields.length) problem(ctx, 422, 'cross_entity_forbidden', 'procurement:problems.crossEntity', Object.fromEntries(fields.map((f) => [f, [{ code: 'procurement:errors.crossEntity' }]])));
}

/** A route: `:id` and `:sub` become named groups (the transport passes `match.groups` as params). */
export const path = (s: string) => new RegExp(`^${s.replace(':id', '(?<id>[\\w-]+)').replace(':sub', '(?<sub>[\\w-]+)')}$`);
