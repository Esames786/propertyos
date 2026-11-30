/**
 * ILLUSTRATIVE permission catalogue for the UI prototype only (Stage 0 conflict C17).
 * The register lists permissions as "TBD per role/scope"; the authoritative model is decided in
 * Stage 7 and enforced by the backend. Hiding UI is never a security control.
 */
export const PERMISSIONS = [
  'project.context.use',
  'quickcreate.use',
  'lead.view',
  'lead.create',
  'visit.schedule',
  'unit.view',
  'unit.hold',
  'quote.create',
  'customer.view',
  'booking.view',
  'invoice.view',
  'payment.receive',
  'finance.evidence.review',
  'expense.create',
  'supplier.view',
  'procurement.view',
  'hr.view',
  // Gate S.2a: distinct staff-data, attendance and roster actions (no payroll permission).
  'hr.manage',
  'shifts.manage',
  'attendance.record',
  'attendance.adjust',
  'leave.manage',
  'hr.documents.manage',
  // Staff advances and loans (HR-007/008): a financial scope apart from hr.view. Requesting and
  // approving are separate so maker-checker can be held by different people.
  'hr.advances.manage',
  'hr.advances.approve',
  // Gate S.2b: the optional payroll add-on (V3.2 matrix §5.2). Seeing pay is apart from hr.view;
  // preparing (periods, runs, instructions) and approving are split so maker-checker holds.
  'payroll.view',
  'payroll.prepare',
  'payroll.approve',
  'operations.view',
  'residents.view',
  'reports.view',
  'admin.view',
  'portal.use',
  'construction.view',
  'workorder.update',
  'visitors.manage',
  // Society setup and monthly billing (Gate C.1). Preparing, approving and posting are separate
  // permissions so maker-checker can be held by different roles.
  'site.view',
  'site.manage',
  'opening_balance.import',
  'opening_balance.approve',
  'charges.manage',
  'billing_run.view',
  'billing_run.create',
  'billing_run.approve',
  'billing_run.post',
  'credit_note.create',
  // Collections (Gate C.2): verifying proofs and receiving cash stay with finance; the collection
  // account, method rules and posting policy are configured by one person and approved by another.
  'collections.view',
  'bank.view',
  'bank.reconcile',
  'beneficiary.manage',
  'beneficiary.approve',
  'payment_methods.manage',
  'billing_policy.manage',
  'liability.approve',
  // Settling a proof against a partly matching bank line: approved by someone other than the requester.
  'payment_exception.approve',
  // Gate D.1: resident portal access, data and privacy, sessions, organisation colours.
  'portal_access.view',
  'portal_access.invite',
  'data_export.request',
  'data_export.approve',
  'privacy.requests.manage',
  'sessions.manage',
  'admin.branding',
  // Gate S.1: society finance and governance. Each maker-checker pair is split across roles
  // (prepare/approve, create/approve, collect/confirm); approval policies decide who approves what.
  'cashbook.view',
  'cash_voucher.prepare',
  'cash_voucher.approve',
  'funds_transfer.create',
  'funds_transfer.approve',
  'settlement_exception.approve',
  'cheque.manage',
  'payment.batch.confirm',
  'period.close',
  'reminders.manage',
  'reminders.send',
  'committee.view',
  'committee.manage',
  'approval.view',
  'approval.decide',
  'approval_policy.manage',
  'transfer.review',
  'transfer.approve',
  'clearance.issue',
  // Gate D.2: resident operations. Triage and assignment are separate from a technician's own work
  // orders; publishing official notices is separate from reading the residents register.
  'maintenance.manage',
  'issues.view',
  'issues.manage',
  'issues.moderate',
  'visitors.view',
  'parking.view',
  'vehicles.approve',
  'amenities.manage',
  'notices.publish',
  'messages.send',
  'merchant.manage',
  // V3.2 Gate D.3: the two optional, site-licensed community modules.
  'chat.use',
  'chat.groups.manage',
  'chat.moderate',
  'directory.manage',
  'polls.manage',
  'resources.publish',
  'marketplace.moderate',
  // Gate S.3: the optional, site-licensed rentals add-on (V3.2 matrix §5.2). Each maker-checker pair is
  // split: drafting and activating a lease, preparing and approving a rent roll, preparing and approving
  // an owner payout instruction, drafting and approving a management agreement version. Reading an owner
  // statement never publishes it: issuing one to the landlord is its own permission (Issue #17, R4).
  'lease.view',
  'lease.manage',
  'rent.bill',
  'rent.approve',
  'owner_statement.view',
  'owner_statement.issue',
  'owner_payout.prepare',
  'owner_payout.approve',
  'rentals.configure',
  // ---- Gate E.0 (developer ERP, Wave 1 canonical set; owner decision E-07, conservative names) ----
  // The register's view permissions for E.1/E.2/E.7/E.13, explicit write permissions, and each
  // maker-checker pair split in two (the maker's and the checker's), so the pair can be held by
  // different people. No starter set holds any of them (E-06); see role-templates.ts.
  // E.1 CRM: writing to a lead (activity, status, follow-up; F-3) and assigning leads to people.
  'lead.manage',
  'lead.assign',
  // E.2 projects and inventory: reading projects; drafting project setup (maker) and activating it
  // (checker); allocating and releasing storage and other inventory records.
  'project.view',
  'project.manage',
  'project.approve',
  'inventory.manage',
  // E.7 accounting and banking: reading the ledger; the chart of accounts and posting rules (draft →
  // approval); journals (create → approve → post, the poster never the maker); statement imports
  // (import → approval). Period close stays `period.close` (one lock per entity, shared with the cashbook).
  'gl.view',
  'gl.manage',
  'gl.approve',
  'journal.create',
  'journal.approve',
  'gl.post',
  'bank.import',
  'bank.import.approve',
  // E.13 documents: reading (always also limited by the linked record), demo-only uploads and new
  // versions, and versioned templates and policies (draft → approval).
  'document.view',
  'document.upload',
  'document_template.manage',
  'document_template.approve',
  // ---- end Gate E.0 ----
  // ---- Gate E.3 (integration candidate) ----
  // Developer commercial pricing: payment-plan preview and the creator-private draft families
  // (COM-001…005). No role or persona holds it (draft-only; no policy is active).
  'pricing.manage',
  // ---- end Gate E.3 ----
  // ---- Gate E.8 (integration candidate) ----
  // Payables and expenses (owner decision E-07, provisional; conservative names). `supplier.view` and
  // `expense.create` already exist; reading expenses needs the register's `expense.view` (a new permission),
  // and every maker-checker pair is split in two. No starter set holds any of them (E-06); Larkspur's own
  // roles do (role-templates.ts, provisional owner decision D-INT-07).
  // Maker: suppliers, supplier bills (draft, submit, cancel), utility bills and payment instructions.
  'supplier.manage',
  // Checkers: approve or reject a supplier bill; approve a payment instruction (never a settlement).
  'supplier_bill.approve',
  'supplier_payment.approve',
  // Expenses, claims, petty cash and budgets: reading needs expense.view; expense.create (existing) is the
  // maker; expense.approve the checker (and the petty-cash witness); budgets are drafted and approved apart.
  'expense.view',
  'expense.approve',
  'budget.manage',
  'budget.approve',
  // ---- end Gate E.8 ----
  // ---- Gate E.9 (candidate) ----
  // Procurement (owner decision E-07, provisional; conservative names). `procurement.view` (existing) reads the
  // area; every maker-checker pair is split in two. No starter set and no existing person holds any of them
  // (E-06): only new fictional Larkspur people do (role-templates.ts GATE_E9_ROLES).
  // Maker: purchase requests, RFQs, supplier quotes, the quote selection, purchase orders and amendments.
  'procurement.manage',
  // Checkers: approve a purchase request; approve a purchase order or an amendment (never one's own).
  'purchase_request.approve',
  'purchase_order.approve',
  // Records goods and service receipts against issued purchase orders (never above the ordered quantity).
  'goods_receipt.record',
  // Matches a supplier bill (E.8) to a purchase order and its receipts, and raises a match exception.
  'procurement.match',
  // Checker: approves a three-way match exception someone else raised (owner decision E-31: zero tolerance).
  'match_exception.approve',
  // ---- end Gate E.9 ----
  // ---- Gate E.10 (candidate) ----
  // Construction (owner decision E-07, provisional; conservative names). `construction.view` already exists and
  // reads the area; every maker-checker pair is split in two. No starter set and no existing role or person holds
  // any of them (E-06): three new fictional Larkspur people do (role-templates.ts).
  // Maker: milestone plan revisions, progress reports (with an evidence document) and construction updates.
  'construction.manage',
  // Checkers: approve a plan revision and certify a progress report (never their own); approve an update for
  // publication or return it (never their own). Publishing to buyers stays off (E-21).
  'construction.certify',
  'construction.publication.approve',
  // ---- end Gate E.10 ----
  // ---- Gate E.4 (candidate) ----
  // Holds and reservations (owner decisions E-07 and E-11/E-12, provisional; conservative names). Holding and
  // releasing one's own hold stay `unit.hold`; reading stays `lead.view`. No starter set and no existing
  // role or person holds either new permission (E-06): two new fictional Larkspur people do (role-templates.ts).
  // Override: release a colleague's active hold, with a mandatory reason (E-11's "override with reason"). The
  // pair is split: no holder of unit.hold holds this (foundation.test.ts).
  'unit.hold.override',
  // Reservation maker: convert one's own active hold into a reservation, record a token proof (a demo document,
  // "awaiting bank evidence"), cancel with a reason. The checker side (verifying bank evidence, E-12) is E.6's
  // staff verification, not built: nobody holding this also holds finance.evidence.review (foundation.test.ts).
  'reservation.manage',
  // ---- end Gate E.4 ----
  // Platform HQ (central plane, V3.1). Operators are a separate principal type from tenant staff.
  'platform.dashboard.view',
  'platform.tenants.view',
  'platform.tenants.create',
  'platform.tenants.lifecycle',
  'platform.catalog.view',
  'platform.grants.manage',
  'platform.pricing.view',
  'platform.pricing.simulate',
  'platform.contracts.manage',
  'platform.contracts.approve',
  'platform.usage.view',
  'platform.preview.use',
  'platform.audit.view',
  'platform.requests.manage',
  // Supreme Admin: draft and schedule versions of rate cards, policies, the catalogue and signup rules.
  'platform.config.manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];
