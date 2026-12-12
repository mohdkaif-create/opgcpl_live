import Link from "next/link";
import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { D, fmtDate, fmtDateTime, inr, toNum } from "@/lib/money";
import { Badge, BarChart, Kpis, PageHead } from "@/components/ui";
import { DataTable, listParams, type SP } from "@/components/table";

const TABS = [["sum", "Summary"], ["comp", "Complaints"], ["read", "Readings"], ["coll", "Collections"], ["cons", "Consumers"], ["surv", "DDRA survey"]];
export default async function DhanderaView({ searchParams }: { searchParams: Promise<SP & { tab?: string; d?: string }> }) {
  const u = await pagePerm("dhandera");
  const sp = await searchParams; const tab = sp.tab ?? "sum"; const p = listParams(sp); const sw = await schemeWhere(u);
  const live = (await db.scheme.findMany({ where: { liveBilling: true, ...(sw.schemeId ? { id: sw.schemeId } : {}) } })).map((s) => s.id);
  const lw = { schemeId: { in: live } };
  const consIds = (await db.consumer.findMany({ where: lw, select: { id: true } })).map((c) => c.id);
  const monthStart = new Date(new Date().toISOString().slice(0, 7) + "-01");
  const [nCons, openComp, billsM, collM] = await Promise.all([db.consumer.count({ where: lw }), db.complaint.count({ where: { ...lw, status: { notIn: ["RESOLVED", "CLOSED"] } } }), db.consumerBill.count({ where: { ...lw, billDate: { gte: monthStart }, status: { not: "CANCELLED" } } }), db.payment.aggregate({ where: { consumerId: { in: consIds }, direction: "IN", date: { gte: monthStart } }, _sum: { amount: true } })]);
  const qs = (t: string) => `/dhandera/view?tab=${t}`;
  let body: React.ReactNode = null;
  if (tab === "sum") {
    const day = sp.d ?? new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const from = new Date(day + "T00:00:00+05:30"), to = new Date(from.getTime() + 864e5); const r = { gte: from, lt: to };
    const [reads, exc, bills, handed, paidBills, coll, uncollected, heads] = await Promise.all([
      db.meterReading.count({ where: { consumerId: { in: consIds }, createdAt: r } }), db.meterReading.count({ where: { consumerId: { in: consIds }, createdAt: r, status: "EXCEPTION" } }),
      db.consumerBill.count({ where: { ...lw, billDate: r, status: { not: "CANCELLED" } } }), db.consumerBill.count({ where: { ...lw, handedOverAt: r } }), db.consumerBill.count({ where: { ...lw, billDate: r, status: "PAID" } }),
      db.payment.aggregate({ where: { consumerId: { in: consIds }, direction: "IN", createdAt: r }, _sum: { amount: true } }), db.consumerBill.aggregate({ where: { ...lw, billDate: r, status: { notIn: ["CANCELLED", "PAID"] } }, _sum: { total: true, paidAmount: true } }),
      db.payment.groupBy({ by: ["paymentHead"], where: { consumerId: { in: consIds }, direction: "IN", date: { gte: monthStart } }, _sum: { amount: true } }),
    ]);
    body = <div className="grid g2">
      <div className="card"><div className="ch"><h3>End-of-day reconciliation · {fmtDate(from)}</h3><div className="grow" /><form><input type="hidden" name="tab" value="sum" /><input className="input" type="date" name="d" defaultValue={day} /> <button className="btn sm">Go</button></form></div>
        <table className="t"><tbody>{([["Readings captured", reads], ["Bills generated", bills], ["Exceptions (no bill)", exc], ["Bills handed over", handed], ["Bills fully paid", paidBills], ["Amount collected", inr(coll._sum.amount ?? 0)], ["Uncollected demand (that day's bills)", inr(D(uncollected._sum.total ?? 0).minus(uncollected._sum.paidAmount ?? 0))]] as [string, React.ReactNode][]).map(([k, v]) => <tr key={k}><td>{k}</td><td className="num"><b>{v}</b></td></tr>)}</tbody></table></div>
      <div className="card"><div className="ch"><h3>Collections by payment head (this month)</h3></div><div className="cb">{heads.length ? <BarChart labels={heads.map((h) => h.paymentHead ?? "—")} series={[heads.map((h) => toNum(h._sum.amount) / 1000)]} colors={["#1d4ed8"]} h={160} /> : <span className="muted small">No collections yet this month.</span>}<div className="small muted">₹ thousand</div></div></div>
    </div>;
  } else if (tab === "comp") {
    const where = { ...lw, ...(p.f("status") ? { status: p.f("status") } : {}) };
    const [rows, total] = await Promise.all([db.complaint.findMany({ where, orderBy: { createdAt: "desc" }, skip: (p.page - 1) * p.size, take: p.size }), db.complaint.count({ where })]);
    body = <DataTable sp={sp} rows={rows} total={total} exportKey="complaints" filters={[{ name: "status", label: "Status", options: ["OPEN", "ASSIGNED", "IN_PROGRESS", "ESCALATED", "RESOLVED", "CLOSED"] }]} cols={[{ h: "No.", r: (r) => <Link href={`/dhandera/complaints/${r.id}`}>{r.complaintNo}</Link> }, { h: "Date", r: (r) => fmtDateTime(r.createdAt) }, { h: "Consumer", r: (r) => r.name }, { h: "Type", r: (r) => r.type }, { h: "Status", r: (r) => <Badge s={r.status} /> }]} />;
  } else if (tab === "read") {
    const where = { consumerId: { in: consIds }, ...(p.f("status") ? { status: p.f("status") } : {}) };
    const [rows, total] = await Promise.all([db.meterReading.findMany({ where, orderBy: { readingAt: "desc" }, skip: (p.page - 1) * p.size, take: p.size }), db.meterReading.count({ where })]);
    const cons = new Map((await db.consumer.findMany({ where: { id: { in: rows.map((r) => r.consumerId) } } })).map((c) => [c.id, c]));
    body = <DataTable sp={sp} rows={rows} total={total} filters={[{ name: "status", label: "Status", options: ["VALID", "EXCEPTION", "BILLED"] }]} rowClass={(r) => (r.status === "EXCEPTION" ? "rr" : "")}
      cols={[{ h: "Time", nw: true, r: (r) => fmtDateTime(r.readingAt) }, { h: "Consumer", r: (r) => <Link href={`/dhandera/reading?c=${r.consumerId}`}>{cons.get(r.consumerId)?.code} · {cons.get(r.consumerId)?.name}</Link> }, { h: "Prev", num: true, r: (r) => toNum(r.previousValue) }, { h: "Curr", num: true, r: (r) => (r.value != null ? toNum(r.value) : "—") }, { h: "Units", num: true, r: (r) => (r.consumption != null ? toNum(r.consumption) : "—") },
        { h: "Exception", r: (r) => r.exceptionCode ?? "" }, { h: "Photo", r: (r) => (r.photoId ? <a href={`/api/files/${r.photoId}`} target="_blank">📷</a> : "") }, { h: "By", r: (r) => r.takenByEmail }, { h: "Status", r: (r) => <Badge s={r.status} /> }]} />;
  } else if (tab === "coll") {
    const where = { consumerId: { in: consIds }, direction: "IN" };
    const [rows, total] = await Promise.all([db.payment.findMany({ where, orderBy: { createdAt: "desc" }, skip: (p.page - 1) * p.size, take: p.size }), db.payment.count({ where })]);
    const banks = new Map((await db.bankAccount.findMany()).map((b) => [b.id, b.name]));
    body = <DataTable sp={sp} rows={rows} total={total} cols={[{ h: "Receipt", r: (r) => <Link href={`/dhandera/receipt/${r.id}`}>{r.number}</Link> }, { h: "Date", r: (r) => fmtDateTime(r.createdAt) }, { h: "Against", r: (r) => r.notes }, { h: "Head", r: (r) => r.paymentHead }, { h: "Mode", r: (r) => r.mode }, { h: "Account", r: (r) => banks.get(r.bankAccountId) }, { h: "Amount", num: true, r: (r) => inr(r.amount) }]} />;
  } else if (tab === "cons") {
    const where = { ...lw, ...(p.f("zone") ? { zone: p.f("zone") } : {}), ...(p.q ? { OR: [{ code: { contains: p.q, mode: "insensitive" as const } }, { name: { contains: p.q, mode: "insensitive" as const } }] } : {}) };
    const [rows, total, zones] = await Promise.all([db.consumer.findMany({ where, orderBy: { code: "asc" }, skip: (p.page - 1) * p.size, take: p.size }), db.consumer.count({ where }), db.consumer.findMany({ where: lw, distinct: ["zone"], select: { zone: true } })]);
    body = <DataTable sp={sp} rows={rows} total={total} exportKey="consumers" filters={[{ name: "zone", label: "Zone", options: zones.map((z) => z.zone).filter(Boolean) as string[] }]} cols={[{ h: "Code", r: (r) => <Link href={`/r/consumers/${r.id}`}>{r.code}</Link> }, { h: "Name", r: (r) => r.name }, { h: "Meter", r: (r) => <span className="mono">{r.meterNo}</span> }, { h: "Zone", r: (r) => r.zone }, { h: "Last reading", num: true, r: (r) => toNum(r.lastReading) }, { h: "Status", r: (r) => <Badge s={r.status} /> }]} />;
  } else {
    const where = { ...lw, ...(p.f("campaign") ? { campaignId: p.f("campaign") } : {}) };
    const [rows, total, camps] = await Promise.all([db.surveyRecord.findMany({ where, orderBy: { srn: "desc" }, skip: (p.page - 1) * p.size, take: p.size, include: { campaign: { select: { code: true } } } }), db.surveyRecord.count({ where }), db.surveyCampaign.findMany({ where: lw })]);
    body = <DataTable sp={sp} rows={rows} total={total} exportKey="survey-records" filters={[{ name: "campaign", label: "Campaign", options: camps.map((c) => [c.id, c.code] as [string, string]) }]} cols={[{ h: "SRN", r: (r) => <Link href={`/survey/records/${r.id}`}>{r.srn}</Link> }, { h: "Created", r: (r) => fmtDateTime(r.createdAt) }, { h: "Campaign", r: (r) => r.campaign.code }, { h: "Meter", r: (r) => r.meterNo }, { h: "Name", r: (r) => r.consumerName }, { h: "Condition", r: (r) => r.condition }, { h: "Reading", num: true, r: (r) => (r.reading != null ? toNum(r.reading) : "") }]} />;
  }
  return (
    <>
      <PageHead title="Dhandera Data View" sub="All Dhandera Work registers in one place" crumbs={[["Dhandera Work"]]} />
      <Kpis items={[{ k: "Consumers", v: nCons }, { k: "Open complaints", v: openComp, href: "/dhandera/complaints" }, { k: "Bills (this month)", v: billsM, href: "/dhandera/bills" }, { k: "Collected (this month)", v: inr(collM._sum.amount ?? 0) }]} />
      <div className="tabs">{TABS.map(([k, l]) => <Link key={k} href={qs(k)} className={tab === k ? "on" : ""}>{l}</Link>)}</div>
      {body}
    </>
  );
}
