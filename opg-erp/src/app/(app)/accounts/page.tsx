import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { D, fmtDate, inr, toNum } from "@/lib/money";
import { bankBalances, receivablePayable, stockValue } from "@/server/acc-queries";
import { BarChart, Kpis, PageHead } from "@/components/ui";

export default async function AccountsHome() {
  const u = await pagePerm("accounts");
  const ms = new Date(new Date().toISOString().slice(0, 7) + "-01");
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(ms); d.setMonth(d.getMonth() - 5 + i); return d; });
  const [rp, banks, stock, sales, purch, exp, recent, series] = await Promise.all([
    receivablePayable(), bankBalances(), stockValue(),
    db.document.aggregate({ where: { type: "SALE", status: { not: "CANCELLED" }, date: { gte: ms } }, _sum: { total: true }, _count: true }),
    db.document.aggregate({ where: { type: "PURCHASE", status: { not: "CANCELLED" }, date: { gte: ms } }, _sum: { total: true }, _count: true }),
    db.expense.aggregate({ where: { date: { gte: ms } }, _sum: { amount: true } }),
    db.journalEntry.findMany({ orderBy: { createdAt: "desc" }, take: 10, include: { lines: { select: { debit: true } } } }),
    Promise.all(months.map(async (m) => { const e = new Date(m); e.setMonth(e.getMonth() + 1); const [s, p] = await Promise.all([db.document.aggregate({ where: { type: "SALE", status: { not: "CANCELLED" }, date: { gte: m, lt: e } }, _sum: { total: true } }), db.document.aggregate({ where: { type: "PURCHASE", status: { not: "CANCELLED" }, date: { gte: m, lt: e } }, _sum: { total: true } })]); return [toNum(s._sum.total) / 1e5, toNum(p._sum.total) / 1e5]; })),
  ]);
  const cash = banks.reduce((t, b) => t.plus(b.balance), D(0));
  const low = stock.filter((s) => toNum(s.lowStockAlert) > 0 && s.stock.lessThanOrEqualTo(s.lowStockAlert));
  const quick = [["/accounts/docs/sale/new", "+ Sales invoice"], ["/accounts/docs/pur/new", "+ Purchase"], ["/accounts/payments/in?new=1", "+ Payment in"], ["/accounts/payments/out?new=1", "+ Payment out"], ["/accounts/expenses?new=1", "+ Expense"], ["/accounts/pos", "POS billing"]];
  return (
    <>
      <PageHead title="Accounts Dashboard" sub="Sales, purchases, cash & bank and outstanding — all posted by double entry" crumbs={[["Accounts"]]}>{can(u, "accounts", "create") && quick.slice(0, 2).map(([h, l]) => <Link key={h} className={`btn ${h.includes("sale") ? "p" : ""}`} href={h}>{l}</Link>)}</PageHead>
      <Kpis items={[{ k: "To collect", v: inr(rp.recv), color: "var(--green)", href: "/accounts/parties?bal=collect" }, { k: "To pay", v: inr(rp.pay), color: "var(--red)", href: "/accounts/parties?bal=pay" }, { k: "Cash + bank balance", v: inr(cash), href: "/accounts/cash-bank" }, { k: "Stock value", v: inr(stock.reduce((t, s) => t.plus(s.value), D(0))), s: `${low.length} low-stock item(s)`, href: "/accounts/items" }]} />
      <Kpis cols={3} items={[{ k: "Sales this month", v: inr(sales._sum.total ?? 0), s: `${sales._count} invoices`, href: "/accounts/docs/sale" }, { k: "Purchases this month", v: inr(purch._sum.total ?? 0), s: `${purch._count} bills`, href: "/accounts/docs/pur" }, { k: "Expenses this month", v: inr(exp._sum.amount ?? 0), href: "/accounts/expenses" }]} />
      {can(u, "accounts", "create") && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>{quick.map(([h, l]) => <Link key={h} className="btn sm" href={h}>{l}</Link>)}</div>}
      <div className="grid g21">
        <div className="card"><div className="ch"><h3>Sales vs purchases (₹ lakh)</h3></div><div className="cb"><BarChart labels={months.map((m) => m.toLocaleDateString("en-IN", { month: "short" }))} series={[series.map((s) => s[0]), series.map((s) => s[1])]} colors={["#1d4ed8", "#f59e0b"]} /></div></div>
        <div className="card"><div className="ch"><h3>Cash &amp; bank</h3><div className="grow" /><Link className="small" href="/accounts/cash-bank">Open →</Link></div><table className="t"><tbody>{banks.map((b) => <tr key={b.id}><td>{b.name}<div className="small muted">{b.type}</div></td><td className="num"><b>{inr(b.balance)}</b></td></tr>)}</tbody></table></div>
      </div>
      <div className="grid g2" style={{ marginTop: 14 }}>
        <div className="card"><div className="ch"><h3>Latest transactions</h3><div className="grow" /><Link className="small" href="/accounts/reports/daybook">Day book →</Link></div><table className="t"><tbody>{recent.map((j) => <tr key={j.id}><td className="nw">{fmtDate(j.date)}</td><td>{j.voucherType}<div className="small muted">{j.narration}</div></td><td className="mono small">{j.voucherNo}</td><td className="num">{inr(j.lines.reduce((t, l) => t + toNum(l.debit), 0))}</td></tr>)}</tbody></table></div>
        <div className="card"><div className="ch"><h3>Low stock</h3></div>{low.length ? <table className="t"><tbody>{low.map((s) => <tr key={s.id}><td><Link href={`/accounts/items/${s.id}`}>{s.name}</Link></td><td className="num" style={{ color: "var(--red)" }}><b>{toNum(s.stock)}</b> {s.unit}</td><td className="num small muted">alert ≤ {toNum(s.lowStockAlert)}</td></tr>)}</tbody></table> : <div className="cb muted small">All items above alert level.</div>}</div>
      </div>
    </>
  );
}
