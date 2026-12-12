/* DEMO DATA ONLY — do not run on a live database.
   Creates the bootstrap (roles, chart of accounts) plus two sample schemes with invented consumers,
   parties, measurement, bills, staff and vouchers, so the system can be demonstrated or used for training.
   For a real installation run `npm run db:seed` instead, which loads no sample data. */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";
import { ACTIONS, DEFAULT_ROLES, MODULES, ROLE_NOTES } from "../src/lib/rbac";
import { CHART } from "../src/lib/accounts-chart";
import { LISTS } from "../src/lib/master-lists";
import { postJournal } from "../src/lib/posting";
import { moveStock } from "../src/lib/stock";
import { mbQuantity } from "../src/lib/calc";
import { createDocument, createExpense, createPayment } from "../src/server/documents";
import { billReading, takeReading } from "../src/server/billing";

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const ri = (a: number, b: number) => Math.floor(a + rnd() * (b - a + 1));
const pad = (n: number, l = 4) => String(n).padStart(l, "0");
const day = (offset: number) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);

const NAMES = ["Kapil Kumar", "Bhagwan Singh", "Priyanka Arora", "Sandeep Chhetri", "Mustakim", "Harpal Singh", "Alisar", "Naseeba", "Raisa", "Adil Rao", "Rajendra Singh", "Sunita Devi", "Mohd. Irfan", "Rekha Rani", "Vikas Saini", "Shabana", "Rakesh Pal", "Geeta Devi", "Imran Khan", "Anil Kumar", "Pooja Sharma", "Salman", "Meena Devi", "Dinesh Kumar", "Farzana", "Ravi Prakash", "Kamla Devi", "Asif Ali", "Neha Verma", "Jagdish"];
const FATHERS = ["Dharam Pal Singh", "Devi Singh", "Amardeep Singh", "Madan Singh", "Rafik Ahmad", "Gurudev Singh", "Mehboob", "Iqbal", "Shamshad", "Yusuf Rao", "Ram Singh", "Mahesh Chand", "Abdul Rehman", "Suresh Kumar", "Om Prakash"];

async function main() {
  const already = await db.user.count();
  if (already > 0) { console.log("Database already has users — demo data not loaded."); return; }

  // ── Roles & permissions
  for (const m of MODULES) for (const a of ACTIONS) await db.permission.upsert({ where: { module_action: { module: m, action: a } }, update: {}, create: { module: m, action: a } });
  const perms = await db.permission.findMany();
  const roleIds: Record<string, string> = {};
  for (const [name, keys] of Object.entries(DEFAULT_ROLES)) {
    // The client_role migration already inserts roles, so upsert and top the
    // permissions up — a plain create hits Role_name_key on a fresh install.
    const r = await db.role.upsert({ where: { name }, update: {}, create: { name, description: ROLE_NOTES[name] ?? null, isSystem: name === "Super Admin" } });
    const wanted = perms.filter((p) => keys.includes(`${p.module}:${p.action}`));
    const have = new Set((await db.rolePermission.findMany({ where: { roleId: r.id }, select: { permissionId: true } })).map((x) => x.permissionId));
    const missing = wanted.filter((p) => !have.has(p.id));
    if (missing.length) await db.rolePermission.createMany({ data: missing.map((p) => ({ roleId: r.id, permissionId: p.id })), skipDuplicates: true });
    roleIds[name] = r.id;
  }


  // Deduction rules read off the client's payment register (Nov 2026). Editable at Accounts → Department Bills → Deduction rules.
  for (const r of [
    { state: null, head: "Income Tax TDS", percent: 2, base: "GROSS" },
    { state: null, head: "Labour Cess Tax", percent: 1, base: "GROSS" },
    { state: null, head: "GST TDS", percent: 2, base: "GROSS" },
    { state: null, head: "Security", percent: 5, base: "GROSS" },
    { state: "Uttar Pradesh", head: "Income Tax TDS", percent: 2, base: "WORK" },
    { state: "Uttar Pradesh", head: "Labour Cess Tax", percent: 1, base: "WORK" },
    { state: "Uttar Pradesh", head: "GST TDS", percent: 2, base: "WORK" },
  ]) if (!(await db.deductionRule.findFirst({ where: { state: r.state, head: r.head } }))) await db.deductionRule.create({ data: r });

  // Drop-down masters. These are starting values — the client edits them at Admin → Masters.
  for (const [list, def] of Object.entries(LISTS))
    for (const [i, value] of def.defaults.entries())
      await db.lookup.upsert({ where: { list_value: { list, value } }, update: {}, create: { list, value, sortOrder: i, isSystem: true } });


  // ── Settings & chart of accounts
  await db.setting.create({ data: { key: "business", value: { name: "O.P. Gupta Constructions Pvt. Ltd.", address: "Delhi Road, Meerut, Uttar Pradesh 250002", gstin: "09AAACO0000X1Z0 (to confirm)", pan: "AAACO0000X", state: "Uttar Pradesh", phone: "+91 XXXXX XXXXX", email: "accounts@opgcpl.in", bank: "ICICI Bank · A/c XXXX4412 · IFSC ICIC0000123", upi: "opgcpl@icici", terms: "1. Goods once sold will not be taken back.\n2. Interest @18% p.a. on payments beyond due date.\n3. Subject to Meerut jurisdiction.", theme: "Classic" } } });
  // The migrations already insert the standard chart, so upsert — a plain create hits the
  // unique code and aborts the whole demo load.
  for (const a of CHART) await db.ledgerAccount.upsert({ where: { code: a.code }, update: {}, create: a });
  const banks: Record<string, string> = {};
  for (const [i, b] of [["Cash in Hand", "CASH", "", 218430], ["ICICI Current A/c", "BANK", "XXXX4412 · ICIC0000123", 3862900], ["SBI Current A/c", "BANK", "XXXX7781 · SBIN0001234", 1240550], ["UPI (ICICI)", "UPI", "opgcpl@icici", 412600]].entries()) {
    const acc = await db.ledgerAccount.upsert({ where: { code: `10${pad(i + 1, 2)}` }, update: {}, create: { code: `10${pad(i + 1, 2)}`, name: String(b[0]), group: "ASSET", subGroup: "Cash & bank" } });
    const ba = await db.bankAccount.create({ data: { name: String(b[0]), type: String(b[1]), accountNo: String(b[2]) || null, ledgerAccountId: acc.id, printOnInvoice: i === 1 } });
    banks[String(b[0])] = ba.id;
    await db.$transaction((tx) => postJournal(tx, { voucherType: "Opening Balance", date: new Date(day(60)), narration: `Opening balance ${b[0]}`, lines: [{ account: acc.id, debit: Number(b[3]) }, { account: "3000", credit: Number(b[3]) }] }));
  }

  // ── Schemes, zones, godowns
  const schemes = await Promise.all([
    db.scheme.create({ data: { code: "LRR-WSS", name: "Ladpur_Ring_Road_WSS", department: "Uttarakhand Jal Sansthan", division: "Dehradun Division", workOrderNo: "UJS/DDN/WO/2025/118", agreementValue: 48500000, startDate: new Date("2025-11-10"), endDate: new Date("2027-05-31"), location: "Dehradun, Uttarakhand", managerName: "R. Sharma", progress: 42, zones: { create: ["Upper Badrish Colony", "Rakshapuram", "Ladpur Gaon", "Raipur Road"].map((name) => ({ name })) } } }),
    db.scheme.create({ data: { code: "DDR-WSS", name: "Dhandera_WSS", department: "Uttarakhand Jal Sansthan", division: "Roorkee Division", workOrderNo: "UJS/RKE/WO/2026/022", agreementValue: 36200000, startDate: new Date("2026-02-01"), endDate: new Date("2027-08-31"), location: "Dhandera, Roorkee, Uttarakhand", managerName: "A. Verma", progress: 27, liveBilling: true, zones: { create: ["Ward 1", "Ward 2", "Ward 3", "Main Bazaar"].map((name) => ({ name })) } } }),
    db.scheme.create({ data: { code: "MRT-PL2", name: "Meerut_Pipeline_Ph2", department: "UP Jal Nigam", division: "Meerut Division", location: "Meerut, Uttar Pradesh", managerName: "S. Gupta", progress: 100, status: "CLOSED", agreementValue: 22800000 } }),
  ]);
  const [LRR, DDR] = schemes;
  const zonesOf = (s: typeof LRR) => (s.id === LRR.id ? ["Upper Badrish Colony", "Rakshapuram", "Ladpur Gaon", "Raipur Road"] : ["Ward 1", "Ward 2", "Ward 3", "Main Bazaar"]);
  const godowns = await Promise.all([
    db.godown.create({ data: { name: "Meerut Central Warehouse", address: "Delhi Road, Meerut", inCharge: "Store Keeper — Meerut" } }),
    db.godown.create({ data: { name: "Ladpur Site Store", address: "Ladpur, Raipur Road, Dehradun", inCharge: "Store Keeper — Ladpur", schemeId: LRR.id } }),
    db.godown.create({ data: { name: "Dhandera Site Store", address: "Ward 2, Dhandera, Roorkee", inCharge: "Store Keeper — Dhandera", schemeId: DDR.id } }),
  ]);

  // ── Users
  const hash = await bcrypt.hash("Demo@12345", 12);
  const adminHash = await bcrypt.hash("Admin@12345", 12);
  const users = [
    ["Admin", "admin@opgcpl.in", "Super Admin", true], ["R. Sharma", "r.sharma@opgcpl.in", "Project Manager", false, LRR.id], ["A. Verma", "a.verma@opgcpl.in", "Project Manager", false, DDR.id],
    ["Neha Verma", "accounts1@opgcpl.in", "Accountant", true], ["Site Engineer 1", "site.eng1@opgcpl.in", "Site Engineer", false, LRR.id], ["Pramod K.", "pramod.k@opgcpl.in", "Surveyor", false, DDR.id],
    ["Mahesh G.", "mahesh.g@opgcpl.in", "Surveyor", false, DDR.id], ["Rakesh Pal", "store.dhd@opgcpl.in", "Store Keeper", false, DDR.id], ["Data Entry 1", "dataentry1@opgcpl.in", "Data Entry Operator", true], ["Auditor", "auditor@opgcpl.in", "Viewer / Auditor", true],
  ] as const;
  let adminId = "";
  for (const u of users) {
    const created = await db.user.create({ data: { name: u[0], email: u[1], passwordHash: u[1] === "admin@opgcpl.in" ? adminHash : hash, roleId: roleIds[u[2]], allSchemes: u[3], viewPersonal: u[2] === "Super Admin", ...(u[4] ? { schemes: { create: [{ schemeId: u[4] }] } } : {}) } });
    if (u[1] === "admin@opgcpl.in") adminId = created.id;
  }

  // ── Parties
  const P = async (d: Parameters<typeof db.party.create>[0]["data"]) => db.party.create({ data: d });
  const ujs = await P({ name: "Uttarakhand Jal Sansthan", type: "CUSTOMER", category: "Government client", phone: "0135-2xxxxxx", email: "ee.ddn@ujs.gov.in", gstin: "05AAAGU1234K1Z5", pan: "AAAGU1234K", state: "Uttarakhand", billingAddress: "Jal Bhawan, Nehru Colony, Dehradun", creditDays: 60, openingBalance: 3200000 });
  const upjn = await P({ name: "UP Jal Nigam", type: "CUSTOMER", category: "Government client", gstin: "09AAAGU5678L1Z2", state: "Uttar Pradesh", billingAddress: "Civil Lines, Meerut", creditDays: 60, openingBalance: 1150000 });
  const rnn = await P({ name: "Roorkee Nagar Nigam", type: "CUSTOMER", category: "Government client", gstin: "05AAALR6655V1Z0", state: "Uttarakhand", billingAddress: "Roorkee", creditDays: 45 });
  const israr = await P({ name: "Israr Constructions", type: "SUPPLIER", category: "Sub-contractor", phone: "98370xxxxx", email: "israr.const@gmail.com", gstin: "05ABCPI4321M1Z9", state: "Uttarakhand", billingAddress: "Raipur Road, Dehradun", openingBalance: -312400 });
  const shiv = await P({ name: "Shiv Shakti Infra", type: "SUPPLIER", category: "Sub-contractor", gstin: "05AAKFS7788P1Z1", state: "Uttarakhand", billingAddress: "Civil Lines, Roorkee", openingBalance: -188250 });
  const jain = await P({ name: "Jain Pipes & Fittings", type: "SUPPLIER", category: "Material supplier", phone: "98971xxxxx", email: "sales@jainpipes.in", gstin: "09AAFCJ2211Q1Z7", state: "Uttar Pradesh", billingAddress: "Delhi Road, Meerut", creditDays: 45 });
  const kisan = await P({ name: "Kisan Cement Agency", type: "SUPPLIER", category: "Material supplier", gstin: "05BBKPK9090R1Z4", state: "Uttarakhand", billingAddress: "Haridwar Road, Roorkee", creditDays: 15 });
  const genus = await P({ name: "Genus Meters Pvt Ltd", type: "SUPPLIER", category: "Material supplier", gstin: "08AAACG3311S1Z3", state: "Rajasthan", billingAddress: "Sitapura, Jaipur" });
  await P({ name: "Sharma Hardware Store", type: "SUPPLIER", category: "Local vendor", gstin: "05AQZPS4455T1Z8", state: "Uttarakhand", billingAddress: "Paltan Bazaar, Dehradun", creditDays: 7 });

  // ── Items + opening stock
  const itemDefs = [
    ["MAT-MDPE-90", "MDPE Pipe 90 mm PE-100", "PRODUCT", "Pipes", "MTR", "3917", 18, 118, 96, 500, 1, 2600],
    ["MAT-MDPE-110", "MDPE Pipe 110 mm PE-100", "PRODUCT", "Pipes", "MTR", "3917", 18, 356, 312, 300, 2, 1460],
    ["MAT-MDPE-15", "MDPE Pipe 15 mm", "PRODUCT", "Pipes", "MTR", "3917", 18, 24, 18, 500, 1, 1840],
    ["MAT-SAD-90", "Saddle 90 mm", "PRODUCT", "Fittings", "PCS", "3917", 18, 175, 142, 150, 1, 96],
    ["MAT-FTA-20", "FTA Adapter 20 mm", "PRODUCT", "Fittings", "PCS", "3917", 18, 48, 36, 200, 1, 420],
    ["MAT-FTE-20", "FTA Elbow 20 mm", "PRODUCT", "Fittings", "PCS", "3917", 18, 42, 31, 200, 1, 380],
    ["MAT-CIEP-15", "CI End Plug 15 mm", "PRODUCT", "Fittings", "PCS", "7325", 18, 28, 19, 200, 2, 510],
    ["MAT-WM-15", "AMR Water Meter 15 mm", "PRODUCT", "Meters", "PCS", "9028", 18, 2550, 2150, 100, 0, 310],
    ["MAT-SV-100", "Sluice Valve 100 mm", "PRODUCT", "Valves", "PCS", "8481", 18, 6400, 5450, 10, 0, 14],
    ["MAT-CEM", "Cement OPC 43 Grade", "PRODUCT", "Civil", "BAG", "2523", 28, 410, 365, 200, 2, 540],
    ["MAT-PAV-60", "CC Paver Block 60 mm", "PRODUCT", "Civil", "SQM", "6810", 18, 480, 410, 100, 1, 85],
    ["SRV-HSC", "House Service Connection (labour + set-up)", "SERVICE", "Services", "NOS", "995461", 18, 1450, 0, 0, 0, 0],
    ["SRV-RR", "Road Reinstatement Work", "SERVICE", "Services", "SQM", "995421", 18, 520, 0, 0, 0, 0],
  ] as const;
  const items: Record<string, string> = {};
  for (const d of itemDefs) {
    const it = await db.item.create({ data: { code: d[0], name: d[1], kind: d[2], category: d[3], unit: d[4], hsn: d[5], gstRate: d[6], salePrice: d[7], purchasePrice: d[8], lowStockAlert: d[9], defaultGodownId: godowns[d[10]].id } });
    items[d[0]] = it.id;
    if (d[11] > 0) await db.$transaction((tx) => moveStock(tx, [{ itemId: it.id, godownId: godowns[d[10]].id, qty: d[11], rate: d[8], type: "OPENING", note: "Opening stock" }]));
  }

  // ── BOQ & design masters
  const boqDefs: [typeof LRR, string, string, string, string, number, number][] = [
    [LRR, "5.01", "Excavation", "Excavation in soil mixed with boulders for pipe trenches", "cum", 2200, 186], [LRR, "12.01", "Pipe Laying", "Laying & jointing MDPE pipe 90 mm (PE-100, PN-10)", "m", 8400, 96],
    [LRR, "12.02", "Pipe Laying", "Laying & jointing MDPE pipe 110 mm (PE-100, PN-10)", "m", 5200, 128], [LRR, "17", "Pipe Laying", "Nala and culvert crossing by pipe line incl. all material, labour, T&P", "nos", 2, 18500],
    [LRR, "18.01", "HSC", "House service connection 100/150/200 mm DI pipe, 20 mm set-up, domestic", "nos", 1818, 1450], [LRR, "19.01", "Water Meter", "P/F AMR water meter 15 mm", "nos", 1818, 2150],
    [LRR, "24", "Road Reinstatement", "Cement concrete 1:4:8 (40 mm graded stone aggregate) for CC pavement", "cum", 85.67, 4850], [LRR, "25", "Road Reinstatement", "Cement concrete 1:2:4 (20 mm graded stone aggregate) for CC pavement", "cum", 107.09, 6120],
    [LRR, "26", "Road Reinstatement", "Disposal of building rubbish / malba beyond 50 m lead", "cum", 402.06, 210], [LRR, "28.01", "Road Reinstatement", "Random rubble masonry in cement mortar 1:6", "cum", 68.12, 4410],
    [LRR, "31", "Road Reinstatement", "60 mm factory-made CC interlocking paver block M-30", "sqm", 320, 1180],
    [DDR, "5.01", "Excavation", "Excavation in ordinary soil for pipe trenches", "cum", 1800, 172], [DDR, "12.01", "Pipe Laying", "Laying & jointing MDPE pipe 90 mm", "m", 6100, 96],
    [DDR, "12.02", "Pipe Laying", "Laying & jointing MDPE pipe 110 mm", "m", 3900, 128], [DDR, "18.01", "HSC", "House service connection domestic 20 mm", "nos", 1400, 1450],
    [DDR, "19.01", "Water Meter", "P/F AMR water meter 15 mm", "nos", 1400, 2150], [DDR, "25", "Road Reinstatement", "Cement concrete 1:2:4 for CC pavement", "cum", 90, 6120],
  ];
  const boq = [];
  for (const b of boqDefs) boq.push(await db.boqItem.create({ data: { schemeId: b[0].id, srNo: b[1], category: b[2], description: b[3], unit: b[4], quantity: b[5], rate: b[6] } }));
  const design = [];
  for (const s of [LRR, DDR]) for (let p = 1; p <= 10; p++) {
    const pre = s.id === LRR.id ? ["P-", "J-"] : ["D-", "N-"];
    design.push(await db.designPipe.create({ data: { schemeId: s.id, pipeId: pre[0] + p, startNode: pre[1] + p, stopNode: pre[1] + (p + 1), length: ri(60, 220), material: pick(["MDPE 90 mm", "MDPE 110 mm", "DI 100 mm"]), zone: pick(zonesOf(s)) } }));
  }

  // ── Measurement entries
  for (let i = 0; i < 46; i++) {
    const s = i % 3 === 2 ? DDR : LRR;
    const b = pick(boq.filter((x) => x.schemeId === s.id && (x.unit !== "nos" || x.srNo === "17")));
    const d = pick(design.filter((x) => x.schemeId === s.id));
    const u = b.unit;
    const l = u === "nos" ? null : +(rnd() * 90 + 10).toFixed(2), w = u === "m" || u === "nos" ? null : +(rnd() * 1.2 + 0.3).toFixed(2), dp = u === "cum" ? +(rnd() * 0.6 + 0.08).toFixed(2) : null, n = u === "nos" ? ri(1, 2) : null;
    const status = pick(["APPROVED", "APPROVED", "APPROVED", "SUBMITTED", "SUBMITTED", "DRAFT", "RETURNED", "REJECTED"] as const);
    await db.measurementEntry.create({ data: { schemeId: s.id, boqItemId: b.id, pipeId: d.pipeId, startNode: d.startNode, stopNode: d.stopNode, zone: d.zone, mbDate: new Date(day(20 + Math.floor(i / 2))), length: l, width: w, depth: dp, nos: n, quantity: mbQuantity(l, w, dp, n), unit: u, contractor: pick(["Israr Constructions", "Shiv Shakti Infra", "OPG (departmental)"]), status, rejectReason: status === "REJECTED" ? "Dimensions do not match site check" : null, createdById: adminId } });
  }
  for (let i = 0; i < 18; i++) {
    const s = i % 3 === 2 ? DDR : LRR; const d = pick(design.filter((x) => x.schemeId === s.id));
    await db.fitting.create({ data: { schemeId: s.id, pipeId: d.pipeId, node: pick([d.startNode, d.stopNode]), fittingType: pick(["Sluice valve 100 mm", "Air valve 25 mm", "Tee 110×90", "Reducer 110×90", "Bend 90° 110 mm", "Fire hydrant", "Scour valve 80 mm"]), quantity: ri(1, 3), lat: s.id === DDR.id ? 29.905 + rnd() * 0.012 : 30.31 + rnd() * 0.012, lng: s.id === DDR.id ? 77.87 + rnd() * 0.012 : 78.07 + rnd() * 0.012, status: pick(["APPROVED", "APPROVED", "SUBMITTED"] as const), createdById: adminId } });
  }

  // ── HSC applications & installations
  for (let i = 0; i < 24; i++) {
    const s = i % 3 === 1 ? DDR : LRR; const z = pick(zonesOf(s));
    await db.hscApplication.create({ data: { appNo: "HSC-APP-" + pad(390 + i), schemeId: s.id, applicantName: NAMES[i % 30], fatherName: FATHERS[i % 15], phone: "9" + ri(100000000, 999999999), address: `${ri(1, 180)}, ${z}`, zone: z, maleCount: ri(1, 4), femaleCount: ri(1, 4), religion: pick(["Hindu", "Muslim", "Sikh"]), caste: pick(["General", "OBC", "SC"]), occupation: pick(["Self employed", "Labour", "Service"]), rationCard: pick(["APL", "BPL"]), houseCategory: pick(["Pucca", "Semi-pucca"]), disability: "No", connectionType: pick(["New HSC", "Existing HSC"]), category: "Domestic", idProofType: pick(["Aadhaar", "Voter ID", "Electricity bill", "Ration card"]), idProofNo: "XXXX" + ri(1000, 9999), status: pick(["SUBMITTED", "DOC_CHECK", "SITE_VERIFICATION", "APPROVED", "APPROVED", "REJECTED"]), createdById: adminId } });
  }
  const fitJson = [{ item: "Saddle 90 mm", qty: 1 }, { item: "FTA Adapter 20 mm", qty: 1 }, { item: "FTA Elbow 20 mm", qty: 1 }, { item: "CI End Plug 15 mm", qty: 1 }, { item: "MDPE Pipe 15 mm (m)", qty: 3 }, { item: "AMR Water Meter 15 mm", qty: 1 }];
  for (let i = 0; i < 30; i++) {
    const s = i % 3 === 1 ? DDR : LRR; const z = pick(zonesOf(s)); const d = pick(design.filter((x) => x.schemeId === s.id));
    await db.hscInstallation.create({ data: { hscCode: "HSC-" + (1000 + i).toString(36).toUpperCase() + pick(["A", "K", "Q", "Z"]), schemeId: s.id, installedOn: pick(["EXISTING_HSC", "EXISTING_HSC", "NEW_HSC"]), contractor: pick(["OPG", "OPG", "Shiv Shakti Infra"]), meterNo: (s.id === DDR.id ? "2307" : "2412") + pad(10000 + i * 37, 5), consumerName: NAMES[(i + 5) % 30], fatherName: FATHERS[(i + 3) % 15], phone: "9" + ri(100000000, 999999999), address: `${pad(ri(1, 180), 3)}, ${z}`, zone: z, gps: `${(30.31 + rnd() * 0.02).toFixed(5)}, ${(78.07 + rnd() * 0.02).toFixed(5)}`, pipeId: d.pipeId, nodes: d.startNode, gender: pick(["Male", "Female"]), idProofType: pick(["Aadhaar", "Voter ID"]), idProofNo: "XXXX" + ri(1000, 9999), maleCount: ri(1, 4), femaleCount: ri(1, 4), religion: pick(["Hindu", "Muslim", "Sikh"]), caste: pick(["General", "OBC", "SC"]), occupation: pick(["Self employed", "Labour", "Service"]), rationCard: pick(["APL", "BPL"]), houseCategory: pick(["Pucca", "Semi-pucca"]), disability: "No", fittings: fitJson, status: pick(["PENDING", "PENDING", "APPROVED", "APPROVED", "REJECTED", "DUPLICATE"]), createdByEmail: pick(["singhbobby@opgcpl.in", "satendar.s@opgcpl.in"]) } });
  }

  // ── Consumers, tariff, campaigns, survey, complaints
  const consumers = [];
  for (let i = 0; i < 40; i++) {
    const s = i % 4 === 3 ? LRR : DDR; const z = pick(zonesOf(s));
    consumers.push(await db.consumer.create({ data: { code: (s.id === DDR.id ? "DDR" : "LRR") + "-C" + pad(1001 + i), schemeId: s.id, name: NAMES[i % 30], fatherName: FATHERS[i % 15], phone: "9" + ri(100000000, 999999999), meterNo: (s.id === DDR.id ? "2307" : "2412") + pad(60000 + i * 13, 5), address: `${ri(1, 200)}, ${z}`, zone: z, route: "Route " + ri(1, 6), category: pick(["Domestic", "Domestic", "Commercial"]), connectionSize: "20 mm", status: i % 9 === 8 ? "DISCONNECTED" : "ACTIVE", lastReading: ri(40, 1700), lastReadingDate: new Date(day(31)), openingArrears: pick([0, 0, 0, 120, 340, 860]) } }));
  }
  await db.tariff.create({ data: { version: 1, effectiveFrom: new Date(day(18)), slabs: [{ from: 0, to: 10, rate: 0 }, { from: 11, to: 20, rate: 0 }, { from: 21, to: null, rate: 0 }], confirmed: false } });
  const camps = await Promise.all([
    db.surveyCampaign.create({ data: { code: "08/09-2026-3", name: "Meter survey Sep–Oct (round 3)", schemeId: DDR.id, type: "METER", startAt: new Date("2026-09-08T09:00:00+05:30"), endAt: new Date("2026-10-15T18:00:00+05:30"), target: 9138, status: "COMPLETED" } }),
    db.surveyCampaign.create({ data: { code: "NOV-DEC 2026", name: "Area survey Nov–Dec", schemeId: DDR.id, type: "AREA", startAt: new Date(day(3) + "T09:00:00+05:30"), endAt: new Date("2026-12-31T18:00:00+05:30"), target: 2400, status: "RUNNING" } }),
    db.surveyCampaign.create({ data: { code: "NOV-2026-RD", name: "Monthly meter reading Nov", schemeId: DDR.id, type: "METER", startAt: new Date(day(1) + "T09:00:00+05:30"), endAt: new Date("2026-12-31T18:00:00+05:30"), target: 220, status: "RUNNING" } }),
    db.surveyCampaign.create({ data: { code: "DEC-2026-RD", name: "Monthly reading Dec — Ladpur", schemeId: LRR.id, type: "METER", startAt: new Date("2026-12-01T09:00:00+05:30"), endAt: new Date("2026-12-05T18:00:00+05:30"), target: 1818, status: "SCHEDULED" } }),
  ]);
  const surveyors = ["pramod.k@opgcpl.in", "mahesh.g@opgcpl.in", "bhanwal.v@opgcpl.in", "anshul.k@opgcpl.in"];
  for (let i = 0; i < 60; i++) {
    const c = consumers[i % 40]; const cond = pick(["ok", "ok", "ok", "ok", "broken", "house_closed", "leaking", "meter_missing"]);
    await db.surveyRecord.create({ data: { campaignId: camps[i % 3 === 0 ? 2 : 0].id, schemeId: c.schemeId, type: "METER", surveyorEmail: pick(surveyors), consumerId: c.id, meterNo: c.meterNo, consumerName: c.name, phone: c.phone, status: cond === "house_closed" ? "Inactive" : "Active", condition: cond, reading: cond === "house_closed" || cond === "meter_missing" ? null : Number(c.lastReading) + ri(0, 30), newOld: "Existing", area: c.zone, gps: `${(29.9 + rnd() * 0.02).toFixed(5)}, ${(77.87 + rnd() * 0.02).toFixed(5)}`, isDuplicate: i > 0 && i % 11 === 0 } });
  }
  const ctypes = ["No water supply", "Low pressure", "Pipe leakage", "Meter not working", "Meter damaged", "Wrong bill / billing dispute", "New connection request", "Disconnection request"];
  for (let i = 0; i < 18; i++) {
    const c = consumers[i];
    await db.complaint.create({ data: { complaintNo: "CMP/DDR/" + pad(2590 + i), schemeId: c.schemeId, consumerId: c.id, consumerCode: c.code, name: c.name, phone: c.phone ?? "", meterNo: c.meterNo, address: c.address ?? "", type: pick(ctypes), description: pick(["Supply not coming since 2 days", "Leakage near house connection saddle", "Meter glass broken, reading not visible", "Bill amount higher than usual", "Water muddy in the morning"]), source: pick(["Walk-in", "Phone", "Field staff", "WhatsApp"]), assignedTo: pick(["Field: Pramod K.", "Plumber: Mohd. Arif", null]), status: pick(["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED", "ESCALATED"]), history: [{ at: new Date().toISOString(), by: "admin@opgcpl.in", status: "OPEN", note: "Registered" }], createdById: adminId } });
  }

  // ── Live billing: readings → bills (some collected)
  for (let i = 0; i < 24; i++) {
    const c = consumers[i]; if (c.status !== "ACTIVE") continue;
    await db.$transaction(async (tx) => {
      const r = await takeReading(tx, { consumerId: c.id, value: Number(c.lastReading) + ri(8, 42), by: pick(surveyors), idempotencyKey: `seed-${c.id}` });
      const b = await billReading(tx, r.id, i % 2 ? "INSTANT" : "SCHEDULED", "seed");
      if (i % 3 === 0) await tx.consumerBill.update({ where: { id: b.id }, data: { status: "HANDED_OVER", handedOverAt: new Date() } });
    });
  }

  // ── Accounts documents (posted through the real engine)
  const G = (n: number) => godowns[n].id;
  await db.$transaction(async (tx) => {
    await createDocument(tx, adminId, { type: "PURCHASE", partyId: jain.id, date: day(14), godownId: G(2), schemeId: DDR.id, lines: [{ itemId: items["MAT-MDPE-110"], qty: 1200, rate: 312, taxRate: 18 }], reference: "JPF/2611" });
    await createDocument(tx, adminId, { type: "PURCHASE", partyId: jain.id, date: day(22), godownId: G(1), schemeId: LRR.id, lines: [{ itemId: items["MAT-SAD-90"], qty: 300, rate: 142, taxRate: 18 }, { itemId: items["MAT-FTA-20"], qty: 600, rate: 36, taxRate: 18 }], paid: { amount: 50000, mode: "Bank transfer", bankAccountId: banks["ICICI Current A/c"] } });
    await createDocument(tx, adminId, { type: "PURCHASE", partyId: genus.id, date: day(27), godownId: G(0), lines: [{ itemId: items["MAT-WM-15"], qty: 400, rate: 2150, taxRate: 18 }] });
    await createDocument(tx, adminId, { type: "PURCHASE", partyId: kisan.id, date: day(38), godownId: G(2), schemeId: DDR.id, lines: [{ itemId: items["MAT-CEM"], qty: 600, rate: 365, taxRate: 28 }], paid: { amount: 280320, mode: "Cheque", bankAccountId: banks["SBI Current A/c"] } });
    await createDocument(tx, adminId, { type: "SALE", partyId: ujs.id, date: day(6), godownId: G(1), schemeId: LRR.id, lines: [{ itemId: items["SRV-HSC"], qty: 120, rate: 1450, taxRate: 18 }, { itemId: items["SRV-RR"], qty: 380, rate: 520, taxRate: 18 }], reference: "RA-7" });
    await createDocument(tx, adminId, { type: "SALE", partyId: ujs.id, date: day(21), godownId: G(1), schemeId: LRR.id, lines: [{ itemId: items["SRV-HSC"], qty: 96, rate: 1450, taxRate: 18 }], paid: { amount: 90000, mode: "Bank transfer", bankAccountId: banks["ICICI Current A/c"] } });
    await createDocument(tx, adminId, { type: "SALE", partyId: rnn.id, date: day(29), godownId: G(2), schemeId: DDR.id, lines: [{ itemId: items["SRV-RR"], qty: 420, rate: 520, taxRate: 18 }], paid: { amount: 257712, mode: "Cheque", bankAccountId: banks["SBI Current A/c"] } });
    await createDocument(tx, adminId, { type: "SALE", partyId: upjn.id, date: day(49), godownId: G(0), lines: [{ itemId: items["SRV-HSC"], qty: 210, rate: 1450, taxRate: 18 }] });
    await createDocument(tx, adminId, { type: "QUOTE", partyId: rnn.id, date: day(3), godownId: G(2), lines: [{ itemId: items["SRV-RR"], qty: 600, rate: 510, taxRate: 18 }, { itemId: items["SRV-HSC"], qty: 50, rate: 1450, taxRate: 18 }] });
    await createDocument(tx, adminId, { type: "PURCHASE_ORDER", partyId: jain.id, date: day(2), godownId: G(1), lines: [{ itemId: items["MAT-MDPE-90"], qty: 3000, rate: 96, taxRate: 18 }, { itemId: items["MAT-MDPE-15"], qty: 2000, rate: 18, taxRate: 18 }] });
    await createDocument(tx, adminId, { type: "DELIVERY_CHALLAN", partyId: ujs.id, date: day(8), godownId: G(0), lines: [{ itemId: items["MAT-WM-15"], qty: 60, rate: 2550, taxRate: 18 }] });
    await createPayment(tx, adminId, { direction: "IN", partyId: ujs.id, amount: 1200000, mode: "Bank transfer (NEFT)", bankAccountId: banks["ICICI Current A/c"], date: day(4) });
    await createPayment(tx, adminId, { direction: "OUT", partyId: israr.id, amount: 300000, mode: "Bank transfer (RTGS)", bankAccountId: banks["ICICI Current A/c"], date: day(8) });
    await createPayment(tx, adminId, { direction: "OUT", partyId: jain.id, amount: 158000, mode: "Bank transfer (NEFT)", bankAccountId: banks["ICICI Current A/c"], date: day(6) });
    for (const e of [["Fuel & Diesel", "Raj Diesel & Fuel Point", DDR.id, 4800, 0, "Cash in Hand", "JCB diesel 50 L"], ["Site Expenses", "Sharma Hardware Store", LRR.id, 2360, 360, "UPI (ICICI)", "Tools, gloves"], ["Vehicle Hire", "Local tractor owner", LRR.id, 9000, 0, "Cash in Hand", "Malba disposal 6 trips"], ["Office Rent", "Landlord — Meerut office", null, 35000, 0, "ICICI Current A/c", "Monthly rent"], ["Printing & Stationery", "Gupta Printers", DDR.id, 4720, 720, "Cash in Hand", "Thermal bill rolls"]] as const)
      await createExpense(tx, adminId, { date: day(ri(1, 12)), category: e[0], partyName: e[1], schemeId: e[2], amount: e[3], gstAmount: e[4], mode: e[5].startsWith("Cash") ? "Cash" : e[5].startsWith("UPI") ? "UPI" : "Bank transfer", bankAccountId: banks[e[5]], notes: e[6] });
  }, { timeout: 60000 });

  // ── Staff, labour, attendance
  const staffDefs = [["Pramod Katariya", "Surveyor", "STAFF", "MONTHLY", 18000], ["Mahesh Gangwar", "Surveyor", "STAFF", "MONTHLY", 18000], ["Bhanwal Vidhan", "Meter Reader", "STAFF", "MONTHLY", 16000], ["Neha Verma", "Accountant", "STAFF", "MONTHLY", 28000], ["Rakesh Pal", "Store Keeper", "STAFF", "MONTHLY", 17000], ["Mohd. Arif", "Plumber", "LABOUR", "DAILY", 750], ["Satendar Singh", "HSC Installer", "LABOUR", "DAILY", 700], ["Ramesh", "Mason", "LABOUR", "DAILY", 650], ["Suresh", "Helper", "LABOUR", "DAILY", 450], ["Vinod", "JCB Operator", "LABOUR", "DAILY", 900]] as const;
  for (const [i, s] of staffDefs.entries()) {
    const st = await db.staff.create({ data: { code: `OPG-${s[2] === "STAFF" ? "ST" : "LB"}-${pad(i + 1, 3)}`, name: s[0], role: s[1], kind: s[2], salaryType: s[3], salary: s[4], gang: s[2] === "LABOUR" ? pick(["Team A · Israr", "Team B · OPG", "Team C · Shiv Shakti"]) : null, joinDate: new Date(day(200 - i * 10)), schemeId: i % 2 ? DDR.id : LRR.id, advance: pick([0, 0, 500, 1500]) } });
    const now = new Date();
    for (let d = 1; d <= now.getDate(); d++) {
      const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), d));
      await db.attendance.create({ data: { staffId: st.id, date, status: date.getUTCDay() === 0 ? "H" : rnd() > 0.92 ? "A" : rnd() > 0.95 ? "HD" : "P", overtimeHours: rnd() > 0.85 ? 2 : 0 } });
    }
  }

  // ── Admin & operations data
  await db.notice.createMany({ data: [
    { title: "Monthly meter reading — Dhandera Nov cycle", message: "All field staff to complete readings by 18:00 daily. Bills auto-generate at 18:30.", audience: "Surveyor, Field Staff", schemeId: DDR.id, fromDate: new Date(day(3)), toDate: new Date("2026-12-31"), priority: "High", createdById: adminId },
    { title: "Upload MB entries within 48 hours of work", message: "MB rows older than 48 hours need Project Manager approval for backdating.", audience: "Site Engineer", fromDate: new Date(day(17)), toDate: new Date("2026-12-31"), createdById: adminId },
  ] });
  await db.jobApplication.createMany({ data: [
    { appNo: "JA-0042", name: "Rohit Kumar", post: "Site Engineer (Civil)", phone: "98XXXXX311", experience: "3 yrs", qualification: "B.Tech Civil", location: "Dehradun" },
    { appNo: "JA-0041", name: "Sameer Ahmad", post: "Plumber", phone: "98XXXXX312", experience: "6 yrs", qualification: "ITI Plumber", location: "Roorkee", status: "SHORTLISTED" },
    { appNo: "JA-0040", name: "Kavita Rawat", post: "Accountant", phone: "98XXXXX313", experience: "4 yrs", qualification: "B.Com, Tally", location: "Meerut", status: "INTERVIEW" },
  ] });
  await db.dprReport.createMany({ data: [
    { date: new Date(day(1)), schemeId: LRR.id, site: "Upper Badrish Colony", workDone: "CC pavement 35 m, 14 HSC installed", labourCount: 28, equipment: "Mixer ×1", preparedBy: "site.eng1@opgcpl.in" },
    { date: new Date(day(1)), schemeId: DDR.id, site: "Ward 2", workDone: "MDPE 110 mm laid 142 m", labourCount: 22, equipment: "JCB ×1", issues: "Rain stopped work 2 hrs", preparedBy: "a.verma@opgcpl.in", status: "APPROVED" },
  ] });
  const gantt = [["Survey & design", "2026-02-01", "2026-04-15", 100], ["Excavation", "2026-03-15", "2026-09-30", 78], ["Pipe laying — MDPE 90/110", "2026-04-01", "2026-12-31", 46], ["House service connections", "2026-06-01", "2027-03-31", 34], ["Water meters (AMR)", "2026-06-15", "2027-03-31", 33], ["Road reinstatement", "2026-07-01", "2027-05-15", 38], ["Testing & commissioning", "2027-03-01", "2027-06-30", 0]] as const;
  for (const [i, g] of gantt.entries()) await db.ganttTask.create({ data: { schemeId: DDR.id, name: g[0], startDate: new Date(g[1]), endDate: new Date(g[2]), progress: g[3], sortOrder: i } });
  await db.cheque.createMany({ data: [{ number: "004512", date: new Date(day(2)), partyName: "Roorkee Nagar Nigam", amount: 245000, type: "RECEIVED", bank: "SBI" }, { number: "118204", date: new Date(day(9)), partyName: "Kisan Cement Agency", amount: 96500, type: "ISSUED", bank: "SBI" }] });
  await db.recurringBill.create({ data: { partyId: rnn.id, title: "O&M charges — monthly", amount: 85000, frequency: "MONTH", nextDate: new Date("2026-12-01"), sendVia: "WhatsApp, Email" } });
  console.log("Demo data loaded. Login: admin@opgcpl.in / Admin@12345 (other demo users: Demo@12345)");
}

main().then(() => db.$disconnect()).catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
