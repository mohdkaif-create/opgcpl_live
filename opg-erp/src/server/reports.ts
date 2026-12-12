import "server-only";
import { db } from "@/lib/db";
import { D, fmtDate, fmtDateTime, toNum } from "@/lib/money";
import { partyBalances } from "@/lib/posting";
import { bankBalances, stockValue } from "./acc-queries";
import { DOC_META } from "./documents";

export type Col = { h: string; k: string; money?: boolean; num?: boolean };
export type Report = { title: string; sub: string; cols: Col[]; rows: Record<string, unknown>[]; total?: Record<string, unknown>; note?: string; dates?: boolean };
type R = { from: Date; to: Date };
const range = ({ from, to }: R) => ({ gte: from, lte: to });
const m = (n: unknown) => toNum(n as never);

export const REPORTS: Record<string, { title: string; group: string; desc: string; run: (r: R) => Promise<Report> }> = {
  gstr1: { title: "GSTR-1 (sales)", group: "GST", desc: "Outward supplies — B2B and B2C invoice-wise", run: async (r) => {
    const docs = await db.document.findMany({ where: { type: { in: ["SALE", "SALE_RETURN"] }, status: { not: "CANCELLED" }, date: range(r) }, orderBy: { date: "asc" } });
    const ps = new Map((await db.party.findMany({ where: { id: { in: docs.map((d) => d.partyId) } } })).map((p) => [p.id, p]));
    const rows = docs.map((d) => { const s = d.type === "SALE_RETURN" ? -1 : 1; const p = ps.get(d.partyId); return { date: fmtDate(d.date), no: d.number, type: d.type === "SALE" ? (p?.gstin ? "B2B" : "B2C") : "Credit note", party: p?.name, gstin: p?.gstin ?? "", pos: d.placeOfSupply, taxable: s * m(d.subtotal), cgst: s * m(d.cgst), sgst: s * m(d.sgst), igst: s * m(d.igst), total: s * m(d.total) }; });
    return { title: "GSTR-1 — outward supplies", sub: "Sales invoices and credit notes", dates: true, cols: [{ h: "Date", k: "date" }, { h: "Invoice", k: "no" }, { h: "Type", k: "type" }, { h: "Party", k: "party" }, { h: "GSTIN", k: "gstin" }, { h: "Place of supply", k: "pos" }, { h: "Taxable", k: "taxable", money: true }, { h: "CGST", k: "cgst", money: true }, { h: "SGST", k: "sgst", money: true }, { h: "IGST", k: "igst", money: true }, { h: "Total", k: "total", money: true }], rows, total: sumCols(rows, ["taxable", "cgst", "sgst", "igst", "total"]), note: "Verify against the GST portal before filing. Rates and classification follow the item master." };
  } },
  gstr2: { title: "GSTR-2 (purchases)", group: "GST", desc: "Inward supplies for input tax credit", run: async (r) => {
    const docs = await db.document.findMany({ where: { type: { in: ["PURCHASE", "PURCHASE_RETURN"] }, status: { not: "CANCELLED" }, date: range(r) }, orderBy: { date: "asc" } });
    const ps = new Map((await db.party.findMany({ where: { id: { in: docs.map((d) => d.partyId) } } })).map((p) => [p.id, p]));
    const rows = docs.map((d) => { const s = d.type === "PURCHASE_RETURN" ? -1 : 1; const p = ps.get(d.partyId); return { date: fmtDate(d.date), no: d.number, party: p?.name, gstin: p?.gstin ?? "unregistered", taxable: s * m(d.subtotal), cgst: s * m(d.cgst), sgst: s * m(d.sgst), igst: s * m(d.igst), total: s * m(d.total) }; });
    return { title: "GSTR-2 — inward supplies", sub: "Purchase invoices and debit notes", dates: true, cols: [{ h: "Date", k: "date" }, { h: "Bill", k: "no" }, { h: "Supplier", k: "party" }, { h: "GSTIN", k: "gstin" }, { h: "Taxable", k: "taxable", money: true }, { h: "CGST", k: "cgst", money: true }, { h: "SGST", k: "sgst", money: true }, { h: "IGST", k: "igst", money: true }, { h: "Total", k: "total", money: true }], rows, total: sumCols(rows, ["taxable", "cgst", "sgst", "igst", "total"]) };
  } },
  gstr3b: { title: "GSTR-3B summary", group: "GST", desc: "Output tax, input tax credit and net payable", run: async (r) => {
    const agg = async (types: ("SALE" | "SALE_RETURN" | "PURCHASE" | "PURCHASE_RETURN")[]) => db.document.aggregate({ where: { type: { in: types }, status: { not: "CANCELLED" }, date: range(r) }, _sum: { subtotal: true, cgst: true, sgst: true, igst: true } });
    const [s, sr, p, pr, ex] = await Promise.all([agg(["SALE"]), agg(["SALE_RETURN"]), agg(["PURCHASE"]), agg(["PURCHASE_RETURN"]), db.expense.aggregate({ where: { date: range(r) }, _sum: { gstAmount: true } })]);
    const v = (a: typeof s, k: "subtotal" | "cgst" | "sgst" | "igst") => m(a._sum[k]);
    const out = { taxable: v(s, "subtotal") - v(sr, "subtotal"), cgst: v(s, "cgst") - v(sr, "cgst"), sgst: v(s, "sgst") - v(sr, "sgst"), igst: v(s, "igst") - v(sr, "igst") };
    const exg = m(ex._sum.gstAmount);
    const inp = { taxable: v(p, "subtotal") - v(pr, "subtotal"), cgst: v(p, "cgst") - v(pr, "cgst") + exg / 2, sgst: v(p, "sgst") - v(pr, "sgst") + exg / 2, igst: v(p, "igst") - v(pr, "igst") };
    const rows = [{ head: "3.1 Outward taxable supplies", ...out }, { head: "4. Eligible ITC (purchases + expenses)", ...inp }, { head: "Net tax payable (before set-off rules)", taxable: "", cgst: out.cgst - inp.cgst, sgst: out.sgst - inp.sgst, igst: out.igst - inp.igst }];
    return { title: "GSTR-3B summary", sub: "Computed from posted documents", dates: true, cols: [{ h: "Particulars", k: "head" }, { h: "Taxable value", k: "taxable", money: true }, { h: "CGST", k: "cgst", money: true }, { h: "SGST", k: "sgst", money: true }, { h: "IGST", k: "igst", money: true }], rows, note: "Cross-utilisation of IGST/CGST/SGST credit follows GST set-off rules and is to be confirmed by the tax consultant." };
  } },
  hsn: { title: "HSN summary", group: "GST", desc: "HSN-wise quantity, taxable value and tax on sales", run: async (r) => {
    const lines = await db.documentLine.findMany({ where: { document: { type: "SALE", status: { not: "CANCELLED" }, date: range(r) } } });
    const g = new Map<string, { hsn: string; unit: string; qty: number; taxable: number; tax: number; rate: number }>();
    for (const l of lines) { const k = `${l.hsn ?? "-"}|${m(l.taxRate)}`; const x = g.get(k) ?? { hsn: l.hsn ?? "-", unit: l.unit ?? "", qty: 0, taxable: 0, tax: 0, rate: m(l.taxRate) }; x.qty += m(l.qty); x.taxable += m(l.taxable); x.tax += m(l.taxAmount); g.set(k, x); }
    const rows = [...g.values()].map((x) => ({ ...x, rate: `${x.rate}%`, total: x.taxable + x.tax }));
    return { title: "HSN-wise summary of outward supplies", sub: "Sales invoices", dates: true, cols: [{ h: "HSN", k: "hsn" }, { h: "UQC", k: "unit" }, { h: "Qty", k: "qty", num: true }, { h: "Rate", k: "rate" }, { h: "Taxable", k: "taxable", money: true }, { h: "Tax", k: "tax", money: true }, { h: "Total", k: "total", money: true }], rows, total: sumCols(rows, ["taxable", "tax", "total"]) };
  } },
  daybook: { title: "Day book", group: "Transactions", desc: "All vouchers in date order", run: async (r) => {
    const es = await db.journalEntry.findMany({ where: { date: range(r) }, include: { lines: { include: { account: true } } }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] });
    const rows = es.flatMap((e) => e.lines.map((l, i) => ({ date: i ? "" : fmtDate(e.date), vno: i ? "" : e.voucherNo, type: i ? "" : e.voucherType, narration: i ? "" : e.narration, account: l.account.name, debit: m(l.debit) || "", credit: m(l.credit) || "", status: i ? "" : e.status })));
    return { title: "Day book", sub: "Journal vouchers with ledger lines", dates: true, cols: [{ h: "Date", k: "date" }, { h: "Voucher", k: "vno" }, { h: "Type", k: "type" }, { h: "Narration", k: "narration" }, { h: "Ledger", k: "account" }, { h: "Debit", k: "debit", money: true }, { h: "Credit", k: "credit", money: true }, { h: "Status", k: "status" }], rows, total: sumCols(rows, ["debit", "credit"]) };
  } },
  tb: { title: "Trial balance", group: "Financial", desc: "Ledger-wise debit / credit totals — must tally", run: async (r) => {
    const accts = await db.ledgerAccount.findMany({ orderBy: { code: "asc" } });
    const sums = await db.journalLine.groupBy({ by: ["accountId"], where: { entry: { date: { lte: r.to } } }, _sum: { debit: true, credit: true } });
    const rows = accts.map((a) => { const s = sums.find((x) => x.accountId === a.id); const bal = m(s?._sum.debit) - m(s?._sum.credit); return { code: a.code, name: a.name, group: a.group, debit: bal > 0 ? bal : 0, credit: bal < 0 ? -bal : 0 }; }).filter((x) => x.debit || x.credit);
    const t = sumCols(rows, ["debit", "credit"]);
    return { title: `Trial balance as on ${fmtDate(r.to)}`, sub: Math.abs(m(t.debit) - m(t.credit)) < 0.01 ? "Tallied ✓" : "NOT TALLIED — investigate", cols: [{ h: "Code", k: "code" }, { h: "Ledger", k: "name" }, { h: "Group", k: "group" }, { h: "Debit", k: "debit", money: true }, { h: "Credit", k: "credit", money: true }], rows, total: t, dates: true, note: "Party opening balances kept on the party master are shown in party ledgers; the trial balance includes posted vouchers only." };
  } },
  pl: { title: "Profit & loss", group: "Financial", desc: "Income and expenses for the period", run: async (r) => {
    const rows = await groupBalances(r, ["INCOME", "EXPENSE"], true);
    const inc = rows.filter((x) => x.group === "INCOME").reduce((t, x) => t + m(x.amount), 0), exp = rows.filter((x) => x.group === "EXPENSE").reduce((t, x) => t + m(x.amount), 0);
    return { title: "Profit & loss", sub: `Net ${inc - exp >= 0 ? "profit" : "loss"}: ₹${Math.abs(inc - exp).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`, dates: true, cols: [{ h: "Group", k: "group" }, { h: "Ledger", k: "name" }, { h: "Amount", k: "amount", money: true }], rows: [...rows, { group: "", name: "Total income", amount: inc }, { group: "", name: "Total expenses", amount: exp }, { group: "", name: inc - exp >= 0 ? "Net profit" : "Net loss", amount: Math.abs(inc - exp) }], note: "Purchases are expensed when booked (periodic inventory); closing stock valuation is shown in the Stock summary." };
  } },
  bs: { title: "Balance sheet", group: "Financial", desc: "Assets, liabilities and capital as on date", run: async (r) => {
    const all = await groupBalances({ from: new Date("2000-01-01"), to: r.to }, ["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"], false);
    const pnl = all.filter((x) => x.group === "INCOME").reduce((t, x) => t + m(x.amount), 0) - all.filter((x) => x.group === "EXPENSE").reduce((t, x) => t + m(x.amount), 0);
    const rows = [...all.filter((x) => ["LIABILITY", "EQUITY"].includes(x.group as string)), { group: "EQUITY", name: "Profit & loss (current)", amount: pnl }, ...all.filter((x) => x.group === "ASSET")];
    const assets = rows.filter((x) => x.group === "ASSET").reduce((t, x) => t + m(x.amount), 0), liab = rows.filter((x) => x.group !== "ASSET").reduce((t, x) => t + m(x.amount), 0);
    return { title: `Balance sheet as on ${fmtDate(r.to)}`, sub: Math.abs(assets - liab) < 0.01 ? "Balanced ✓" : "Difference — check opening balances", dates: true, cols: [{ h: "Side", k: "group" }, { h: "Ledger", k: "name" }, { h: "Amount", k: "amount", money: true }], rows: [...rows, { group: "", name: "Total assets", amount: assets }, { group: "", name: "Total liabilities + capital", amount: liab }] };
  } },
  outstanding: { title: "Party outstanding", group: "Party", desc: "Receivable / payable per party", run: async () => {
    const [ps, bal] = await Promise.all([db.party.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }), partyBalances(db)]);
    const rows = ps.map((p) => { const b = m(bal.get(p.id) ?? 0); return { name: p.name, type: p.type.toLowerCase(), phone: p.phone, receivable: b > 0 ? b : 0, payable: b < 0 ? -b : 0 }; }).filter((x) => x.receivable || x.payable);
    return { title: "Party outstanding", sub: "Opening balance + posted entries", cols: [{ h: "Party", k: "name" }, { h: "Type", k: "type" }, { h: "Mobile", k: "phone" }, { h: "Receivable", k: "receivable", money: true }, { h: "Payable", k: "payable", money: true }], rows, total: sumCols(rows, ["receivable", "payable"]) };
  } },
  ageing: { title: "Receivable ageing", group: "Party", desc: "Unpaid invoices by days overdue", run: async () => {
    const docs = await db.document.findMany({ where: { type: "SALE", status: { in: ["UNPAID", "PARTIALLY_PAID"] } } });
    const ps = new Map((await db.party.findMany()).map((p) => [p.id, p.name])); const now = Date.now();
    const g = new Map<string, Record<string, number>>();
    for (const d of docs) { const due = D(d.total).minus(d.tds).minus(d.paidAmount).toNumber(); const days = Math.floor((now - (d.dueDate ?? d.date).getTime()) / 864e5); const b = days <= 0 ? "current" : days <= 30 ? "d30" : days <= 60 ? "d60" : days <= 90 ? "d90" : "d90p"; const x = g.get(d.partyId) ?? { current: 0, d30: 0, d60: 0, d90: 0, d90p: 0 }; x[b] += due; g.set(d.partyId, x); }
    const rows = [...g.entries()].map(([id, x]) => ({ name: ps.get(id), ...x, total: Object.values(x).reduce((a, b) => a + b, 0) }));
    return { title: "Receivable ageing", sub: "By due date", cols: [{ h: "Party", k: "name" }, { h: "Not due", k: "current", money: true }, { h: "1–30", k: "d30", money: true }, { h: "31–60", k: "d60", money: true }, { h: "61–90", k: "d90", money: true }, { h: "90+", k: "d90p", money: true }, { h: "Total", k: "total", money: true }], rows, total: sumCols(rows, ["current", "d30", "d60", "d90", "d90p", "total"]) };
  } },
  stock: { title: "Stock summary", group: "Inventory", desc: "Quantity and value per item", run: async () => {
    const rows = (await stockValue()).map((s) => ({ name: s.name, code: s.code, category: s.category, qty: toNum(s.stock), unit: s.unit, rate: toNum(s.purchasePrice), value: toNum(s.value), low: toNum(s.lowStockAlert) > 0 && s.stock.lessThanOrEqualTo(s.lowStockAlert) ? "LOW" : "" }));
    return { title: "Stock summary", sub: "Valued at purchase price", cols: [{ h: "Item", k: "name" }, { h: "Code", k: "code" }, { h: "Category", k: "category" }, { h: "Qty", k: "qty", num: true }, { h: "Unit", k: "unit" }, { h: "Rate", k: "rate", money: true }, { h: "Value", k: "value", money: true }, { h: "", k: "low" }], rows, total: sumCols(rows, ["value"]) };
  } },
  lowstock: { title: "Low stock", group: "Inventory", desc: "Items at or below alert level", run: async () => {
    const rows = (await stockValue()).filter((s) => toNum(s.lowStockAlert) > 0 && s.stock.lessThanOrEqualTo(s.lowStockAlert)).map((s) => ({ name: s.name, qty: toNum(s.stock), alert: toNum(s.lowStockAlert), unit: s.unit }));
    return { title: "Low stock", sub: "Reorder list", cols: [{ h: "Item", k: "name" }, { h: "In stock", k: "qty", num: true }, { h: "Alert at", k: "alert", num: true }, { h: "Unit", k: "unit" }], rows };
  } },
  expense: { title: "Expense report", group: "Transactions", desc: "Expenses by category", run: async (r) => {
    const g = await db.expense.groupBy({ by: ["category"], where: { date: range(r) }, _sum: { amount: true, gstAmount: true }, _count: true });
    const rows = g.map((x) => ({ category: x.category, count: x._count, gst: m(x._sum.gstAmount), amount: m(x._sum.amount) }));
    return { title: "Expenses by category", sub: "", dates: true, cols: [{ h: "Category", k: "category" }, { h: "Entries", k: "count", num: true }, { h: "GST", k: "gst", money: true }, { h: "Amount", k: "amount", money: true }], rows, total: sumCols(rows, ["gst", "amount"]) };
  } },
  cashbank: { title: "Cash & bank summary", group: "Transactions", desc: "Balances of all money accounts", run: async () => {
    const rows = (await bankBalances()).map((b) => ({ name: b.name, type: b.type, no: b.accountNo, balance: toNum(b.balance) }));
    return { title: "Cash & bank summary", sub: "Current balances", cols: [{ h: "Account", k: "name" }, { h: "Type", k: "type" }, { h: "Account no.", k: "no" }, { h: "Balance", k: "balance", money: true }], rows, total: sumCols(rows, ["balance"]) };
  } },
  billprofit: { title: "Bill-wise profit", group: "Transactions", desc: "Sale value vs item purchase cost per invoice", run: async (r) => {
    const docs = await db.document.findMany({ where: { type: "SALE", status: { not: "CANCELLED" }, date: range(r) }, include: { lines: true }, orderBy: { date: "asc" } });
    const items = new Map((await db.item.findMany()).map((i) => [i.id, i])); const ps = new Map((await db.party.findMany()).map((p) => [p.id, p.name]));
    const rows = docs.map((d) => { const sale = m(d.subtotal); const cost = d.lines.reduce((t, l) => t + m(l.qty) * m(items.get(l.itemId)?.purchasePrice ?? 0), 0); return { date: fmtDate(d.date), no: d.number, party: ps.get(d.partyId), sale, cost, profit: sale - cost, margin: sale ? `${(((sale - cost) / sale) * 100).toFixed(1)}%` : "" }; });
    return { title: "Bill-wise profit", sub: "Cost at current item purchase price", dates: true, cols: [{ h: "Date", k: "date" }, { h: "Invoice", k: "no" }, { h: "Party", k: "party" }, { h: "Sale (taxable)", k: "sale", money: true }, { h: "Cost", k: "cost", money: true }, { h: "Profit", k: "profit", money: true }, { h: "Margin", k: "margin" }], rows, total: sumCols(rows, ["sale", "cost", "profit"]) };
  } },
  docs: { title: "Document register", group: "Transactions", desc: "All sales & purchase documents", run: async (r) => {
    const docs = await db.document.findMany({ where: { date: range(r) }, orderBy: { date: "asc" } }); const ps = new Map((await db.party.findMany()).map((p) => [p.id, p.name]));
    const rows = docs.map((d) => ({ date: fmtDate(d.date), type: DOC_META[d.type].title, no: d.number, party: ps.get(d.partyId), total: m(d.total), paid: m(d.paidAmount), status: d.status }));
    return { title: "Document register", sub: "", dates: true, cols: [{ h: "Date", k: "date" }, { h: "Type", k: "type" }, { h: "Number", k: "no" }, { h: "Party", k: "party" }, { h: "Total", k: "total", money: true }, { h: "Paid", k: "paid", money: true }, { h: "Status", k: "status" }], rows };
  } },
  audit: { title: "Audit trail", group: "Control", desc: "Who changed what and when (accounts)", run: async (r) => {
    const logs = await db.auditLog.findMany({ where: { createdAt: { gte: r.from, lte: new Date(r.to.getTime() + 864e5) }, entityType: { in: ["Document", "Payment", "Expense", "JournalEntry", "BankAccount", "Cheque", "Item", "Staff", "Setting"] } }, orderBy: { createdAt: "desc" }, take: 2000 });
    const rows = logs.map((l) => ({ at: fmtDateTime(l.createdAt), by: l.actorEmail, action: l.action, entity: l.entityType, summary: l.summary, reason: l.reason }));
    return { title: "Accounts audit trail", sub: "Append-only log", dates: true, cols: [{ h: "Time", k: "at" }, { h: "User", k: "by" }, { h: "Action", k: "action" }, { h: "Entity", k: "entity" }, { h: "Summary", k: "summary" }, { h: "Reason", k: "reason" }], rows };
  } },
};

function sumCols(rows: Record<string, unknown>[], keys: string[]) { return Object.fromEntries(keys.map((k) => [k, rows.reduce((t, r) => t + (typeof r[k] === "number" ? (r[k] as number) : 0), 0)])); }
async function groupBalances(r: R, groups: string[], periodOnly: boolean) {
  const accts = await db.ledgerAccount.findMany({ where: { group: { in: groups } }, orderBy: { code: "asc" } });
  const sums = await db.journalLine.groupBy({ by: ["accountId"], where: { accountId: { in: accts.map((a) => a.id) }, entry: { date: periodOnly ? range(r) : { lte: r.to } } }, _sum: { debit: true, credit: true } });
  return accts.map((a) => { const s = sums.find((x) => x.accountId === a.id); const dr = m(s?._sum.debit) - m(s?._sum.credit); return { group: a.group, name: a.name, amount: a.group === "ASSET" || a.group === "EXPENSE" ? dr : -dr }; }).filter((x) => Math.abs(x.amount) > 0.004);
}
export function parseRange(sp: { from?: string; to?: string }): R {
  const now = new Date(); const fy = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return { from: sp.from ? new Date(sp.from) : new Date(`${fy}-04-01`), to: sp.to ? new Date(sp.to) : new Date(now.toISOString().slice(0, 10)) };
}
