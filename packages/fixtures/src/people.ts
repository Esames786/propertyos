import type { Party, Persona } from '@repo/contracts';
import { alnoorRegisterPeople, invitedPersonaId, invitedPrincipalId, type RegisterPerson } from './identity/register-people';
import { tenantRole } from './role-templates';
import { createRandom, pad } from './seed';

/**
 * Entirely fictional people and companies. Rules (enforced by fixtures.test.ts):
 * - mobile numbers use the unallocated +92 399 prefix;
 * - CNICs start with 9 (not a province code);
 * - e-mail domains are RFC 2606 example.com.
 */
export const TENANT = { id: 'tnt_larkspur', name: 'Larkspur Estates (Demo)' } as const;
/** The owner's maintenance-only client (see tenant-directory.ts). */
export const SHALIMAR = { id: 'tnt_shalimar', name: 'Shalimar Court Residents (Demo)' } as const;
/** A developer with two sites licensed differently (CP2 security correction 2). */
export const CRESCENT_BAY = { id: 'tnt_crescent', name: 'Crescent Bay Developers (Demo)' } as const;
/** A suspended co-operative: financial history readable, everything else paused (CP2 correction 4). */
export const CEDAR_HILLS = { id: 'tnt_cedar', name: 'Cedar Hills Co-operative (Demo)' } as const;
/** The Gate C society: setup and monthly maintenance billing (A7 §C.2). */
export const AL_NOOR = { id: 'tnt_alnoor', name: 'Al-Noor Residency (Demo)' } as const;
/** Gate S.3: the property manager with the rentals add-on on two of its three sites. */
export const RIVERBEND = { id: 'tnt_riverbend', name: 'Riverbend Estate Managers (Demo)' } as const;

import { FIRST_NAMES, LAST_NAMES, URDU_NAMES } from './names';

export { FIRST_NAMES, LAST_NAMES, URDU_NAMES };
const COMPANY_PARTS = [
  ['Silverline', 'Northgate', 'Bluewater', 'Evergreen', 'Summit', 'Crescentview', 'Riverbend', 'Oakfield'],
  ['Traders', 'Holdings', 'Enterprises', 'Associates', 'Ventures', 'Builders'],
] as const;
export const CITIES = ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Sialkot'] as const;

function demoPhone(n: number): string {
  return `+92399${pad(1000000 + n * 7919 % 9000000, 7)}`;
}

function demoCnic(n: number): string {
  return `9${pad(1000 + (n * 37) % 9000, 4)}-${pad(1000000 + n * 104729 % 9000000, 7)}-${n % 10}`;
}

/** Fictional parties for one tenant; the same seed and prefix always give the same people. */
export function generateParties({ seed, count, idPrefix, refPrefix, firstResident }: { seed: number; count: number; idPrefix: string; refPrefix: string; firstResident?: readonly [string, string] }): Party[] {
  const rnd = createRandom(seed);
  const parties: Party[] = [];
  for (let i = 1; i <= count; i++) {
    const id = `${idPrefix}${pad(i, 4)}`;
    const ref = `${refPrefix}${pad(10000 + i, 5)}`;
    const city = rnd.pick(CITIES);
    if (i % 12 === 0) {
      const name = `${rnd.pick(COMPANY_PARTS[0])} ${rnd.pick(COMPANY_PARTS[1])} (Pvt) Ltd`;
      parties.push({
        id, ref, kind: 'company', displayName: name, city,
        phone: demoPhone(i), email: `accounts${i}@example.com`,
      });
      continue;
    }
    const urdu = i % 10 === 3;
    const first = rnd.pick(FIRST_NAMES);
    const last = rnd.pick(LAST_NAMES);
    // Party 1 is the demo resident persona (Usman Tariq): the backoffice and the portal must agree.
    const [given, family] = i === 1 && firstResident ? firstResident : [first, last];
    parties.push({
      id, ref, kind: 'individual',
      displayName: urdu ? URDU_NAMES[(i / 10) % URDU_NAMES.length | 0]! : `${given} ${family}`,
      phone: demoPhone(i),
      email: `${given.toLowerCase()}.${family.toLowerCase()}${i}@example.com`,
      cnic: demoCnic(i),
      city,
    });
  }
  return parties;
}

export const PARTIES: readonly Party[] = generateParties({ seed: 20261026, count: 150, idPrefix: 'pty_', refPrefix: 'CUS-', firstResident: ['Usman', 'Tariq'] });

/** A staff identity's role in its tenant: the role's title and permissions are the person's. */
const holds = (tenantId: string, roleId: string) => {
  const role = tenantRole(tenantId, roleId);
  return { roleId: role.id, roleKey: role.labelKey, permissions: role.permissions };
};

/**
 * Al-Noor residents who can sign in to the customer app (party ids are the society register's, see
 * society/model.ts; the links they hold are in datasets.ts).
 */
export const ALNOOR_RESIDENTS = [
  { id: 'alnoor_resident_a101', principalId: 'usr_anr_r0001', name: 'Kamran Siddiqui', email: 'kamran.siddiqui@example.com', partyId: 'pty_anr_0001', roleKey: 'common:persona.owner_resident', flats: ['A-101'] },
  { id: 'alnoor_tenant_a102', principalId: 'usr_anr_r0002', name: 'Sana Iqbal', email: 'sana.iqbal@example.com', partyId: 'pty_anr_0003', roleKey: 'common:persona.tenant_payer', flats: ['A-102'] },
  { id: 'alnoor_owner_a201', principalId: 'usr_anr_r0003', name: 'Rabia Hashmi', email: 'rabia.hashmi@example.com', partyId: 'pty_anr_0010', roleKey: 'common:persona.owner_resident', flats: ['A-201', 'A-202'] },
  { id: 'alnoor_tenant_a202', principalId: 'usr_anr_r0004', name: 'Junaid Akhtar', email: 'junaid.akhtar@example.com', partyId: 'pty_anr_0011', roleKey: 'common:persona.tenant_payer', flats: ['A-202'] },
] as const satisfies ReadonlyArray<{ id: Persona['id']; principalId: string; name: string; email: string; partyId: string; roleKey: string; flats: readonly string[] }>;

export const PERSONAS: readonly Persona[] = [
  {
    id: 'manager',
    tenantId: TENANT.id,
    principalId: 'usr_lsp_0001',
    app: 'backoffice',
    displayName: 'Nadia Rahman',
    email: 'nadia.rahman@example.com',
    ...holds(TENANT.id, 'administration'),
    projectScope: 'all',
  },
  {
    id: 'sales',
    tenantId: TENANT.id,
    principalId: 'usr_lsp_0002',
    app: 'backoffice',
    displayName: 'Bilal Ahmed',
    email: 'bilal.ahmed@example.com',
    ...holds(TENANT.id, 'sales'),
    projectScope: ['prj_heights'],
  },
  {
    id: 'finance',
    tenantId: TENANT.id,
    principalId: 'usr_lsp_0003',
    app: 'backoffice',
    displayName: 'Farah Javed',
    email: 'farah.javed@example.com',
    ...holds(TENANT.id, 'finance'),
    projectScope: 'all',
  },
  // Gate E.0 (owner decision E-06, conservative default): Larkspur's maker-checker holders for the developer
  // ERP. Each holds a Larkspur role of its own (role-templates.ts LARKSPUR_ERP_ROLES); every pair is split
  // between two of them, so nobody approves, posts or activates what they prepared. All four are fictional.
  { id: 'lsp_sales_manager', tenantId: TENANT.id, principalId: 'usr_lsp_0004', app: 'backoffice', displayName: 'Hamza Rashid', email: 'hamza.rashid@example.com', ...holds(TENANT.id, 'sales_manager'), projectScope: 'all' },
  { id: 'lsp_project_manager', tenantId: TENANT.id, principalId: 'usr_lsp_0005', app: 'backoffice', displayName: 'Mehwish Kazmi', email: 'mehwish.kazmi@example.com', ...holds(TENANT.id, 'project_manager'), projectScope: 'all' },
  { id: 'lsp_accounts', tenantId: TENANT.id, principalId: 'usr_lsp_0006', app: 'backoffice', displayName: 'Faiza Noor', email: 'faiza.noor@example.com', ...holds(TENANT.id, 'accounts_officer'), projectScope: 'all' },
  { id: 'lsp_finance_controller', tenantId: TENANT.id, principalId: 'usr_lsp_0007', app: 'backoffice', displayName: 'Zubair Ansari', email: 'zubair.ansari@example.com', ...holds(TENANT.id, 'finance_controller'), projectScope: 'all' },
  // Wave 1 integration (Issue #25): the two module people kept because their role is a distinct least-privilege
  // one (role-templates.ts). Saad (from E.7) prepares journals and holds no bank permission; Haroon (from E.13)
  // keeps Larkspur Heights' records only. Every other provisional person of E.1/E.2/E.7/E.13 was folded into
  // the four above. Both fictional.
  { id: 'lsp_ledger_clerk', tenantId: TENANT.id, principalId: 'usr_lsp_0008', app: 'backoffice', displayName: 'Saad Hameed', email: 'saad.hameed@example.com', ...holds(TENANT.id, 'ledger_clerk'), projectScope: 'all' },
  { id: 'lsp_records_clerk', tenantId: TENANT.id, principalId: 'usr_lsp_0009', app: 'backoffice', displayName: 'Haroon Qadri', email: 'haroon.qadri@example.com', ...holds(TENANT.id, 'records_clerk'), projectScope: ['prj_heights'] },
  // Gate E.8 (integration candidate; owner decision E-06, provisional): a fictional cost-centre-limited budget
  // holder. Scoped to Larkspur Heights, so of the cost centres he sees only the Heights one (never head office,
  // sales or Gardens). He records Heights expenses and petty-cash counts and drafts the Heights budget.
  { id: 'lsp_budget_holder', tenantId: TENANT.id, principalId: 'usr_lsp_0021', app: 'backoffice', displayName: 'Rehan Saleem', email: 'rehan.saleem@example.com', ...holds(TENANT.id, 'budget_holder'), projectScope: ['prj_heights'] },
  // ---- Gate E.9 (candidate; owner decision E-06, provisional): procurement's fictional people. The officer,
  // approver and matcher work every Larkspur project; the storekeeper receives for Larkspur Heights only (the
  // project-limited receiver of the procurement scope tests).
  // Wave 3 integration (owner decision E-06, provisional): the officer and approver are shown as Sidra Farooq and
  // Taimur Rafiq (E.9 named them Areeba Farooq and Danish Rafiq, the same first names as E.4's Areeba Shaikh and
  // Danish Malik). Display names and fixture e-mails only: ids, persona keys and roles are unchanged.
  { id: 'lsp_procurement_officer', tenantId: TENANT.id, principalId: 'usr_lsp_0040', app: 'backoffice', displayName: 'Sidra Farooq', email: 'sidra.farooq@example.com', ...holds(TENANT.id, 'procurement_officer'), projectScope: 'all' },
  { id: 'lsp_procurement_approver', tenantId: TENANT.id, principalId: 'usr_lsp_0041', app: 'backoffice', displayName: 'Taimur Rafiq', email: 'taimur.rafiq@example.com', ...holds(TENANT.id, 'procurement_approver'), projectScope: 'all' },
  { id: 'lsp_storekeeper', tenantId: TENANT.id, principalId: 'usr_lsp_0042', app: 'backoffice', displayName: 'Yasir Nawaz', email: 'yasir.nawaz@example.com', ...holds(TENANT.id, 'storekeeper'), projectScope: ['prj_heights'] },
  { id: 'lsp_invoice_matcher', tenantId: TENANT.id, principalId: 'usr_lsp_0043', app: 'backoffice', displayName: 'Sobia Hanif', email: 'sobia.hanif@example.com', ...holds(TENANT.id, 'invoice_matcher'), projectScope: 'all' },
  // ---- end Gate E.9 ----
  // ---- Gate E.10 (candidate; owner decision E-06, provisional): three fictional construction people. The site
  // engineer works Larkspur Heights only (he never sees Larkspur Gardens); the certifying engineer and the
  // communications reviewer check every project. Each holds one new Larkspur role (role-templates.ts). ----
  { id: 'lsp_site_engineer', tenantId: TENANT.id, principalId: 'usr_lsp_0030', app: 'backoffice', displayName: 'Adeel Shafiq', email: 'adeel.shafiq@example.com', ...holds(TENANT.id, 'site_engineer'), projectScope: ['prj_heights'] },
  { id: 'lsp_certifying_engineer', tenantId: TENANT.id, principalId: 'usr_lsp_0031', app: 'backoffice', displayName: 'Rabia Siddiq', email: 'rabia.siddiq@example.com', ...holds(TENANT.id, 'certifying_engineer'), projectScope: 'all' },
  { id: 'lsp_comms_reviewer', tenantId: TENANT.id, principalId: 'usr_lsp_0032', app: 'backoffice', displayName: 'Kamil Hashmi', email: 'kamil.hashmi@example.com', ...holds(TENANT.id, 'communications_reviewer'), projectScope: 'all' },
  // ---- end Gate E.10 ----
  // ---- Gate E.4 (candidate; owner decision E-06, provisional): holds and reservations, both fictional ----
  // Areeba Shaikh, sales executive: works her own leads (assigned to her or created by her), holds units for them and
  // converts her own active hold into a reservation, records the token proof and cancels with a reason. Never
  // verifies evidence (E-12, E.6). Danish Malik, sales supervisor: releases a colleague's hold with a reason
  // (E-11's override); he never holds units himself and sees no lead he is not assigned.
  { id: 'lsp_sales_executive', tenantId: TENANT.id, principalId: 'usr_lsp_0050', app: 'backoffice', displayName: 'Areeba Shaikh', email: 'areeba.shaikh@example.com', ...holds(TENANT.id, 'sales_executive'), projectScope: 'all' },
  { id: 'lsp_sales_supervisor', tenantId: TENANT.id, principalId: 'usr_lsp_0051', app: 'backoffice', displayName: 'Danish Malik', email: 'danish.malik@example.com', ...holds(TENANT.id, 'sales_supervisor'), projectScope: 'all' },
  // ---- end Gate E.4 ----
  {
    id: 'resident',
    tenantId: TENANT.id,
    principalId: 'usr_lsp_c0001',
    app: 'customer',
    displayName: 'Usman Tariq',
    roleKey: 'common:persona.resident',
    email: 'usman.tariq@example.com',
    permissions: ['portal.use'],
    projectScope: ['prj_heights'],
    partyId: 'pty_0001',
  },
  // Shalimar Court Residents (Demo) licenses only core + maintenance (Gate B checkpoint 2). Its own
  // "Facility manager" role is generous on purpose: licensing, not the role, keeps developer modules away.
  {
    id: 'facility_manager',
    tenantId: SHALIMAR.id,
    principalId: 'usr_shc_0001',
    app: 'backoffice',
    displayName: 'Saima Akram',
    email: 'saima.akram@example.com',
    ...holds(SHALIMAR.id, 'facility_manager'),
    projectScope: 'all',
  },
  // Crescent Bay Developers (Demo): its administration role; the per-site licence decides what each
  // site shows (Plaza inventory is never reachable, whatever the role).
  {
    id: 'cb_manager',
    tenantId: CRESCENT_BAY.id,
    principalId: 'usr_cbd_0001',
    app: 'backoffice',
    displayName: 'Zain Abbasi',
    email: 'zain.abbasi@example.com',
    ...holds(CRESCENT_BAY.id, 'administration'),
    projectScope: 'all',
  },
  // Cedar Hills Co-operative (Demo) is suspended: its treasurer can still read financial history.
  {
    id: 'cedar_treasurer',
    tenantId: CEDAR_HILLS.id,
    principalId: 'usr_chc_0001',
    app: 'backoffice',
    displayName: 'Haris Mirza',
    email: 'haris.mirza@example.com',
    ...holds(CEDAR_HILLS.id, 'treasurer'),
    projectScope: 'all',
  },
  {
    id: 'society_admin',
    tenantId: SHALIMAR.id,
    principalId: 'usr_shc_0002',
    app: 'backoffice',
    displayName: 'Adnan Malik',
    email: 'adnan.malik@example.com',
    ...holds(SHALIMAR.id, 'administrator'),
    projectScope: 'all',
  },
  // Al-Noor Residency (Demo): the building manager prepares, the committee treasurer approves
  // (maker-checker by principal), and the security guard sees no billing at all (A4 §9).
  {
    id: 'alnoor_manager',
    tenantId: AL_NOOR.id,
    principalId: 'usr_anr_0001',
    app: 'backoffice',
    displayName: 'Imran Qureshi',
    email: 'imran.qureshi@example.com',
    ...holds(AL_NOOR.id, 'manager'),
    projectScope: 'all',
  },
  {
    id: 'alnoor_treasurer',
    tenantId: AL_NOOR.id,
    principalId: 'usr_anr_0002',
    app: 'backoffice',
    displayName: 'Ayesha Malik',
    email: 'ayesha.malik@example.com',
    ...holds(AL_NOOR.id, 'treasurer'),
    projectScope: 'all',
  },
  {
    id: 'alnoor_guard',
    tenantId: AL_NOOR.id,
    principalId: 'usr_anr_0003',
    app: 'backoffice',
    displayName: 'Shahid Hussain',
    email: 'shahid.hussain@example.com',
    ...holds(AL_NOOR.id, 'security'),
    projectScope: 'all',
  },
  // Gate D.1: the committee's honorary secretary administers the workspace. She is also the owner of
  // A-201 and A-202 (resident app, alnoor_owner_a201): one person, the same principal, two apps.
  {
    id: 'alnoor_admin',
    tenantId: AL_NOOR.id,
    principalId: 'usr_anr_r0003',
    app: 'backoffice',
    displayName: 'Rabia Hashmi',
    email: 'rabia.hashmi@example.com',
    ...holds(AL_NOOR.id, 'administrator'),
    projectScope: 'all',
  },
  {
    id: 'alnoor_accounts',
    tenantId: AL_NOOR.id,
    principalId: 'usr_anr_0004',
    app: 'backoffice',
    displayName: 'Saba Javed',
    email: 'saba.javed@example.com',
    ...holds(AL_NOOR.id, 'accounts_officer'),
    projectScope: 'all',
  },
  // Gate D.2: the maintenance supervisor triages and assigns repairs; the electrician sees and moves
  // only the work orders assigned to him (the server filters them, whatever the address asks).
  {
    id: 'alnoor_maintenance',
    tenantId: AL_NOOR.id,
    principalId: 'usr_anr_0005',
    app: 'backoffice',
    displayName: 'Naveed Anjum',
    email: 'naveed.anjum@example.com',
    ...holds(AL_NOOR.id, 'maintenance'),
    projectScope: 'all',
  },
  {
    id: 'alnoor_technician',
    tenantId: AL_NOOR.id,
    principalId: 'usr_anr_0006',
    app: 'backoffice',
    displayName: 'Waqas Ali',
    email: 'waqas.ali@example.com',
    ...holds(AL_NOOR.id, 'technician'),
    projectScope: 'all',
  },
  // Gate S.3: Riverbend Estate Managers (Demo). Every maker-checker pair of the rentals add-on sits with
  // two different people (see role-templates.ts). All four are fictional.
  { id: 'rb_director', tenantId: RIVERBEND.id, principalId: 'usr_rb_0001', app: 'backoffice', displayName: 'Faisal Butt', email: 'faisal.butt@example.com', ...holds(RIVERBEND.id, 'administrator'), projectScope: 'all' },
  { id: 'rb_manager', tenantId: RIVERBEND.id, principalId: 'usr_rb_0002', app: 'backoffice', displayName: 'Sadia Rauf', email: 'sadia.rauf@example.com', ...holds(RIVERBEND.id, 'manager'), projectScope: 'all' },
  { id: 'rb_finance', tenantId: RIVERBEND.id, principalId: 'usr_rb_0003', app: 'backoffice', displayName: 'Naila Haider', email: 'naila.haider@example.com', ...holds(RIVERBEND.id, 'treasurer'), projectScope: 'all' },
  { id: 'rb_accounts', tenantId: RIVERBEND.id, principalId: 'usr_rb_0004', app: 'backoffice', displayName: 'Usman Ghani', email: 'usman.ghani@example.com', ...holds(RIVERBEND.id, 'accounts_officer'), projectScope: 'all' },
  // Two fictional landlords and one lessee (customer app). A landlord reaches only the let properties
  // their verified, in-force links and the owner register give them (Rule R, PORTAL-037); the lessee
  // holds no landlord link at all.
  { id: 'rb_landlord_tahira', tenantId: RIVERBEND.id, principalId: 'usr_rb_c0001', app: 'customer', displayName: 'Tahira Rehman', roleKey: 'common:persona.landlord', email: 'tahira.rehman@example.com', permissions: ['portal.use'], projectScope: 'all', partyId: 'pty_rb_0001' },
  { id: 'rb_landlord_kashif', tenantId: RIVERBEND.id, principalId: 'usr_rb_c0002', app: 'customer', displayName: 'Kashif Mirza', roleKey: 'common:persona.landlord_company', email: 'kashif.mirza@example.com', permissions: ['portal.use'], projectScope: 'all', partyId: 'pty_rb_0002' },
  { id: 'rb_tenant_adeel', tenantId: RIVERBEND.id, principalId: 'usr_rb_c0003', app: 'customer', displayName: 'Adeel Shah', roleKey: 'common:persona.lessee', email: 'adeel.shah@example.com', permissions: ['portal.use'], projectScope: 'all', partyId: 'pty_rb_0010' },
  // Al-Noor residents (customer app). Each sees only what their verified links reach and, within a
  // shared account, only the flats they are liable for (per-unit liability, A2 §4.5).
  ...ALNOOR_RESIDENTS.map(
    (r): Persona => ({
      id: r.id,
      tenantId: AL_NOOR.id,
      principalId: r.principalId,
      app: 'customer',
      displayName: r.name,
      roleKey: r.roleKey,
      email: r.email,
      permissions: ['portal.use'],
      projectScope: 'all',
      partyId: r.partyId,
    }),
  ),
];

/**
 * Gate D.1: every other person of the Al-Noor register as a resident identity. They are not offered
 * on the demo sign-in page (unlisted): they join by invitation (AUTH-007) and sign in with their
 * phone and a one-time code (AUTH-006). The mock server lets them in only while their portal access
 * is active and their link is verified.
 */
const FEATURED_PARTIES = new Set<string>(ALNOOR_RESIDENTS.map((r) => r.partyId));
const roleKeyOf = (p: RegisterPerson) => {
  const roles = new Set(p.flats.flatMap((f) => f.roles));
  if (roles.has('owner') && roles.has('occupant')) return 'common:persona.owner_resident';
  if (roles.has('owner')) return 'common:persona.owner';
  return roles.has('payer') ? 'common:persona.tenant_payer' : 'common:persona.tenant';
};
export const INVITED_RESIDENT_PERSONAS: readonly Persona[] = alnoorRegisterPeople()
  .filter((p) => !FEATURED_PARTIES.has(p.partyId))
  .map((p) => ({
    id: invitedPersonaId(p.partyId),
    tenantId: AL_NOOR.id,
    principalId: invitedPrincipalId(p.partyId),
    app: 'customer' as const,
    displayName: p.name,
    roleKey: roleKeyOf(p),
    email: p.email,
    permissions: ['portal.use'] as const,
    projectScope: 'all' as const,
    partyId: p.partyId,
    unlisted: true,
  }));

/** Prototype only: the featured residents' fictional numbers, offered on phone sign-in (AUTH-006). */
export function demoSignInNumbers(): Array<{ name: string; phone: string }> {
  const people = alnoorRegisterPeople();
  return ALNOOR_RESIDENTS.flatMap((r) => {
    const phone = people.find((p) => p.partyId === r.partyId)?.phone;
    return phone ? [{ name: r.name, phone }] : [];
  });
}

/** Every demo identity, including residents who join by invitation. */
export const ALL_PERSONAS: readonly Persona[] = [...PERSONAS, ...INVITED_RESIDENT_PERSONAS];

/** Tenants that have backoffice demo identities. */
export const BACKOFFICE_TENANTS = [TENANT, CRESCENT_BAY, SHALIMAR, CEDAR_HILLS, AL_NOOR, RIVERBEND] as const;
/** Tenants that have customer-app (resident) demo identities. */
export const CUSTOMER_TENANTS = [TENANT, AL_NOOR, RIVERBEND] as const;

export function findPersona(id: string | null | undefined): Persona | undefined {
  return ALL_PERSONAS.find((p) => p.id === id);
}
