import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { lookup } from "@/lib/masters";
import { allowedSchemes } from "@/lib/scope";
import { fmtDate, inr, toNum } from "@/lib/money";
import { BarChart, Kpis, PageHead } from "@/components/ui";
import { DataTable, dateRange, listParams, type SP } from "@/components/table";
import { ActionForm, Field, Submit } from "@/components/forms";
import { saveExpense } from "../actions";

export default async function Expenses({ searchParams }: { searchParams: Promise<SP & { new?: string }> }) {
  const u = await pagePerm("accounts");
  const sp = await searchParams; const p = listParams(sp);
  const where = { ...(p.f("category") ? { category: p.f("category") } : {}), ...(p.f("scheme") ? { schemeId: p.f("scheme") } : {}), ...(dateRange(p) ? { date: dateRange(p) } : {}), ...(p.q ? { OR: [{ number: { contains: p.q, mode: "insensitive" as const } }, { partyName: { contains: p.q, mode: "insensitive" as const } }, { notes: { contains: p.q, mode: "insensitive" as const } }] } : {}) };
  const [rows, total, sum, byCat, schemes, banks, CATS, MODES] = await Promise.all([db.expense.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip: (p.page - 1) * p.size, take: p.size }), db.expense.count({ where }), db.expense.aggregate({ where, _sum: { amount: true, gstAmount: true } }), db.expense.groupBy({ by: ["category"], where, _sum: { amount: true } }), allowedSchemes(u), db.bankAccount.findMany({ orderBy: { name: "asc" } }), lookup("EXPENSE_CATEGORY"), lookup("PAYMENT_MODE")]);
  const sn = new Map(schemes.map((s) => [s.id, s.name])); const bn = new Map(banks.map((b) => [b.id, b.name]));
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="Expenses" sub="Indirect expenses with input GST · posted to Expenses and the paying account" crumbs={[["Accounts"]]}>{can(u, "accounts", "create") && <Link className="btn p" href="/accounts/expenses?new=1">+ Add expense</Link>}</PageHead>
      {sp.new && can(u, "accounts", "create") && <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Add expense</h3><div className="grow" /><Link className="btn sm" href="/accounts/expenses">Close</Link></div><div className="cb">
        <ActionForm action={saveExpense} encType className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Save expense</Submit></div>}>
          <Field name="date" label="Date" type="date" required defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })} /><Field name="category" label="Category" type="select" required options={CATS} />
          <Field name="partyName" label="Paid to" /><Field name="schemeId" label="Scheme / project" type="select" options={schemes.map((s) => [s.id, s.name])} blank="— general —" />
          <Field name="amount" label="Total amount incl. GST (₹)" type="number" required min={0} /><Field name="gstAmount" label="GST included (₹)" type="number" min={0} defaultValue={0} hint="Claimable input GST, split CGST/SGST" />
          <Field name="mode" label="Payment mode" type="select" required options={MODES} defaultValue="Cash" /><Field name="bankAccountId" label="Paid from" type="select" required options={banks.map((b) => [b.id, b.name])} defaultValue={banks.find((b) => b.type === "CASH")?.id} />
          <Field name="attachment" label="Bill / receipt" type="file" /><Field name="notes" label="Notes" type="textarea" full />
        </ActionForm></div></div>}
      <div className="grid g21">
        <div>
          <Kpis cols={3} items={[{ k: "Total", v: inr(sum._sum.amount ?? 0), s: `${total} entries` }, { k: "Input GST", v: inr(sum._sum.gstAmount ?? 0) }, { k: "Categories", v: byCat.length }]} />
          <DataTable<R> sp={sp} rows={rows} total={total} dates exportKey="expenses" ph="Search number, payee, notes…" filters={[{ name: "category", label: "Category", options: CATS }, { name: "scheme", label: "Scheme", options: schemes.map((s) => [s.id, s.name] as [string, string]) }]}
            cols={[{ h: "Date", nw: true, r: (r) => fmtDate(r.date) }, { h: "Number", r: (r) => <b>{r.number}</b> }, { h: "Category", r: (r) => r.category }, { h: "Paid to", r: (r) => r.partyName }, { h: "Scheme", r: (r) => (r.schemeId ? sn.get(r.schemeId) : "—") }, { h: "Mode", r: (r) => `${r.mode} · ${bn.get(r.bankAccountId)}` }, { h: "GST", num: true, r: (r) => inr(r.gstAmount) }, { h: "Amount", num: true, r: (r) => <b>{inr(r.amount)}</b> }, { h: "Bill", r: (r) => (r.attachmentId ? <a href={`/api/files/${r.attachmentId}`} target="_blank">📎</a> : "") }]} />
        </div>
        <div className="card"><div className="ch"><h3>By category (₹ thousand)</h3></div><div className="cb">{byCat.length ? <BarChart labels={byCat.map((c) => c.category.slice(0, 10))} series={[byCat.map((c) => toNum(c._sum.amount) / 1000)]} colors={["#1d4ed8"]} h={220} /> : <span className="muted small">No expenses.</span>}</div></div>
      </div>
    </>
  );
}
