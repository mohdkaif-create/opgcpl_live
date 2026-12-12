/** Modules and actions used by role-based access control. Every server action checks these. */
export const MODULES = [
  "dashboard", "measurement", "boq", "survey", "hsc", "dhandera", "billing",
  "accounts", "inventory", "staff", "reports", "admin", "utilities", "operations", "tracking",
] as const;
export const ACTIONS = ["view", "create", "edit", "delete", "approve", "export", "import"] as const;
export type Module = (typeof MODULES)[number];
export type Action = (typeof ACTIONS)[number];

export const MODULE_LABEL: Record<Module, string> = {
  dashboard: "Dashboard", measurement: "Measurement (MB, fittings)", boq: "BOQ & design masters", survey: "Survey",
  hsc: "House Service Connections", dhandera: "Dhandera Work (complaints, consumers)", billing: "Live billing & collections",
  accounts: "Accounts", inventory: "Items / inventory", staff: "Staff, attendance & payroll", reports: "Reports",
  admin: "Admin Control Panel", utilities: "Utilities / Control", operations: "Site operations (DPR, labour)",
  tracking: "Field staff location (live billing)",
};

const all = (m: Module[]) => m.flatMap((mod) => ACTIONS.map((a) => `${mod}:${a}`));
const pick = (mod: Module, acts: Action[]) => acts.map((a) => `${mod}:${a}`);

/** Default permission sets seeded per role; editable afterwards in Admin → Roles & Permissions. */
/** One-line purpose of each default role — shown at Admin → Roles / Access. See docs/ROLES_AND_RESPONSIBILITIES.md. */
export const ROLE_NOTES: Record<string, string> = {
  "Super Admin": "Full access including utilities and backups — keep one account, with the owner or IT.",
  Admin: "Day-to-day administration: users, schemes, masters, corrections and the audit log.",
  "Project Manager": "Owns a scheme: approves measurement, RA bills, HSC and escalations; reads accounts.",
  "Site Engineer": "Field survey with live photo and GPS, measurement, fittings, material and the daily report at site. Cannot approve.",
  Accountant: "Runs the books: invoices, purchases, payments, expenses, cash and bank, GST, payroll.",
  "Store Keeper": "Looks after a godown: material received, issued and returned; keeps stock correct.",
  Surveyor: "Field work: household and meter survey, readings, instant bill and collection.",
  "Data Entry Operator": "Types the backlog — BOQ, consumers and other masters, and old records; approves nothing.",
  "Viewer / Auditor": "Read-only across every module, with report export.",
  Client: "The client's own window: progress, measurements and bills to look at, nothing to change.",
};

export const DEFAULT_ROLES: Record<string, string[]> = {
  "Super Admin": all([...MODULES]),
  Admin: all(MODULES.filter((m) => m !== "utilities")),
  "Project Manager": [
    ...pick("dashboard", ["view"]), ...pick("measurement", ["view", "create", "edit", "approve", "export", "import"]),
    ...pick("boq", ["view", "edit", "export", "import"]), ...pick("survey", ["view", "approve", "export"]),
    ...pick("hsc", ["view", "create", "edit", "approve", "export"]), ...pick("dhandera", ["view", "create", "edit", "approve", "export"]),
    ...pick("billing", ["view", "approve", "export"]), ...pick("accounts", ["view", "export"]), ...pick("inventory", ["view", "approve"]),
    ...pick("staff", ["view", "approve"]), ...pick("reports", ["view", "export"]), ...pick("operations", ["view", "create", "edit", "approve"]),
    ...pick("utilities", ["view"]),
  ],
  "Site Engineer": [
    ...pick("dashboard", ["view"]), ...pick("measurement", ["view", "create", "edit", "export"]), ...pick("boq", ["view"]),
    ...pick("survey", ["view", "create"]),
    ...pick("hsc", ["view", "create", "edit"]), ...pick("inventory", ["view"]), ...pick("operations", ["view", "create", "edit"]),
  ],
  Accountant: [
    ...pick("dashboard", ["view"]), ...all(["accounts", "inventory", "staff"]), ...pick("billing", ["view", "create", "export"]),
    ...pick("reports", ["view", "export"]), ...pick("measurement", ["view"]), ...pick("utilities", ["view"]),
  ],
  "Store Keeper": [...pick("dashboard", ["view"]), ...pick("inventory", ["view", "create", "edit"]), ...pick("measurement", ["view"])],
  Surveyor: [
    ...pick("dashboard", ["view"]), ...pick("survey", ["view", "create"]), ...pick("hsc", ["view", "create"]),
    ...pick("dhandera", ["view", "create"]), ...pick("billing", ["view", "create"]),
  ],
  "Data Entry Operator": [
    ...pick("dashboard", ["view"]), ...pick("measurement", ["view", "create", "import"]), ...pick("survey", ["view", "create", "import"]),
    ...pick("boq", ["view", "create", "edit", "import"]),
    ...pick("hsc", ["view", "create"]), ...pick("dhandera", ["view", "create"]),
  ],
  "Viewer / Auditor": MODULES.map((m) => `${m}:view`).concat(pick("reports", ["export"])),
  // The client sees the work and what it has been billed at, and can take a copy away. It has no
  // sight of what OPG pays its own contractors, of staff, of stock, or of the books.
  Client: [
    ...pick("dashboard", ["view"]),
    ...pick("measurement", ["view", "export"]), ...pick("boq", ["view"]),
    ...pick("billing", ["view", "export"]), ...pick("reports", ["view", "export"]),
    ...pick("dhandera", ["view"]), ...pick("hsc", ["view"]),
  ],
};
