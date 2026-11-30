import type { ActivityEvent, Lead, SiteVisit, WorkspaceProfile } from '@repo/contracts';
import type { SharedPartitions } from './shared-demo';

/**
 * Session overlay for the demo environment (Stage 1.5R). Static fixtures stay immutable; actions a
 * visitor takes in the demo (create a lead, log a call, book a visit, hold a unit, upload proof …)
 * are recorded here and merged into every read, so the change shows up on every connected screen.
 *
 * Persistence is intentional and documented: the overlay lives in sessionStorage, so it survives a
 * reload and is discarded when the browser tab closes. "Reset demo" clears it. No real record,
 * message or transaction is ever created.
 */
export interface DemoOverlay {
  version: 1;
  counter: number;
  /** Leads created in this session, newest first. */
  leads: Lead[];
  leadPatches: Record<string, Partial<Lead>>;
  /** Activity added in this session per lead id, newest first. */
  activity: Record<string, ActivityEvent[]>;
  visits: SiteVisit[];
  visitPatches: Record<string, Partial<SiteVisit>>;
  /** Unit holds placed in this session (unit id → hold). */
  // Gate E.4 (candidate): `convertedTo` marks a hold made into a reservation (the unit stays held until it ends).
  holds: Record<string, { leadId: string; leadRef: string; until: string; principalId?: string; convertedTo?: string }>;
  // ---- Gate E.4 (candidate): the history of the one hold store ----
  /** Holds that left `holds` (released, cancelled by an override, replaced after they lapsed, or ended with their reservation), oldest first. Append-only. */
  holdHistory: EndedHold[];
  // ---- end Gate E.4 ----
  workspace: WorkspaceProfile | null;
  /** Feature-owned state (e.g. the customer portal), created lazily with `section()`. */
  sections: Record<string, unknown>;
}

// ---- Gate E.4 (candidate): ended holds and hold ids ----
/** How a hold left the store: by its holder, by an override with a reason, replaced after it lapsed, or with its reservation. */
export type HoldEnding = 'released' | 'cancelled' | 'expired' | 'converted';

export interface HoldEnd {
  ended: HoldEnding;
  endedAt: string;
  /** The principal who ended it (absent for the clock's own expiry). */
  endedBy?: string;
  reason?: string;
}

/** A hold that ended, as kept in the store's history (never rewritten). */
export interface EndedHold extends HoldEnd {
  id: string;
  unitId: string;
  leadId: string;
  leadRef: string;
  until: string;
  principalId?: string;
  convertedTo?: string;
}

/**
 * The id of a unit's n-th hold (`hld_<unit>_<n>`). Ids are derived, never stored on the hold in force: the hold now
 * on a unit is that unit's (number of ended holds + 1)-th, and keeps that number when it ends.
 */
export const holdIdFor = (unitId: string, n: number): string => `hld_${unitId.replace(/^unt_/, '')}_${n}`;
// ---- end Gate E.4 ----

export const DEMO_STORE_KEY = 'demo:store:v2';

/** Partition for requests made before anyone signs in (the workspace-setup simulation). */
export const VISITOR_PARTITION = 'visitor';

type SessionStorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

interface DemoSessionState {
  version: 2;
  /** One overlay per tenant (and one for visitors): another organisation's changes are never read. */
  partitions: Record<string, DemoOverlay>;
}

const empty = (): DemoOverlay => ({
  version: 1,
  counter: 0,
  leads: [],
  leadPatches: {},
  activity: {},
  visits: [],
  visitPatches: {},
  holds: {},
  holdHistory: [], // Gate E.4 (candidate)
  workspace: null,
  sections: {},
});

function defaultStorage(): SessionStorageLike | undefined {
  try {
    return globalThis.sessionStorage;
  } catch {
    return undefined;
  }
}

/**
 * The browser session's demo changes, partitioned by tenant (CP2 security correction 5). Handlers
 * only ever receive the signed-in person's own partition, so switching identity or organisation can
 * neither show nor change another tenant's session records.
 */
export class DemoStore {
  private state: DemoSessionState;
  private readonly storage: SessionStorageLike | undefined;
  /** Partitions shared with the other app of this browser (the society demo), when configured. */
  readonly shared: SharedPartitions | undefined;

  constructor(storage: SessionStorageLike | undefined = defaultStorage(), shared?: SharedPartitions) {
    this.storage = storage;
    this.shared = shared;
    this.state = this.load();
  }

  /** Before a request: bring a shared partition up to date with the other app's latest writes. */
  async prepare(key: string): Promise<void> {
    if (!this.shared?.shares(key)) return;
    await this.shared.sync(key);
    const latest = this.shared.read(key);
    if (latest) this.state.partitions[key] = { ...empty(), ...latest };
    else delete this.state.partitions[key];
  }

  private load(): DemoSessionState {
    try {
      const raw = this.storage?.getItem(DEMO_STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoSessionState;
        if (parsed.version === 2 && parsed.partitions && typeof parsed.partitions === 'object') {
          return { version: 2, partitions: Object.fromEntries(Object.entries(parsed.partitions).map(([k, v]) => [k, { ...empty(), ...v }])) };
        }
      }
    } catch {
      /* corrupt or unavailable: start clean */
    }
    return { version: 2, partitions: {} };
  }

  save(): void {
    const own: DemoSessionState = { version: 2, partitions: {} };
    for (const [key, overlay] of Object.entries(this.state.partitions)) {
      if (this.shared?.shares(key)) this.shared.write(key, overlay);
      else own.partitions[key] = overlay;
    }
    try {
      this.storage?.setItem(DEMO_STORE_KEY, JSON.stringify(own));
    } catch {
      /* memory copy is kept */
    }
  }

  /** Discards every partition (the visitor's "Reset demo"). */
  reset(): void {
    for (const key of Object.keys(this.state.partitions)) if (this.shared?.shares(key)) this.shared.remove(key);
    this.state = { version: 2, partitions: {} };
    try {
      this.storage?.removeItem(DEMO_STORE_KEY);
    } catch {
      /* ignore */
    }
  }

  /** The overlay of one tenant (or the visitor partition), created on first use. */
  partition(key: string): DemoPartition {
    return new DemoPartition(this, () => (this.state.partitions[key] ??= empty()));
  }

  /** Partitions that hold changes (tests and the leakage checks). */
  partitionKeys(): string[] {
    return Object.keys(this.state.partitions);
  }
}

/** One tenant's view of the session overlay; every read and write stays inside it. */
export class DemoPartition {
  constructor(
    private readonly store: DemoStore,
    private readonly current: () => DemoOverlay,
  ) {}

  private get overlay(): DemoOverlay {
    return this.current();
  }

  save(): void {
    this.store.save();
  }

  /** Session-unique id with a readable prefix (`led_s3`, `vst_s4` …). */
  nextId(prefix: string): string {
    this.overlay.counter += 1;
    return `${prefix}_s${this.overlay.counter}`;
  }

  get counter(): number {
    return this.overlay.counter;
  }

  /** Leads created this session first (newest first), then the fixture leads, with session patches applied. */
  leads(base: readonly Lead[]): Lead[] {
    return [...this.overlay.leads, ...base].map((l) => {
      const patch = this.overlay.leadPatches[l.id];
      return patch ? { ...l, ...patch } : l;
    });
  }

  isSessionLead(id: string): boolean {
    return this.overlay.leads.some((l) => l.id === id);
  }

  addLead(lead: Lead): void {
    this.overlay.leads.unshift(lead);
    this.save();
  }

  patchLead(id: string, patch: Partial<Lead>): void {
    this.overlay.leadPatches[id] = { ...this.overlay.leadPatches[id], ...patch };
    this.save();
  }

  sessionActivity(leadId: string): ActivityEvent[] {
    return this.overlay.activity[leadId] ?? [];
  }

  addActivity(leadId: string, event: ActivityEvent): void {
    this.overlay.activity[leadId] = [event, ...(this.overlay.activity[leadId] ?? [])];
    this.save();
  }

  visits(base: readonly SiteVisit[]): SiteVisit[] {
    return [...this.overlay.visits, ...base].map((v) => {
      const patch = this.overlay.visitPatches[v.id];
      return patch ? { ...v, ...patch } : v;
    });
  }

  addVisit(visit: SiteVisit): void {
    this.overlay.visits.unshift(visit);
    this.save();
  }

  patchVisit(id: string, patch: Partial<SiteVisit>): void {
    this.overlay.visitPatches[id] = { ...this.overlay.visitPatches[id], ...patch };
    this.save();
  }

  holds(): DemoOverlay['holds'] {
    return this.overlay.holds;
  }

  hold(unitId: string, hold: DemoOverlay['holds'][string]): void {
    // Gate E.4 (candidate): a hold is placed only when none is in force, so the record it replaces had lapsed (or
    // lapsed with its reservation); it is kept in the history instead of being overwritten.
    const previous = this.overlay.holds[unitId];
    if (previous) this.archiveHold(unitId, previous, { ended: previous.convertedTo ? 'converted' : 'expired', endedAt: previous.until });
    this.overlay.holds[unitId] = hold;
    this.save();
  }

  /**
   * Gate E.4 (candidate): ending a hold keeps it in the history. Without `end` (E.0's and E.2's release by the
   * holder, who alone may release) it is "released" by its holder, now.
   */
  release(unitId: string, end?: HoldEnd): void {
    const hold = this.overlay.holds[unitId];
    if (hold) this.archiveHold(unitId, hold, end ?? { ended: 'released', endedAt: new Date().toISOString(), ...(hold.principalId ? { endedBy: hold.principalId } : {}) });
    delete this.overlay.holds[unitId];
    this.save();
  }

  // ---- Gate E.4 (candidate): the history of the one hold store, and conversion into a reservation ----
  /** Ended holds of this organisation, oldest first. */
  holdHistory(): readonly EndedHold[] {
    return this.overlay.holdHistory;
  }

  /** Marks the hold in force on a unit as made into a reservation (it keeps the unit until the reservation ends). */
  convertHold(unitId: string, reservationId: string): void {
    const hold = this.overlay.holds[unitId];
    if (hold) hold.convertedTo = reservationId;
    this.save();
  }

  private archiveHold(unitId: string, hold: DemoOverlay['holds'][string], end: HoldEnd): void {
    const n = this.overlay.holdHistory.filter((h) => h.unitId === unitId).length + 1;
    this.overlay.holdHistory.push({ id: holdIdFor(unitId, n), unitId, ...hold, ...end });
  }
  // ---- end Gate E.4 ----

  get workspace(): WorkspaceProfile | null {
    return this.overlay.workspace;
  }

  set workspace(profile: WorkspaceProfile | null) {
    this.overlay.workspace = profile;
    this.save();
  }

  /**
   * Feature-owned mutable state. The returned object is live: mutate it, then call `save()`.
   * `init` runs once per session (or after a reset).
   */
  section<T extends object>(name: string, init: () => T): T {
    if (!(name in this.overlay.sections)) this.overlay.sections[name] = init();
    return this.overlay.sections[name] as T;
  }

  /** Forget a feature's state (it starts again from its seed on the next read); call `save()` after. */
  resetSection(name: string): void {
    delete this.overlay.sections[name];
  }

  /** Gate E.0: the feature's stored state if it was ever written, without creating it (reads stay read-only). */
  peekSection<T extends object>(name: string): T | undefined {
    return name in this.overlay.sections ? (this.overlay.sections[name] as T) : undefined;
  }
}
