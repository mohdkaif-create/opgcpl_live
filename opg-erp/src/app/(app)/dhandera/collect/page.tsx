import Link from "next/link";
import LocationPing from "@/components/LocationPing";
import { trackingPolicy } from "@/lib/tracking";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertScheme, schemeWhere } from "@/lib/scope";
import { D, fmtDate, inr, toNum } from "@/lib/money";
import { lookups } from "@/lib/masters";
import { Badge, KV, Kpis, PageHead } from "@/components/ui";
import { DataTable, listParams, type SP } from "@/components/table";
import { ActionForm, Field, Submit } from "@/components/forms";
import { collectAction } from "../actions";
import { billFilter } from "../bill-filter";

export default async function Collect({ searchParams }: { searchParams: Promise<SP & { bill?: string }> }) {
  const L = await lookups("PAYMENT_MODE", "WATER_PAYMENT_HEAD");
  const u = await pagePerm("billing");
  const track = await trackingPolicy();
  const sp = await searchParams; const p = listParams(sp); const sw = await schemeWhere(u);
  const open = { status: { in: ["GENERATED", "HANDED_OVER", "PARTIALLY_PAID"] } };
  const where = { ...sw, ...billFilter(p), ...(p.f("status") ? {} : open) };
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })); const dayStart = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) + "T00:00:00+05:30");
  const [rows, total, agg, overdue, todayPay] = await Promise.all([
    db.consumerBill.findMany({ where, orderBy: { dueDate: "asc" }, skip: (p.page - 1) * p.size, take: p.size, include: { consumer: { select: { code: true, name: true, meterNo: true } } } }), db.consumerBill.count({ where }),
    db.consumerBill.aggregate({ where: { ...sw, ...open }, _sum: { total: true, paidAmount: true }, _count: true }), db.consumerBill.count({ where: { ...sw, ...open, dueDate: { lt: today } } }),
    db.payment.aggregate({ where: { direction: "IN", consumerId: { not: null }, createdAt: { gte: dayStart } }, _sum: { amount: true }, _count: true }),
  ]);
  const bill = sp.bill && can(u, "billing", "create") ? await db.consumerBill.findUnique({ where: { id: sp.bill }, include: { consumer: true } }) : null;
  if (bill) assertScheme(u, bill.schemeId);
  const banks = bill ? await db.bankAccount.findMany({ orderBy: { name: "asc" } }) : [];
  const due = bill ? D(bill.total).minus(bill.paidAmount).toNumber() : 0;
  type R = (typeof rows)[number];
  return (
    <>
      {track.enabled && <LocationPing everyMinutes={track.everyMinutes} source="COLLECTION" />}
      <PageHead title="Payment Collection" sub="Collect against water bills / demand · posts to Accounts automatically" crumbs={[["Dhandera Work"]]} />
      {bill && (
        <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Payment collection · {bill.billNo}</h3><div className="grow" /><Link className="btn sm" href="/dhandera/collect">Close</Link></div><div className="cb">
          {["PAID", "CANCELLED"].includes(bill.status) ? <div className="note er">This bill is {bill.status.toLowerCase()} — nothing to collect.</div> : <>
            <KV cols={3} items={[["Consumer", `${bill.consumer.name} · ${bill.consumer.code}`], ["Bill amount", inr(bill.total)], ["Balance due", <b key="d">{inr(due)}</b>]]} />
            <div style={{ marginTop: 12 }}><ActionForm action={collectAction} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Save &amp; print receipt</Submit></div>}>
              <input type="hidden" name="billId" value={bill.id} />
              <Field name="amount" label="Amount received (₹)" type="number" required min={0} defaultValue={due} hint="Excess over the bill stays as consumer advance" />
              <Field name="mode" label="Payment mode" type="select" required options={L.PAYMENT_MODE} defaultValue={L.PAYMENT_MODE[0]} />
              <Field name="bankAccountId" label="Deposit to" type="select" required options={banks.map((b) => [b.id, b.name])} defaultValue={banks.find((b) => b.type === "CASH")?.id} />
              <Field name="head" label="Payment head" type="select" required options={L.WATER_PAYMENT_HEAD} defaultValue={L.WATER_PAYMENT_HEAD[0]} />
              <Field name="reference" label="Reference / UTR / cheque no." /><Field name="by" label="Collected by" readOnly defaultValue={u.email} />
              <div className="full note i small">On save: <b>Payment In</b> is created in Accounts, cash / bank book updated, consumer ledger credited, receipt printed.</div>
            </ActionForm></div>
          </>}
        </div></div>
      )}
      <Kpis items={[{ k: "Outstanding bills", v: agg._count }, { k: "Outstanding amount", v: inr(D(agg._sum.total ?? 0).minus(agg._sum.paidAmount ?? 0)) }, { k: "Collected today", v: inr(todayPay._sum.amount ?? 0), s: `${todayPay._count} receipts` }, { k: "Overdue", v: overdue, color: "var(--red)" }]} />
      <DataTable<R> sp={sp} rows={rows} total={total} exportKey="water-bills" title="Bills to collect" ph="Search bill, consumer, meter…" filters={[{ name: "status", label: "Status", options: ["GENERATED", "HANDED_OVER", "PARTIALLY_PAID", "OVERDUE"] }]}
        cols={[{ h: "Bill no.", r: (r) => <b>{r.billNo}</b> }, { h: "Demand no.", r: (r) => r.demandNo }, { h: "Date", r: (r) => fmtDate(r.billDate) }, { h: "Consumer", r: (r) => <>{r.consumer.name} <span className="muted small">{r.consumer.code}</span></> }, { h: "Meter", r: (r) => <span className="mono">{r.consumer.meterNo}</span> },
          { h: "Amount", num: true, r: (r) => inr(r.total) }, { h: "Balance", num: true, r: (r) => <b>{inr(toNum(r.total) - toNum(r.paidAmount))}</b> }, { h: "Due", nw: true, r: (r) => fmtDate(r.dueDate) }, { h: "Status", r: (r) => <Badge s={r.dueDate < today ? "OVERDUE" : r.status} /> },
          { h: "", r: (r) => can(u, "billing", "create") ? <Link className="btn sm p" href={`/dhandera/collect?bill=${r.id}`}>Collect</Link> : null }]} />
    </>
  );
}
