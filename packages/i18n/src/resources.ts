import enA11y from '../locales/en-PK/a11y.json';
import enCommon from '../locales/en-PK/common.json';
import enDashboard from '../locales/en-PK/dashboard.json';
import enErrors from '../locales/en-PK/errors.json';
import enForms from '../locales/en-PK/forms.json';
import enHelp from '../locales/en-PK/help.json';
import enLab from '../locales/en-PK/lab.json';
import enNav from '../locales/en-PK/nav.json';
import enOnboarding from '../locales/en-PK/onboarding.json';
import enStatus from '../locales/en-PK/status.json';
import enStart from '../locales/en-PK/start.json';
import enCrm from '../locales/en-PK/crm.json';
import enPortal from '../locales/en-PK/portal.json';
import enPlatform from '../locales/en-PK/platform.json';
import enWorkspace from '../locales/en-PK/workspace.json';
import enSites from '../locales/en-PK/sites.json';
import enBilling from '../locales/en-PK/billing.json';
import enCollections from '../locales/en-PK/collections.json';
import enDues from '../locales/en-PK/dues.json';
import enIdentity from '../locales/en-PK/identity.json';
import enFinance from '../locales/en-PK/finance.json';
import enGovernance from '../locales/en-PK/governance.json';
import enOperations from '../locales/en-PK/operations.json';
import enCommunity from '../locales/en-PK/community.json';
import enHr from '../locales/en-PK/hr.json';
import enPayroll from '../locales/en-PK/payroll.json';
import enRentals from '../locales/en-PK/rentals.json';
// Gate E.1 (provisional; reconcile with E.0 at Wave 1 integration): the CRM pipeline and visits.
import enSales from '../locales/en-PK/sales.json';
// Gate E.2 (provisional; reconcile with E.0 at Wave 1 integration): projects and inventory.
import enProjects from '../locales/en-PK/projects.json';
// Gate E.7 (provisional; reconcile at Wave 1 integration): the developer ledger and bank import.
import enLedger from '../locales/en-PK/ledger.json';
// Gate E.13 (provisional; reconcile with E.0 at Wave 1 integration): documents and templates.
import enDocuments from '../locales/en-PK/documents.json';
import urA11y from '../locales/ur-PK/a11y.json';
import urCommon from '../locales/ur-PK/common.json';
import urDashboard from '../locales/ur-PK/dashboard.json';
import urErrors from '../locales/ur-PK/errors.json';
import urForms from '../locales/ur-PK/forms.json';
import urHelp from '../locales/ur-PK/help.json';
import urLab from '../locales/ur-PK/lab.json';
import urNav from '../locales/ur-PK/nav.json';
import urOnboarding from '../locales/ur-PK/onboarding.json';
import urStatus from '../locales/ur-PK/status.json';
import urStart from '../locales/ur-PK/start.json';
import urCrm from '../locales/ur-PK/crm.json';
import urPortal from '../locales/ur-PK/portal.json';
import urPlatform from '../locales/ur-PK/platform.json';
import urWorkspace from '../locales/ur-PK/workspace.json';
import urSites from '../locales/ur-PK/sites.json';
import urBilling from '../locales/ur-PK/billing.json';
import urCollections from '../locales/ur-PK/collections.json';
import urDues from '../locales/ur-PK/dues.json';
import urIdentity from '../locales/ur-PK/identity.json';
import urFinance from '../locales/ur-PK/finance.json';
import urGovernance from '../locales/ur-PK/governance.json';
import urOperations from '../locales/ur-PK/operations.json';
import urCommunity from '../locales/ur-PK/community.json';
import urHr from '../locales/ur-PK/hr.json';
import urPayroll from '../locales/ur-PK/payroll.json';
import urRentals from '../locales/ur-PK/rentals.json';
import urSales from '../locales/ur-PK/sales.json';
// Gate E.2 (provisional).
import urProjects from '../locales/ur-PK/projects.json';
import urLedger from '../locales/ur-PK/ledger.json';
import urDocuments from '../locales/ur-PK/documents.json';
// ---- Gate E.3 (integration candidate) ----
import enPricing from '../locales/en-PK/pricing.json';
import urPricing from '../locales/ur-PK/pricing.json';
// ---- end Gate E.3 ----
// ---- Gate E.8 (integration candidate) ----
import enPayables from '../locales/en-PK/payables.json';
import urPayables from '../locales/ur-PK/payables.json';
// ---- end Gate E.8 ----
// ---- Gate E.9 (candidate) ----
import enProcurement from '../locales/en-PK/procurement.json';
import urProcurement from '../locales/ur-PK/procurement.json';
// ---- end Gate E.9 ----
// ---- Gate E.10 (candidate) ----
import enConstruction from '../locales/en-PK/construction.json';
import urConstruction from '../locales/ur-PK/construction.json';
// ---- end Gate E.10 ----
// ---- Gate E.4 (candidate) ----
import enReservations from '../locales/en-PK/reservations.json';
import urReservations from '../locales/ur-PK/reservations.json';
// ---- end Gate E.4 ----

export const NAMESPACES = [
  'common',
  'nav',
  'forms',
  'errors',
  'status',
  'help',
  'onboarding',
  'a11y',
  'lab',
  'dashboard',
  'start',
  'crm',
  'portal',
  'platform',
  'workspace',
  'sites',
  'billing',
  'collections',
  'dues',
  'identity',
  // Gate S.1: society finance (cashbook, accounts, transfers, collections) and governance (approvals, committee, reminders, transfers of ownership).
  'finance',
  'governance',
  // Gate D.2: resident operations (maintenance and community issues, visitors and the gate, vehicles, notices).
  'operations',
  // Gate D.3: community chat, the Community home, local services, polls and resources.
  'community',
  // Gate S.2a: society staff (employees, roster, attendance, leave, documents, advances and loans).
  'hr',
  // Gate S.2b: society payroll (periods, runs, pay breakdown, finalisation, disbursement, accounting).
  'payroll',
  // Gate S.3: rentals (leases, rent roll, owner statements and payouts, settings, the landlord view).
  'rentals',
  // Gate E.1 (provisional): opportunities, lead assignment, the site-visit calendar and the visit workspace.
  'sales',
  // Gate E.2 (provisional; reconcile with E.0 at Wave 1 integration): projects and inventory.
  'projects',
  // Gate E.7 (provisional): developer ledger (chart, journals, reports, periods, posting rules) and bank import.
  'ledger',
  // Gate E.13 (provisional): documents, document versions and templates and policies (DOC-002…006).
  'documents',
  // ---- Gate E.3 (integration candidate) ----
  // Unit price history and pricing drafts (INV-006, INV-007, COM-001…005).
  'pricing',
  // ---- end Gate E.3 ----
  'payables', // Gate E.8 (integration candidate): suppliers, payables and expenses (developer ERP)
  'procurement', // Gate E.9 (candidate): purchase requests, RFQs, supplier quotes, purchase orders and receipts
  'construction', // Gate E.10 (candidate): milestones, certification and construction updates (developer ERP)
  'reservations', // Gate E.4 (candidate): unit holds and reservations (CRM-015…018)
] as const;

export type Namespace = (typeof NAMESPACES)[number];

const en = {
  common: enCommon,
  nav: enNav,
  forms: enForms,
  errors: enErrors,
  status: enStatus,
  help: enHelp,
  onboarding: enOnboarding,
  a11y: enA11y,
  lab: enLab,
  dashboard: enDashboard,
  start: enStart,
  crm: enCrm,
  portal: enPortal,
  platform: enPlatform,
  workspace: enWorkspace,
  sites: enSites,
  billing: enBilling,
  collections: enCollections,
  dues: enDues,
  identity: enIdentity,
  finance: enFinance,
  governance: enGovernance,
  operations: enOperations,
  community: enCommunity,
  hr: enHr,
  payroll: enPayroll,
  rentals: enRentals,
  sales: enSales,
  projects: enProjects,
  ledger: enLedger,
  documents: enDocuments,
  // ---- Gate E.3 (integration candidate) ----
  pricing: enPricing,
  // ---- end Gate E.3 ----
  payables: enPayables, // Gate E.8 (integration candidate)
  procurement: enProcurement, // Gate E.9 (candidate)
  construction: enConstruction, // Gate E.10 (candidate)
  reservations: enReservations, // Gate E.4 (candidate)
};

const ur: typeof en = {
  common: urCommon,
  nav: urNav,
  forms: urForms,
  errors: urErrors,
  status: urStatus,
  help: urHelp,
  onboarding: urOnboarding,
  a11y: urA11y,
  lab: urLab,
  dashboard: urDashboard,
  start: urStart,
  crm: urCrm,
  portal: urPortal,
  platform: urPlatform,
  workspace: urWorkspace,
  sites: urSites,
  billing: urBilling,
  collections: urCollections,
  dues: urDues,
  identity: urIdentity,
  finance: urFinance,
  governance: urGovernance,
  operations: urOperations,
  community: urCommunity,
  hr: urHr,
  payroll: urPayroll,
  rentals: urRentals,
  sales: urSales,
  projects: urProjects,
  ledger: urLedger,
  documents: urDocuments,
  // ---- Gate E.3 (integration candidate) ----
  pricing: urPricing,
  // ---- end Gate E.3 ----
  payables: urPayables, // Gate E.8 (integration candidate)
  procurement: urProcurement, // Gate E.9 (candidate)
  construction: urConstruction, // Gate E.10 (candidate)
  reservations: urReservations, // Gate E.4 (candidate)
};

export const resources = { 'en-PK': en, 'ur-PK': ur };
export type Resources = typeof en;
