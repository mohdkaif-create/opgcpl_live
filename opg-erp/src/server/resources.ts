import "server-only";
import { db } from "@/lib/db";
import type { Module } from "@/lib/rbac";
import type { CurrentUser } from "@/lib/auth";
import { allowedSchemes } from "@/lib/scope";
import { lookup, type ListKey } from "@/lib/masters";
import { STATE_OPTIONS } from "@/lib/gst";

export type Opt = string | [string, string];
export type FieldDef = {
  name: string; label: string; type?: "text" | "number" | "date" | "select" | "textarea" | "checkbox" | "email" | "tel";
  required?: boolean; options?: Opt[]; optionsFrom?: "schemes" | "customers" | "godowns" | "suppliers" | "contractors"; lookup?: ListKey; list?: boolean; filter?: boolean; search?: boolean; full?: boolean; hint?: string; fmt?: "inr" | "date";
  /** Shown in the list and in the sample file, worked out from other columns. Never stored or imported. */
  computed?: (row: Record<string, unknown>) => unknown;
  /** Stored when the box is left blank — the column's database default, for columns that cannot be empty. */
  empty?: string | number;
};
type Rec = Record<string, unknown> & { id: string };
type Delegate = {
  findMany(a: object): Promise<Rec[]>; count(a: object): Promise<number>; findUnique(a: object): Promise<Rec | null>;
  create(a: object): Promise<Rec>; update(a: object): Promise<Rec>; delete(a: object): Promise<Rec>;
};
export type Resource = { key: string; title: string; singular: string; sub?: string; module: Module; group: string; groupHref?: string; delegate: () => Delegate; fields: FieldDef[]; orderBy?: object; scheme?: boolean; softDelete?: boolean; generate?: (tx: typeof db) => Promise<Record<string, unknown>> };

const d = (x: unknown) => x as Delegate; // narrow adapter over Prisma delegates for the generic engine
const S = (opts: string[]): Opt[] => opts;

export const RESOURCES: Record<string, Resource> = {
  contractors: {
    key: "contractors", title: "Contractors", singular: "Contractor", group: "Admin Control Panel", module: "admin", softDelete: true, delegate: () => d(db.contractor), orderBy: { name: "asc" },
    sub: "The only place contractor names are kept — measurement entry and RA billing pick from this list",
    generate: async () => ({ code: "CON-" + String((await db.contractor.count()) + 1).padStart(3, "0"), active: true }),
    fields: [
      { name: "code", label: "Code", required: true, list: true, search: true }, { name: "name", label: "Contractor name", required: true, list: true, search: true },
      { name: "category", label: "Category", type: "select", lookup: "CONTRACTOR_CATEGORY", list: true, filter: true },
      { name: "phone", label: "Mobile", type: "tel", list: true, search: true }, { name: "email", label: "Email", type: "email" },
      { name: "gstin", label: "GSTIN", list: true, search: true }, { name: "pan", label: "PAN" },
      { name: "address", label: "Address", full: true },
      { name: "active", label: "Active", type: "checkbox", list: true, hint: "Inactive contractors stay on old records but cannot be picked again" },
      { name: "notes", label: "Notes", type: "textarea", full: true },
    ],
  },
  consumers: {
    key: "consumers", title: "Consumer Master", singular: "Consumer", group: "Dhandera Work", module: "dhandera", scheme: true, delegate: () => d(db.consumer), orderBy: { code: "asc" },
    sub: "Consumers created from HSC installation, survey or manual entry",
    generate: async () => ({ code: "DDR-C" + String(1001 + (await db.consumer.count())).padStart(4, "0") }),
    fields: [
      { name: "code", label: "Consumer code", required: true, list: true, search: true }, { name: "schemeId", label: "Scheme", type: "select", optionsFrom: "schemes", required: true },
      { name: "name", label: "Name", required: true, list: true, search: true }, { name: "fatherName", label: "Father / husband", list: true },
      { name: "phone", label: "Phone", type: "tel", list: true, search: true }, { name: "meterNo", label: "Meter no.", list: true, search: true },
      { name: "address", label: "Address", full: true }, { name: "zone", label: "Zone / ward", list: true, filter: true },
      { name: "route", label: "Route", options: S(["Route 1", "Route 2", "Route 3", "Route 4", "Route 5", "Route 6"]), type: "select", list: true, filter: true },
      { name: "category", label: "Category", type: "select", lookup: "CONSUMER_CATEGORY", required: true, list: true, filter: true },
      { name: "connectionSize", label: "Connection size", type: "select", lookup: "CONNECTION_SIZE" },
      { name: "status", label: "Status", type: "select", options: S(["ACTIVE", "INACTIVE", "DISCONNECTED", "METER_FAULTY", "HOUSE_CLOSED"]), required: true, list: true, filter: true },
      { name: "lastReading", label: "Opening / last reading", type: "number", required: true, list: true }, { name: "openingArrears", empty: 0, label: "Opening arrears (₹)", type: "number", fmt: "inr" },
    ],
  },
  parties: {
    key: "parties", title: "Parties", singular: "Party", group: "Accounts", groupHref: "/accounts/parties", module: "accounts", softDelete: true, delegate: () => d(db.party), orderBy: { name: "asc" },
    fields: [
      { name: "name", label: "Party name", required: true, list: true, search: true }, { name: "type", label: "Party type", type: "select", options: [["CUSTOMER", "Customer"], ["SUPPLIER", "Supplier"]], required: true, list: true, filter: true },
      { name: "category", label: "Category", type: "select", lookup: "PARTY_CATEGORY", list: true, filter: true },
      { name: "phone", label: "Mobile", type: "tel", list: true, search: true }, { name: "email", label: "Email", type: "email" },
      { name: "gstin", label: "GSTIN", list: true, search: true, hint: "15 characters — or use Fetch details above" }, { name: "pan", label: "PAN" },
      { name: "state", label: "State", type: "select", options: S(STATE_OPTIONS), required: true, list: true },
      { name: "billingAddress", label: "Billing address", full: true }, { name: "shippingAddress", label: "Shipping address", full: true },
      { name: "openingBalance", empty: 0, label: "Opening balance (₹)", type: "number", hint: "Positive = to collect, negative = to pay" },
      { name: "creditDays", empty: 30, label: "Credit period (days)", type: "number" }, { name: "creditLimit", label: "Credit limit (₹)", type: "number" },
      { name: "contactPerson", label: "Contact person" }, { name: "bankAccountNo", label: "Bank account no." }, { name: "ifsc", label: "IFSC" }, { name: "upi", label: "UPI ID" },
    ],
  },
  items: {
    key: "items", title: "Items / Inventory", singular: "Item", group: "Accounts", groupHref: "/accounts/items", module: "inventory", softDelete: true, delegate: () => d(db.item), orderBy: { name: "asc" },
    generate: async () => ({ code: "ITM-" + String((await db.item.count()) + 1).padStart(4, "0") }),
    fields: [
      { name: "kind", label: "Item type", type: "select", options: [["PRODUCT", "Product"], ["SERVICE", "Service"]], required: true, list: true, filter: true },
      { name: "name", label: "Item name", required: true, list: true, search: true }, { name: "code", label: "Item code / barcode", required: true, list: true, search: true },
      { name: "category", label: "Category", type: "select", lookup: "ITEM_CATEGORY", list: true, filter: true },
      { name: "unit", label: "Unit", type: "select", lookup: "UNIT", required: true },
      { name: "hsn", label: "HSN / SAC", list: true, search: true }, { name: "gstRate", label: "GST %", type: "select", options: S(["0", "5", "12", "18", "28"]), required: true, list: true },
      { name: "salePrice", label: "Sales price (₹, without tax)", type: "number", required: true, list: true, fmt: "inr" }, { name: "purchasePrice", empty: 0, label: "Purchase price (₹)", type: "number", list: true, fmt: "inr" },
      { name: "mrp", label: "MRP (₹)", type: "number" }, { name: "lowStockAlert", empty: 0, label: "Low stock alert at", type: "number" },
      { name: "defaultGodownId", label: "Default godown", type: "select", optionsFrom: "godowns" }, { name: "description", label: "Description", type: "textarea", full: true },
    ],
  },
  godowns: {
    key: "godowns", title: "Godowns", singular: "Godown", group: "Accounts", groupHref: "/accounts/godowns", module: "inventory", delegate: () => d(db.godown), orderBy: { name: "asc" },
    fields: [{ name: "name", label: "Godown name", required: true, list: true, search: true }, { name: "address", label: "Address", list: true, full: true }, { name: "inCharge", label: "In-charge", list: true }, { name: "schemeId", label: "Linked scheme", type: "select", optionsFrom: "schemes" }],
  },
  boq: {
    key: "boq", title: "BOQ Master", singular: "BOQ item", group: "Admin Control Panel", groupHref: "/admin/upload", module: "boq", scheme: true, softDelete: true, delegate: () => d(db.boqItem), orderBy: [{ schemeId: "asc" }, { srNo: "asc" }],
    fields: [
      { name: "schemeId", label: "Scheme", type: "select", optionsFrom: "schemes", required: true },
      // Sl. No. is the department's own numbering: "5" is a section heading, "5.01" an item under
      // it. Category holds that heading's wording rather than a list of our own, so an imported
      // BOQ reads exactly as the tender wrote it.
      { name: "srNo", label: "Sl. No.", required: true, list: true, search: true },
      { name: "parentSrNo", label: "Under Sl. No.", list: true },
      { name: "itemCode", label: "Item Code / Make", list: true, search: true },
      { name: "category", empty: "", label: "Section", list: true, search: true },
      { name: "unit", label: "Units", type: "select", lookup: "UNIT", required: true, list: true },
      { name: "description", label: "Item description", type: "textarea", required: true, list: true, search: true, full: true },
      { name: "quantity", label: "Quantity", type: "number", required: true, list: true }, { name: "rate", label: "Estimated Rate (₹)", type: "number", required: true, list: true, fmt: "inr" },
      { name: "amount", label: "Total amount (₹)", list: true, fmt: "inr", computed: (r) => Number(r.quantity ?? 0) * Number(r.rate ?? 0) },
    ],
  },
  design: {
    key: "design", title: "Distribution Design", singular: "Design pipe", group: "Admin Control Panel", groupHref: "/admin/upload", module: "boq", scheme: true, delegate: () => d(db.designPipe), orderBy: [{ schemeId: "asc" }, { pipeId: "asc" }],
    fields: [
      { name: "schemeId", label: "Project / scheme", type: "select", optionsFrom: "schemes", required: true }, { name: "pipeId", label: "Pipe ID", required: true, list: true, search: true },
      { name: "dia", label: "Dia (mm)", list: true, filter: true, type: "select", lookup: "PIPE_DIA" },
      { name: "startNode", label: "Start node", required: true, list: true, search: true }, { name: "stopNode", label: "Stop node", required: true, list: true, search: true },
      { name: "length", label: "Length (m)", type: "number", required: true, list: true }, { name: "material", label: "Material", list: true, filter: true, type: "select", options: S(["MDPE 63 mm", "MDPE 90 mm", "MDPE 110 mm", "DI 100 mm", "DI 150 mm", "GI 25 mm"]) },
      { name: "zone", label: "Zone", list: true, filter: true },
    ],
  },
  notices: {
    key: "notices", title: "Notice Publishing", singular: "Notice", group: "Admin Control Panel", module: "admin", delegate: () => d(db.notice), orderBy: { createdAt: "desc" },
    sub: "Notices shown on users' home screen",
    fields: [
      { name: "title", label: "Title", required: true, list: true, search: true, full: true }, { name: "message", label: "Message", type: "textarea", required: true, full: true, list: true },
      { name: "audience", label: "Audience", type: "select", options: S(["All users", "Site Engineer", "Surveyor, Field Staff", "Accountant", "Project Manager"]), required: true, list: true },
      { name: "schemeId", label: "Scheme", type: "select", optionsFrom: "schemes" }, { name: "priority", label: "Priority", type: "select", options: S(["Normal", "High", "Urgent"]), required: true, list: true, filter: true },
      { name: "fromDate", label: "Show from", type: "date", required: true, list: true }, { name: "toDate", label: "Show until", type: "date", required: true, list: true },
      { name: "banner", label: "Show as banner on Home", type: "checkbox" }, { name: "status", label: "Status", type: "select", options: S(["PUBLISHED", "WITHDRAWN"]), required: true, list: true, filter: true },
    ],
  },
  jobs: {
    key: "jobs", title: "Job Applications", singular: "Job application", group: "Admin Control Panel", module: "admin", delegate: () => d(db.jobApplication), orderBy: { createdAt: "desc" },
    generate: async () => ({ appNo: "JA-" + String((await db.jobApplication.count()) + 43).padStart(4, "0") }),
    fields: [
      { name: "appNo", label: "Application no.", required: true, list: true }, { name: "name", label: "Name", required: true, list: true, search: true },
      { name: "post", label: "Post", type: "select", options: S(["Site Engineer (Civil)", "Plumber", "Accountant", "Surveyor / Meter Reader", "Driver (JCB)", "Store Keeper", "Other"]), required: true, list: true, filter: true },
      { name: "phone", label: "Phone", type: "tel", required: true, list: true, search: true }, { name: "email", label: "Email", type: "email" },
      { name: "experience", label: "Experience", list: true }, { name: "qualification", label: "Qualification", list: true }, { name: "location", label: "Location", list: true },
      { name: "status", label: "Status", type: "select", options: S(["NEW", "SHORTLISTED", "INTERVIEW", "SELECTED", "REJECTED"]), required: true, list: true, filter: true },
    ],
  },
  staff: {
    key: "staff", title: "Registered Staff", singular: "Staff member", group: "Utilities / Control", module: "staff", delegate: () => d(db.staff), orderBy: { code: "asc" },
    generate: async () => ({ code: "OPG-ST-" + String((await db.staff.count()) + 1).padStart(3, "0") }),
    fields: [
      { name: "code", label: "Staff ID", required: true, list: true, search: true }, { name: "name", label: "Name", required: true, list: true, search: true },
      { name: "phone", label: "Mobile", type: "tel", list: true }, { name: "role", label: "Role / trade", list: true, filter: true, type: "select", options: S(["Surveyor", "Meter Reader", "HSC Installer", "Plumber", "Mason", "Helper", "Fitter", "JCB Operator", "Site Supervisor", "Driver", "Store Keeper", "Accountant", "Other"]) },
      { name: "kind", label: "Type", type: "select", options: [["STAFF", "Staff (salaried)"], ["LABOUR", "Labour (daily)"]], required: true, list: true, filter: true },
      { name: "gang", label: "Team / labour head", type: "select", options: S(["Team A · Israr", "Team B · OPG", "Team C · Shiv Shakti"]), list: true },
      { name: "salaryType", label: "Salary type", type: "select", options: S(["MONTHLY", "DAILY", "HOURLY"]), required: true }, { name: "salary", label: "Salary / wage (₹)", type: "number", required: true, list: true, fmt: "inr" },
      { name: "joinDate", label: "Joining date", type: "date", list: true }, { name: "schemeId", label: "Scheme", type: "select", optionsFrom: "schemes" },
      { name: "advance", empty: 0, label: "Advance outstanding (₹)", type: "number" }, { name: "status", label: "Status", type: "select", options: S(["ACTIVE", "INACTIVE"]), required: true, list: true, filter: true },
    ],
  },
  dpr: {
    key: "dpr", title: "Daily Progress Reports", singular: "DPR", group: "Site Operations", module: "operations", scheme: true, delegate: () => d(db.dprReport), orderBy: { date: "desc" },
    fields: [
      { name: "date", label: "Date", type: "date", required: true, list: true }, { name: "schemeId", label: "Scheme", type: "select", optionsFrom: "schemes", required: true }, { name: "site", label: "Site / zone", required: true, list: true, search: true },
      { name: "workDone", label: "Work completed", type: "textarea", required: true, full: true, list: true, search: true }, { name: "labourCount", empty: 0, label: "Labour deployed", type: "number", list: true },
      { name: "equipment", label: "Equipment deployed", list: true }, { name: "materials", label: "Material consumed", full: true }, { name: "issues", label: "Problems / delays", type: "textarea", full: true, list: true },
      { name: "remarks", label: "Remarks", type: "textarea", full: true }, { name: "preparedBy", label: "Prepared by", list: true },
      { name: "status", label: "Status", type: "select", options: S(["SUBMITTED", "APPROVED", "RETURNED"]), required: true, list: true, filter: true },
    ],
  },
  recurring: {
    key: "recurring", title: "Automated Bills", singular: "Automated bill", group: "Accounts", module: "accounts", delegate: () => d(db.recurringBill), orderBy: { nextDate: "asc" },
    sub: "Recurring invoices — next bill date, frequency and channels",
    fields: [
      { name: "partyId", label: "Party", type: "select", optionsFrom: "customers", required: true }, { name: "title", label: "Bill title", required: true, list: true, search: true },
      { name: "amount", label: "Amount (₹)", type: "number", required: true, list: true, fmt: "inr" }, { name: "frequency", label: "Repeat every", type: "select", options: S(["WEEK", "MONTH", "QUARTER", "YEAR"]), required: true, list: true },
      { name: "nextDate", label: "Next bill date", type: "date", required: true, list: true }, { name: "sendVia", label: "Send via", list: true },
      { name: "status", label: "Status", type: "select", options: S(["ACTIVE", "PAUSED"]), required: true, list: true, filter: true },
    ],
  },
  cheques: {
    key: "cheques", title: "Cheques", singular: "Cheque", group: "Accounts", groupHref: "/accounts/cash-bank", module: "accounts", delegate: () => d(db.cheque), orderBy: { date: "desc" },
    fields: [
      { name: "number", label: "Cheque no.", required: true, list: true, search: true }, { name: "date", label: "Date", type: "date", required: true, list: true }, { name: "partyName", label: "Party", required: true, list: true, search: true },
      { name: "amount", label: "Amount (₹)", type: "number", required: true, list: true, fmt: "inr" }, { name: "type", label: "Type", type: "select", options: S(["RECEIVED", "ISSUED"]), required: true, list: true, filter: true },
      { name: "bank", label: "Bank", list: true }, { name: "status", label: "Status", type: "select", options: S(["OPEN", "CLOSED"]), required: true, list: true, filter: true },
    ],
  },
};

export async function resolveOptions(f: FieldDef, u: CurrentUser): Promise<Opt[]> {
  if (f.options) return f.options;
  if (f.lookup) return await lookup(f.lookup);
  if (f.optionsFrom === "contractors") return (await db.contractor.findMany({ where: { active: true, deletedAt: null }, orderBy: { name: "asc" } })).map((c) => [c.name, c.name]);
  if (f.optionsFrom === "schemes") return (await allowedSchemes(u)).map((s) => [s.id, s.name]);
  if (f.optionsFrom === "godowns") return (await db.godown.findMany({ orderBy: { name: "asc" } })).map((g) => [g.id, g.name]);
  if (f.optionsFrom === "customers" || f.optionsFrom === "suppliers") return (await db.party.findMany({ where: { type: f.optionsFrom === "customers" ? "CUSTOMER" : "SUPPLIER", deletedAt: null }, orderBy: { name: "asc" } })).map((p) => [p.id, p.name]);
  return [];
}

/** Converts raw form strings to typed values for Prisma according to field definitions. */
export function coerce(fields: FieldDef[], raw: Record<string, string>, checkboxes: Set<string>) {
  const out: Record<string, unknown> = {}; const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = raw[f.name];
    if (f.type === "checkbox") { out[f.name] = checkboxes.has(f.name); continue; }
    if (v === undefined || v === "") { if (f.required) errors[f.name] = "This field is required"; else out[f.name] = f.empty ?? null; continue; }
    if (f.type === "number") { const n = Number(v); if (Number.isNaN(n)) errors[f.name] = "Enter a number"; else out[f.name] = n; }
    else if (f.type === "date") { const dt = new Date(v); if (Number.isNaN(dt.getTime())) errors[f.name] = "Enter a valid date"; else out[f.name] = dt; }
    else if (f.type === "tel" && !/^\d{10}$/.test(v)) errors[f.name] = "Enter a 10-digit mobile number";
    else if (f.type === "email" && !/^\S+@\S+\.\S+$/.test(v)) errors[f.name] = "Enter a valid email";
    else if (f.type === "select" && f.options && !f.options.some((o) => (Array.isArray(o) ? o[0] : o) === v)) errors[f.name] = "Choose a value from the list";
    else out[f.name] = v;
  }
  return { data: out, errors };
}
