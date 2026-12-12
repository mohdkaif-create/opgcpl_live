import "server-only";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { fmtDate, toNum, isoDate } from "@/lib/money";
import type { CurrentUser } from "@/lib/auth";
import { registerExport } from "./exports";
import { REPORTS, parseRange } from "./reports";
import { DOC_META, DOC_SLUG } from "./documents";

const like = (q: string) => ({ contains: q, mode: "insensitive" as const });
const mask = (u: CurrentUser, v: string | null | undefined) => (u.viewPersonal ? v ?? "" : v ? v.slice(0, 2) + "XXXXXX" + v.slice(-2) : "");
const cols = (h: string[]) => h.map((x) => ({ header: x, key: x }));

registerExport("survey-records", async (u, q) => {
  const sw = await schemeWhere(u);
  const rows = await db.surveyRecord.findMany({ where: { ...sw, ...(q("campaign") ? { campaignId: q("campaign") } : {}), ...(q("type") ? { type: q("type") } : {}), ...(q("surveyor") ? { surveyorEmail: q("surveyor") } : {}), ...(q("dup") === "Duplicates" ? { isDuplicate: true } : {}), ...(q("q") ? { OR: [{ meterNo: like(q("q")) }, { consumerName: like(q("q")) }] } : {}) }, include: { campaign: true }, orderBy: { srn: "desc" } });
  const H = ["SRN", "Timestamp", "Campaign", "Type", "Surveyor", "Meter No", "Consumer Name", "Contact No", "Status", "Condition", "Reading", "New/Old", "Area", "Address", "GPS", "Duplicate", "Verified"];
  return { name: "DDRA_Survey_Records", module: "survey", columns: cols(H), rows: rows.map((r) => ({ SRN: r.srn, Timestamp: r.createdAt.toISOString(), Campaign: r.campaign.code, Type: r.type, Surveyor: r.surveyorEmail ?? "upload", "Meter No": r.meterNo, "Consumer Name": r.consumerName, "Contact No": mask(u, r.phone), Status: r.status, Condition: r.condition, Reading: r.reading != null ? toNum(r.reading) : "", "New/Old": r.newOld, Area: r.area, Address: r.address, GPS: r.gps, Duplicate: r.isDuplicate ? "Yes" : "", Verified: r.verified ? "Yes" : "" })) };
});

registerExport("consumers", async (u, q) => {
  const sw = await schemeWhere(u);
  const rows = await db.consumer.findMany({ where: { ...sw, ...(q("status") ? { status: q("status") } : {}), ...(q("zone") ? { zone: q("zone") } : {}), ...(q("q") ? { OR: [{ code: like(q("q")) }, { name: like(q("q")) }, { meterNo: like(q("q")) }] } : {}) }, orderBy: { code: "asc" } });
  const H = ["Consumer Code", "Name", "Father/Husband", "Phone", "Meter No", "Address", "Zone", "Route", "Category", "Status", "Status Since", "Updated From", "Last Reading", "Last Reading Date", "Opening Arrears"];
  return { name: "Consumer_Master", module: "dhandera", columns: cols(H), rows: rows.map((c) => ({ "Consumer Code": c.code, Name: c.name, "Father/Husband": c.fatherName, Phone: mask(u, c.phone), "Meter No": c.meterNo, Address: c.address, Zone: c.zone, Route: c.route, Category: c.category, Status: c.status, "Status Since": fmtDate(c.statusSince), "Updated From": c.statusSource, "Last Reading": toNum(c.lastReading), "Last Reading Date": fmtDate(c.lastReadingDate), "Opening Arrears": toNum(c.openingArrears) })) };
});

registerExport("complaints", async (u, q) => {
  const sw = await schemeWhere(u);
  const rows = await db.complaint.findMany({ where: { ...sw, ...(q("status") ? { status: q("status") } : {}), ...(q("type") ? { type: q("type") } : {}), ...(q("q") ? { OR: [{ complaintNo: like(q("q")) }, { name: like(q("q")) }, { consumerCode: like(q("q")) }] } : {}) }, orderBy: { createdAt: "desc" } });
  const H = ["Complaint No", "Date", "Source", "Consumer Code", "Name", "Number", "Meter No", "Demand No", "Address", "Type", "Priority", "Description", "Assigned To", "Status", "Resolved At"];
  return { name: "Complaint_Register", module: "dhandera", columns: cols(H), rows: rows.map((c) => ({ "Complaint No": c.complaintNo, Date: c.createdAt.toISOString(), Source: c.source, "Consumer Code": c.consumerCode, Name: c.name, Number: mask(u, c.phone), "Meter No": c.meterNo, "Demand No": c.demandNo, Address: c.address, Type: c.type, Priority: c.priority, Description: c.description, "Assigned To": c.assignedTo, Status: c.status, "Resolved At": c.resolvedAt?.toISOString() ?? "" })) };
});

registerExport("water-bills", async (u, q) => {
  const sw = await schemeWhere(u);
  const rows = await db.consumerBill.findMany({ where: { ...sw, ...(q("status") && q("status") !== "OVERDUE" ? { status: q("status") } : {}), ...(q("mode") ? { mode: q("mode") } : {}), ...(q("q") ? { OR: [{ billNo: like(q("q")) }, { demandNo: like(q("q")) }, { consumer: { name: like(q("q")) } }] } : {}) }, include: { consumer: true }, orderBy: { createdAt: "desc" } });
  const H = ["Bill No", "Demand No", "Bill Date", "Consumer Code", "Name", "Meter No", "Prev", "Curr", "Units", "Charges", "Arrears", "Net Payable", "Paid", "Balance", "Due Date", "Mode", "Status", "Tariff Version", "Provisional"];
  return { name: "Bill_Demand_Register", module: "billing", columns: cols(H), rows: rows.map((b) => { const s = b.tariffSnapshot as { version?: number; confirmed?: boolean }; return { "Bill No": b.billNo, "Demand No": b.demandNo, "Bill Date": b.billDate.toISOString(), "Consumer Code": b.consumer.code, Name: b.consumer.name, "Meter No": b.consumer.meterNo, Prev: toNum(b.prevReading), Curr: toNum(b.currReading), Units: toNum(b.units), Charges: toNum(b.charges), Arrears: toNum(b.arrears), "Net Payable": toNum(b.total), Paid: toNum(b.paidAmount), Balance: toNum(b.total) - toNum(b.paidAmount), "Due Date": isoDate(b.dueDate), Mode: b.mode, Status: b.status, "Tariff Version": s?.version ?? "", Provisional: s?.confirmed === false ? "Yes" : "" }; }) };
});

// Accounts reports → Excel (key "report-<name>")
for (const [k, def] of Object.entries(REPORTS)) {
  registerExport(`report-${k}`, async (_u, q) => {
    const r = await def.run(parseRange({ from: q("from") || undefined, to: q("to") || undefined }));
    return { name: r.title.replace(/\W+/g, "_").slice(0, 30), module: k === "audit" ? "accounts" : "reports", columns: r.cols.map((c) => ({ header: c.h, key: c.k })), rows: r.total ? [...r.rows, { ...r.total, [r.cols[0].k]: "Total" }] : r.rows };
  });
}

registerExport("expenses", async () => {
  const rows = await db.expense.findMany({ orderBy: { date: "desc" } });
  const H = ["Number", "Date", "Category", "Paid To", "Amount", "GST", "Mode", "Notes"];
  return { name: "Expenses", module: "accounts", columns: cols(H), rows: rows.map((e) => ({ Number: e.number, Date: fmtDate(e.date), Category: e.category, "Paid To": e.partyName, Amount: toNum(e.amount), GST: toNum(e.gstAmount), Mode: e.mode, Notes: e.notes })) };
});
for (const dir of ["in", "out"]) registerExport(`payments-${dir}`, async () => {
  const rows = await db.payment.findMany({ where: { direction: dir.toUpperCase(), partyId: { not: null } }, orderBy: { date: "desc" } });
  const ps = new Map((await db.party.findMany()).map((p) => [p.id, p.name]));
  const H = ["Number", "Date", "Party", "Mode", "Reference", "Amount"];
  return { name: `Payment_${dir}`, module: "accounts", columns: cols(H), rows: rows.map((p) => ({ Number: p.number, Date: fmtDate(p.date), Party: ps.get(p.partyId!), Mode: p.mode, Reference: p.reference, Amount: toNum(p.amount) })) };
});
for (const [slug, type] of Object.entries(DOC_SLUG)) registerExport(`docs-${slug}`, async (_u, q) => {
  const rows = await db.document.findMany({ where: { type, ...(q("status") && q("status") !== "OVERDUE" ? { status: q("status") } : {}) }, orderBy: { date: "desc" } });
  const ps = new Map((await db.party.findMany()).map((p) => [p.id, p]));
  const H = ["Number", "Date", "Due Date", "Party", "GSTIN", "Taxable", "CGST", "SGST", "IGST", "TDS", "Total", "Paid", "Status"];
  return { name: DOC_META[type].plural.replace(/\W+/g, "_").slice(0, 30), module: "accounts", columns: cols(H), rows: rows.map((d) => ({ Number: d.number, Date: fmtDate(d.date), "Due Date": fmtDate(d.dueDate), Party: ps.get(d.partyId)?.name, GSTIN: ps.get(d.partyId)?.gstin, Taxable: toNum(d.subtotal), CGST: toNum(d.cgst), SGST: toNum(d.sgst), IGST: toNum(d.igst), TDS: toNum(d.tds), Total: toNum(d.total), Paid: toNum(d.paidAmount), Status: d.status })) };
});
registerExport("stock-summary", async () => {
  const r = await REPORTS.stock.run(parseRange({}));
  return { name: "Stock_Summary", module: "inventory", columns: r.cols.map((c) => ({ header: c.h, key: c.k })), rows: r.rows };
});

registerExport("audit", async (_u, q) => {
  const rows = await db.auditLog.findMany({ where: { ...(q("user") ? { actorEmail: q("user") } : {}), ...(q("action") ? { action: q("action") } : {}), ...(q("entity") ? { entityType: q("entity") } : {}) }, orderBy: { createdAt: "desc" }, take: 50000 });
  const H = ["Time", "User", "Action", "Entity", "Record", "Summary", "Reason", "IP"];
  return { name: "Audit_Log", module: "admin", columns: cols(H), rows: rows.map((r) => ({ Time: r.createdAt.toISOString(), User: r.actorEmail, Action: r.action, Entity: r.entityType, Record: r.entityId, Summary: r.summary, Reason: r.reason, IP: r.ip })) };
});


// Department bills — the column layout the client already uses in their payment register.
registerExport("dept-bills", async (_u, q) => {
  const rows = await db.deptBill.findMany({
    where: { ...(q("state") ? { state: q("state") } : {}), ...(q("status") ? { status: q("status") } : {}) },
    include: { deductions: true }, orderBy: { billDate: "asc" },
  });
  const parties = new Map((await db.party.findMany({ select: { id: true, name: true } })).map((p) => [p.id, p.name]));
  const heads = [...new Set(rows.flatMap((r) => r.deductions.map((d) => d.head)))].sort();
  const base = ["Serial No.", "State", "Bill Category", "Party Name", "OPG Tax Invoice No", "Bill Date", "Party Invoice No", "Site Name", "CB/WO No", "Work Done", "GST", "Freight Other", "Discount", "TCS", "Bill Amount", "CGST", "SGST", "IGST"];
  const tail = ["Total Deduction", "Received Amt In A/C", "Payment Date", "Status", "Remarks"];
  return {
    name: "Payment_Records", module: "accounts", columns: cols([...base, ...heads, ...tail]),
    rows: rows.map((r) => ({
      "Serial No.": r.serialNo, State: r.state, "Bill Category": r.billCategory ?? "", "Party Name": parties.get(r.partyId) ?? "",
      "OPG Tax Invoice No": r.invoiceNo, "Bill Date": isoDate(r.billDate), "Party Invoice No": r.partyInvoiceNo ?? "",
      "Site Name": r.siteName ?? "", "CB/WO No": r.workOrderNo ?? "", "Work Done": toNum(r.workDone), GST: `${toNum(r.gstRate)}%`,
      "Freight Other": toNum(r.freightOther), Discount: toNum(r.discount), TCS: toNum(r.tcs), "Bill Amount": toNum(r.billAmount),
      CGST: toNum(r.cgst), SGST: toNum(r.sgst), IGST: toNum(r.igst),
      ...Object.fromEntries(heads.map((h) => [h, toNum(r.deductions.find((d) => d.head === h)?.amount ?? 0)])),
      "Total Deduction": toNum(r.totalDeduction), "Received Amt In A/C": toNum(r.receivedAmount),
      "Payment Date": r.paymentDate ? isoDate(r.paymentDate) : "", Status: r.status, Remarks: r.remarks ?? "",
    })),
  };
});
