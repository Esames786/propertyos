import type { ProjectMilestone } from './dashboard';

/**
 * Gate E.10 (candidate, Wave 3): construction progress, milestone certification and buyer updates for the
 * developer ERP (PRJ-008, CON-001…006).
 *
 * **Reuse.** A milestone is the dashboard's `ProjectMilestone` key (land … possession); a buyer view is the
 * buyer portal's `PortalConstruction` shape (PORTAL-012), rendered by the same component.
 *
 * **Rules (plan §4, §6 E.10).**
 * - Progress comes from certified milestones only: a milestone's progress is the last certified report's,
 *   and a project's is the plan's weighted sum of those. A reported figure counts for nothing until a second
 *   person certifies it.
 * - A progress report needs an evidence document (E.13, demo upload linked to the project); its certifier is
 *   never its maker, compared by principal, even for someone who holds both permissions.
 * - E-20 (fail-closed): certification creates or changes no instalment, demand, invoice or due date.
 * - E-21 (fail-closed): an update may be drafted, reviewed and approved for publication by a second person,
 *   and withdrawn (leaving a tombstone), but it is never published: nothing reaches the buyer portal.
 * - Every record is project-scoped (construction is licensed per site); an id out of scope answers exactly
 *   like an id never issued. Histories, versions and activity are projected for the reader.
 */

export type MilestoneKey = ProjectMilestone['key'];

/** The demo's milestone keys, in plan order (towers first, then plots). */
export const MILESTONE_KEYS = ['land', 'foundation', 'structure', 'facade', 'interiors', 'handover', 'roads', 'utilities', 'landscaping', 'possession'] as const satisfies readonly MilestoneKey[];

/**
 * A plan version: the seeded baseline (no approval, labelled), a revision a maker submitted, then approved
 * or rejected by someone else, or withdrawn by its maker. An approved revision supersedes the one before.
 */
export const PLAN_VERSION_STATES = ['baseline', 'submitted', 'approved', 'rejected', 'withdrawn', 'superseded'] as const;
export type PlanVersionState = (typeof PLAN_VERSION_STATES)[number];

/** A progress report on one milestone: drafted, submitted with evidence, then certified or returned by someone else. */
export const REPORT_STATES = ['draft', 'submitted', 'certified', 'returned', 'withdrawn'] as const;
export type ReportState = (typeof REPORT_STATES)[number];

/** A construction update: draft → in review → approved for publication (by someone else) or returned; withdrawn leaves a tombstone. */
export const UPDATE_STATES = ['draft', 'in_review', 'approved', 'returned', 'withdrawn'] as const;
export type UpdateState = (typeof UPDATE_STATES)[number];

/** Milestones by certified state (CON-002 filter and the dashboard's figures). */
export const MILESTONE_FILTERS = ['all', 'complete', 'in_progress', 'not_started', 'awaiting'] as const;
export type MilestoneFilter = (typeof MILESTONE_FILTERS)[number];

/**
 * Library photos an update may use: the fictional illustrative images in `packages/assets` that show no
 * people and no real place (the city window view is left out).
 */
export const CONSTRUCTION_IMAGE_KEYS = ['construction-cranes', 'heights-dusk', 'gardens-residences', 'interior-living-bright', 'interior-living-city', 'interior-kitchen'] as const;
export type ConstructionImageKey = (typeof CONSTRUCTION_IMAGE_KEYS)[number];

/** Limits the browser checks first and the mock server again. */
export const CONSTRUCTION_LIMITS = { titleMin: 5, titleMax: 90, bodyMin: 20, bodyMax: 600, altMin: 5, altMax: 120, noteMax: 300, reasonMin: 5, reasonMax: 300, mediaMax: 4, uploadBytes: 3_000_000 } as const;

/** The two owner decisions this area keeps closed, stated with every answer so the screens can say so. */
export interface ConstructionPolicy {
  publication: { enabled: false; decision: 'E-21' };
  instalments: { enabled: false; decision: 'E-20' };
}

export interface ConProjectRef {
  id: string;
  ref: string;
  name: string;
  city: string;
  kind: 'towers' | 'plots' | 'commercial';
  towers: Array<{ id: string; name: string }>;
}

/** One entry of a record's history, already projected for the reader (no note or value they may not have). */
export interface ConEvent {
  at: string;
  byName?: string;
  action: string;
  values?: Record<string, string>;
  note?: string;
}

export type MilestoneState = 'not_started' | 'in_progress' | 'complete';

/** The open (draft, submitted or returned) report of a milestone, for the people who work it. */
export interface OpenReport {
  id: string;
  ref: string;
  state: Extract<ReportState, 'draft' | 'submitted' | 'returned'>;
  /** Reported progress (0..1): never counted until certified. */
  progress: number;
  mine: boolean;
}

export interface MilestoneRow {
  id: string;
  ref: string;
  projectId: string;
  key: MilestoneKey;
  /** Share of the project in the current plan, in whole percent (the plan's weights sum to 100). */
  weight: number;
  plannedDate: string;
  /** Certified progress 0..1 (0 until a report is certified). */
  certified: number;
  certifiedAt?: string;
  certifiedByName?: string;
  state: MilestoneState;
  /** Only for people who work the project's milestones (and a maker's own draft). */
  open?: OpenReport;
  href: string;
}

export interface PlanLineView {
  milestoneId: string;
  key: MilestoneKey;
  weight: number;
  plannedDate: string;
}

export interface PlanVersionView {
  n: number;
  state: PlanVersionState;
  /** When it was recorded (baseline) or submitted. */
  at: string;
  /** Absent for the seeded baseline (no person recorded it in this demo). */
  byName?: string;
  /** The maker's reason; "changed" for a reader who only reads construction. */
  reason: string;
  lines?: PlanLineView[];
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
  mine?: boolean;
  /** Seeded baseline: labelled, never an approval. */
  seed?: boolean;
}

export interface ReportSummary {
  id: string;
  ref: string;
  milestoneId: string;
  milestoneKey: MilestoneKey;
  state: ReportState;
  progress: number;
  makerName: string;
  at: string;
  decidedByName?: string;
  mine: boolean;
  href: string;
}

export interface MilestonesView {
  project: ConProjectRef;
  /** The certified, weighted progress of the project (0..1). */
  progress: number;
  completion: string;
  plan: { current: number; versions: PlanVersionView[]; open?: PlanVersionView };
  milestones: MilestoneRow[];
  /** Certified, submitted and returned reports the reader may see, newest first. */
  reports: ReportSummary[];
  /** The reader works this project's milestones (maker or checker): full histories, open reports and revisions. */
  full: boolean;
  can: { manage: boolean; certify: boolean };
  policy: ConstructionPolicy;
}

export interface EvidenceView {
  attached: boolean;
  /** The E.13 document, only when the reader may open it (document.view and the project). */
  document?: { id: string; ref: string; title: string; href: string };
}

export interface ReportView {
  id: string;
  ref: string;
  project: ConProjectRef;
  milestone: { id: string; ref: string; key: MilestoneKey; weight: number; certified: number };
  state: ReportState;
  progress: number;
  /** The milestone's certified progress when the report was made. */
  previous: number;
  evidence: EvidenceView;
  note?: string;
  makerName: string;
  createdAt: string;
  submittedAt?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
  history: ConEvent[];
  mine: boolean;
  can: { attach: boolean; submit: boolean; withdraw: boolean; certify: boolean; return: boolean };
  /** Why the reader may not decide it (their own report, missing evidence …), in words. */
  blocked?: 'own_report' | 'evidence_missing' | 'evidence_not_visible';
  policy: ConstructionPolicy;
}

export interface MilestoneView {
  project: ConProjectRef;
  milestone: MilestoneRow;
  reports: ReportSummary[];
  /** The milestone's line in each plan version the reader may see. */
  plan: Array<{ n: number; state: PlanVersionState; weight: number; plannedDate: string }>;
  history: ConEvent[];
  full: boolean;
  can: { report: boolean };
  policy: ConstructionPolicy;
}

export interface UpdateMedia {
  id: string;
  kind: 'library' | 'upload';
  /** A library photo (fictional, illustrative). */
  imageKey?: ConstructionImageKey;
  /** A demo upload: the prototype keeps its name and size only, never the file. */
  name?: string;
  sizeBytes?: number;
  alt: string;
}

export type UpdateAudience = { kind: 'project' } | { kind: 'tower'; towerId: string; towerName: string };

export interface UpdateSummary {
  id: string;
  ref: string;
  projectId: string;
  projectName: string;
  state: UpdateState;
  /** Null on a tombstone shown to a reader who only reads construction (the content was withdrawn). */
  title: string | null;
  milestoneKey: MilestoneKey;
  audience: UpdateAudience;
  authorName: string;
  /** The state's own date (approved on, withdrawn on, submitted on, last edited). */
  at: string;
  mediaCount: number;
  mine: boolean;
  href: string;
}

export interface UpdatesList {
  projects: ConProjectRef[];
  project?: ConProjectRef;
  /** Each state shown apart; only the states this reader may see are present. */
  groups: Partial<Record<UpdateState, UpdateSummary[]>>;
  states: UpdateState[];
  full: boolean;
  canCreate: boolean;
  policy: ConstructionPolicy;
}

export interface UpdateVersionView {
  n: number;
  at: string;
  byName: string;
  title?: string;
  reason: string;
}

export interface UpdateView {
  id: string;
  ref: string;
  project: ConProjectRef;
  state: UpdateState;
  title?: string;
  body?: string;
  milestoneKey: MilestoneKey;
  audience: UpdateAudience;
  media: UpdateMedia[];
  authorName: string;
  createdAt: string;
  submittedAt?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
  approvedAt?: string;
  withdrawn?: { at: string; byName: string; reason?: string };
  versions: UpdateVersionView[];
  history: ConEvent[];
  mine: boolean;
  full: boolean;
  can: { edit: boolean; submit: boolean; approve: boolean; return: boolean; withdraw: boolean };
  blocked?: 'own_update';
  policy: ConstructionPolicy;
}

/** One rule of the publication audience (E-21's proposed default), stated in words by the screen. */
export const AUDIENCE_RULES = ['verified_buyers', 'booking_in_force', 'tower_only', 'co_buyers_included', 'cancelled_excluded', 'transferred_excluded'] as const;
export type AudienceRule = (typeof AUDIENCE_RULES)[number];

export interface PublicationPreview {
  update: UpdateView;
  /** Exactly what PORTAL-012 would render for a verified buyer if this update were published. */
  buyerView: {
    projectName: string;
    progress: number;
    completion: string;
    milestones: ProjectMilestone[];
    updates: Array<{ id: string; at: string; title: string; body: string; imageKey?: ConstructionImageKey; milestone: MilestoneKey }>;
  };
  /** Rules and a count, never a buyer list (E-21). */
  audience: { rules: AudienceRule[]; scope: UpdateAudience; count: number; source: 'verified_links' };
  /** What buyers would not see: the portal shows one library photo per update and no demo upload. */
  notShown: { libraryPhotos: number; uploads: number };
  policy: ConstructionPolicy;
}

export interface MediaItem {
  kind: 'media';
  id: string;
  updateId: string;
  updateRef: string;
  projectId: string;
  projectName: string;
  milestoneKey: MilestoneKey;
  audience: UpdateAudience;
  title: string;
  media: UpdateMedia;
  approvedAt: string;
  approvedByName: string;
  href: string;
}

export interface MediaTombstone {
  kind: 'tombstone';
  id: string;
  updateId: string;
  updateRef: string;
  projectId: string;
  projectName: string;
  withdrawnAt: string;
  withdrawnByName: string;
  /** Only for people who work the project's updates. */
  reason?: string;
  /** How many media items the update carried (they are no longer shown). */
  mediaCount: number;
  href: string;
}

export interface MediaTimeline {
  projects: ConProjectRef[];
  project?: ConProjectRef;
  items: Array<MediaItem | MediaTombstone>;
  full: boolean;
  policy: ConstructionPolicy;
}

export interface ConDashboardProject {
  project: ConProjectRef;
  progress: number;
  completion: string;
  milestones: MilestoneRow[];
  counts: { complete: number; total: number; awaiting?: number; inReview?: number; approved: number; withdrawn: number; planRevision?: number };
  latest?: UpdateSummary;
  full: boolean;
}

export type ConKpiId = 'complete' | 'awaiting' | 'plan_revision' | 'in_review' | 'approved' | 'withdrawn';

export interface ConstructionDashboard {
  /** The project the dashboard is about (`?project=`, else the reader's first); absent when they see none. */
  selected?: ConDashboardProject;
  /** Every construction project the reader may see, with its certified progress (the chart and its table). */
  portfolio: Array<{ project: ConProjectRef; progress: number; completion: string; complete: number; total: number }>;
  /** Every figure is of the records listed for this reader (never of anything hidden), and opens them. */
  kpis: Array<{ id: ConKpiId; value: number; href: string }>;
  asOf: string;
  canCreate: boolean;
  policy: ConstructionPolicy;
}

export interface ConstructionProjects {
  projects: Array<ConProjectRef & { progress: number; completion: string }>;
  canCreate: boolean;
  policy: ConstructionPolicy;
}

/** PRJ-008: one project's construction, inside the Projects area (the construction part checks its own module). */
export interface ProjectConstructionOverview {
  project: ConProjectRef & { siteName: string };
  construction:
    | { state: 'live'; progress: number; completion: string; milestones: MilestoneRow[]; latest?: UpdateSummary; counts: ConDashboardProject['counts']; full: boolean; canCreate: boolean }
    | { state: 'not_in_plan' | 'no_permission' | 'no_plan' };
  policy: ConstructionPolicy;
}

export interface UpdateOptions {
  projects: Array<ConProjectRef & { milestones: MilestoneKey[] }>;
  images: ConstructionImageKey[];
}

export interface UpdateInput {
  projectId: string;
  audience: { kind: 'project' } | { kind: 'tower'; towerId: string };
  milestoneKey: MilestoneKey;
  title: string;
  body: string;
  media: Array<{ kind: 'library'; imageKey: ConstructionImageKey; alt: string } | { kind: 'upload'; name: string; sizeBytes: number; alt: string }>;
}
