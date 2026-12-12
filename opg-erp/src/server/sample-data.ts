import { db } from "@/lib/db";
import { moveStock } from "@/lib/stock";

/** Sample masters for a database that is already in use — shared by `npm run db:sample` and the
 *  "Load sample data" button in Admin → Master / Upload Control Panel.
 *  Only adds: nothing is changed or deleted, and a second run adds nothing (every record is
 *  looked up by its name / code first). Returns how many records were added.
 *  What it adds: 2 godowns, 3 customers, 4 suppliers, 1 contractor, 8 items with opening stock,
 *  a complete sample scheme (zones, BOQ with categories, design pipes, consumers with meter and
 *  mobile, a running survey campaign, staff, a notice) — and, for any active scheme that has no
 *  BOQ / design master yet, 8 sample BOQ rows and 8 pipes so the measurement form has
 *  categories and pipe IDs. Everything is marked "(Sample)" or coded S- / SMP-. */
export async function loadSampleData(): Promise<number> {
  let added = 0;

  // ── Godowns
  const godown = async (name: string, address: string, inCharge: string) => {
    const have = await db.godown.findUnique({ where: { name } });
    if (have) return have;
    added++;
    return db.godown.create({ data: { name, address, inCharge } });
  };
  const main = await godown("Main Store — Meerut", "Delhi Road, Meerut, Uttar Pradesh", "Store Keeper — Meerut");
  await godown("Site Store — Field", "Project site", "Site Store Keeper");

  // ── Parties (customers are who we bill, suppliers are who we buy from)
  type P = Parameters<typeof db.party.create>[0]["data"];
  const party = async (d: P) => {
    const have = await db.party.findFirst({ where: { name: d.name, deletedAt: null } });
    if (have) return have;
    added++;
    return db.party.create({ data: d });
  };
  await party({ name: "UP Jal Nigam (Sample)", type: "CUSTOMER", category: "Government client", gstin: "09AAAGU5678L1Z2", state: "Uttar Pradesh", billingAddress: "Civil Lines, Meerut", creditDays: 60 });
  await party({ name: "Meerut Nagar Nigam (Sample)", type: "CUSTOMER", category: "Government client", state: "Uttar Pradesh", billingAddress: "Town Hall, Meerut", creditDays: 45 });
  await party({ name: "Shree Ram Builders (Sample)", type: "CUSTOMER", category: "Other", phone: "9000000001", state: "Uttar Pradesh", billingAddress: "Garh Road, Meerut", creditDays: 30 });
  await party({ name: "Jain Pipes & Fittings (Sample)", type: "SUPPLIER", category: "Material supplier", phone: "9000000002", email: "sales@example.com", gstin: "09AAFCJ2211Q1Z7", state: "Uttar Pradesh", billingAddress: "Delhi Road, Meerut", creditDays: 45 });
  await party({ name: "Kisan Cement Agency (Sample)", type: "SUPPLIER", category: "Material supplier", phone: "9000000003", state: "Uttar Pradesh", billingAddress: "Hapur Road, Meerut", creditDays: 15 });
  await party({ name: "Sharma Hardware Store (Sample)", type: "SUPPLIER", category: "Local vendor", phone: "9000000004", state: "Uttar Pradesh", billingAddress: "Abu Lane, Meerut", creditDays: 7 });
  await party({ name: "Israr Constructions (Sample)", type: "SUPPLIER", category: "Sub-contractor", phone: "9000000005", state: "Uttar Pradesh", billingAddress: "Baghpat Road, Meerut" });

  // ── Contractor master (the name measurement entries are booked against)
  if (!(await db.contractor.findFirst({ where: { OR: [{ code: "C-S01" }, { name: "Israr Constructions (Sample)" }] } }))) {
    await db.contractor.create({ data: { code: "C-S01", name: "Israr Constructions (Sample)", category: "Pipe laying" } });
    added++;
  }

  // ── Items + opening stock in the main store
  // code, name, category, unit, HSN, GST %, sale rate, purchase rate, low-stock alert, opening qty
  const items: [string, string, string, string, string, number, number, number, number, number][] = [
    ["S-MDPE-90", "MDPE Pipe 90 mm PE-100", "Pipes", "MTR", "3917", 18, 118, 96, 500, 2000],
    ["S-MDPE-110", "MDPE Pipe 110 mm PE-100", "Pipes", "MTR", "3917", 18, 356, 312, 300, 800],
    ["S-MDPE-20", "MDPE Pipe 20 mm", "Pipes", "MTR", "3917", 18, 28, 21, 500, 1500],
    ["S-SAD-90", "Saddle 90 mm", "Fittings", "PCS", "3917", 18, 175, 142, 100, 250],
    ["S-FTA-20", "FTA Adapter 20 mm", "Fittings", "PCS", "3917", 18, 48, 36, 200, 600],
    ["S-WM-15", "Water Meter 15 mm", "Meters", "PCS", "9028", 18, 2550, 2150, 50, 120],
    ["S-SV-100", "Sluice Valve 100 mm", "Valves", "PCS", "8481", 18, 6400, 5450, 5, 12],
    ["S-CEM-43", "Cement OPC 43 Grade", "Civil", "BAG", "2523", 28, 410, 365, 100, 300],
  ];
  for (const [code, name, category, unit, hsn, gst, sale, buy, low, qty] of items) {
    if (await db.item.findUnique({ where: { code } })) continue;
    const it = await db.item.create({ data: { code, name, kind: "PRODUCT", category, unit, hsn, gstRate: gst, salePrice: sale, purchasePrice: buy, lowStockAlert: low, defaultGodownId: main.id } });
    await db.$transaction((tx) => moveStock(tx, [{ itemId: it.id, godownId: main.id, qty, rate: buy, type: "OPENING", note: "Opening stock (sample)" }]));
    added++;
  }

  // ── Sample scheme with everything a scheme needs
  let scheme = await db.scheme.findUnique({ where: { code: "SMP-WSS" } });
  if (!scheme) {
    scheme = await db.scheme.create({ data: { code: "SMP-WSS", name: "Sample_Water_Supply_Scheme", department: "UP Jal Nigam (Sample)", division: "Meerut Division", workOrderNo: "WO/SMP/2026/01", agreementValue: 25000000, startDate: new Date("2026-04-01"), endDate: new Date("2027-03-31"), location: "Meerut", managerName: "Project Manager (Sample)", liveBilling: true, progress: 15 } });
    added++;
  }
  for (const z of ["Ward 1", "Ward 2", "Ward 3"]) {
    if (!(await db.zone.findUnique({ where: { schemeId_name: { schemeId: scheme.id, name: z } } }))) { await db.zone.create({ data: { schemeId: scheme.id, name: z } }); added++; }
  }

  // BOQ rows: srNo, category, description, unit, qty, rate. Categories are what Add Measurement offers.
  const boq: [string, string, string, string, number, number][] = [
    ["1.01", "Earthwork", "Excavation in all kinds of soil for pipe trench up to 1.5 m depth", "CUM", 4200, 185],
    ["1.02", "Earthwork", "Back filling of trench with excavated earth in 20 cm layers", "CUM", 3600, 62],
    ["2.01", "Pipe Laying", "Laying & jointing MDPE pipe 90 mm PE-100 PN-10", "MTR", 9500, 96],
    ["2.02", "Pipe Laying", "Laying & jointing MDPE pipe 110 mm PE-100 PN-10", "MTR", 4200, 128],
    ["2.03", "Pipe Laying", "Laying & jointing MDPE pipe 63 mm PE-100 PN-10", "MTR", 6800, 64],
    ["3.01", "Fittings", "Providing & fixing saddle 90 x 20 mm", "NOS", 900, 165],
    ["3.02", "Fittings", "Providing & fixing FTA 20 mm with ferrule", "NOS", 900, 58],
    ["4.01", "House Service Connection", "House service connection 20 mm complete with meter chamber", "NOS", 850, 1450],
    ["5.01", "Valves", "Providing & fixing sluice valve 100 mm with chamber", "NOS", 24, 9800],
    ["6.01", "Civil Works", "Road restoration — CC road 150 mm thick", "SQM", 1200, 780],
  ];
  const addBoq = async (schemeId: string, rows: typeof boq, tag: string) => {
    for (const [srNo, category, description, unit, quantity, rate] of rows) {
      const sr = tag ? `${tag}${srNo}` : srNo;
      if (await db.boqItem.findUnique({ where: { schemeId_srNo: { schemeId, srNo: sr } } })) continue;
      await db.boqItem.create({ data: { schemeId, srNo: sr, category, description: tag ? `${description} (Sample)` : description, unit, quantity, rate } });
      added++;
    }
  };
  // Design master: pipe ID, dia, start node, stop node, length (m), zone
  const pipes: [string, string, string, string, number, string][] = [
    ["P-001", "110 mm", "N-01", "N-02", 120, "Ward 1"], ["P-002", "110 mm", "N-02", "N-03", 95, "Ward 1"],
    ["P-003", "90 mm", "N-03", "N-04", 140, "Ward 1"], ["P-004", "90 mm", "N-02", "N-05", 110, "Ward 2"],
    ["P-005", "90 mm", "N-05", "N-06", 85, "Ward 2"], ["P-006", "63 mm", "N-06", "N-07", 70, "Ward 2"],
    ["P-007", "63 mm", "N-04", "N-08", 60, "Ward 3"], ["P-008", "63 mm", "N-08", "N-09", 75, "Ward 3"],
  ];
  const addPipes = async (schemeId: string, tag: string) => {
    for (const [pipeId, dia, startNode, stopNode, length, zone] of pipes) {
      const id = tag ? `${tag}${pipeId}` : pipeId;
      if (await db.designPipe.findUnique({ where: { schemeId_pipeId: { schemeId, pipeId: id } } })) continue;
      await db.designPipe.create({ data: { schemeId, pipeId: id, dia, startNode: tag + startNode, stopNode: tag + stopNode, length, material: "MDPE", zone } });
      added++;
    }
  };
  await addBoq(scheme.id, boq, "");
  await addPipes(scheme.id, "");

  // Your own schemes that have no BOQ / design master yet: a few sample rows, srNo/pipe IDs start with "S-".
  for (const sc of await db.scheme.findMany({ where: { status: "ACTIVE", id: { not: scheme.id } } })) {
    if ((await db.boqItem.count({ where: { schemeId: sc.id, deletedAt: null } })) === 0) await addBoq(sc.id, boq.slice(0, 8), "S-");
    if ((await db.designPipe.count({ where: { schemeId: sc.id } })) === 0) await addPipes(sc.id, "S-");
  }

  // Consumers on the sample scheme — meter numbers and mobiles, so survey, reading, billing and the
  // complaint QR (SMS by meter number) have someone to work with. Mobiles are placeholders.
  const people = ["Ramesh Kumar", "Sunita Devi", "Mohd. Arif", "Pooja Sharma", "Vikas Tyagi", "Neha Verma", "Rajendra Singh", "Shabnam Begum"];
  for (let i = 0; i < people.length; i++) {
    const meterNo = `SMP-M${String(101 + i)}`;
    if (await db.consumer.findUnique({ where: { meterNo } })) continue;
    await db.consumer.create({ data: { code: `SMP-C${String(101 + i)}`, schemeId: scheme.id, name: `${people[i]} (Sample)`, phone: `90000001${String(i + 1).padStart(2, "0")}`, meterNo, address: `House ${12 + i * 3}, Ward ${(i % 3) + 1}, Meerut`, zone: `Ward ${(i % 3) + 1}`, route: `R-${(i % 2) + 1}`, category: i === 6 ? "Commercial" : "Domestic", connectionSize: "15 mm", lastReading: 100 + i * 37, lastReadingDate: new Date("2026-11-01"), openingArrears: i % 3 === 0 ? 450 : 0 } });
    added++;
  }

  // A running survey campaign on the sample scheme, so Pending Surveys has a list.
  if (!(await db.surveyCampaign.findUnique({ where: { code: "SMP-SURVEY-1" } }))) {
    const now = new Date();
    await db.surveyCampaign.create({ data: { code: "SMP-SURVEY-1", name: "Sample meter survey", schemeId: scheme.id, type: "METER", startAt: new Date(now.getTime() - 86400000), endAt: new Date(now.getTime() + 60 * 86400000), target: people.length, status: "RUNNING" } });
    added++;
  }

  // Staff & labour
  const staff: [string, string, string, string, string, number][] = [
    ["SMP-ST-001", "Site Supervisor (Sample)", "Site Supervisor", "STAFF", "MONTHLY", 22000],
    ["SMP-LB-001", "Labour — Raju (Sample)", "Mason", "LABOUR", "DAILY", 650],
    ["SMP-LB-002", "Labour — Sonu (Sample)", "Helper", "LABOUR", "DAILY", 500],
  ];
  for (const [code, name, role, kind, salaryType, salary] of staff) {
    if (await db.staff.findUnique({ where: { code } })) continue;
    await db.staff.create({ data: { code, name, role, kind, salaryType, salary, schemeId: scheme.id, joinDate: new Date("2026-04-01"), gang: kind === "LABOUR" ? "Team A" : null } });
    added++;
  }

  if (!(await db.notice.findFirst({ where: { title: "Welcome — sample data loaded" } }))) {
    await db.notice.create({ data: { title: "Welcome — sample data loaded", message: "Sample parties, items, scheme, BOQ, design pipes and consumers are marked (Sample) or coded S-/SMP-. Replace them with real data when ready.", fromDate: new Date(), toDate: new Date(Date.now() + 30 * 86400000) } });
    added++;
  }

  return added;
}
