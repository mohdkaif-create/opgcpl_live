import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { fmtDate, fmtDateTime, inr, toNum } from "@/lib/money";
import { Badge, Kpis, PageHead } from "@/components/ui";
import { DataTable, listParams, type SP } from "@/components/table";
import { billFilter } from "../bill-filter";
import { ConfirmButton } from "@/components/ConfirmButton";
import { cancelBillAction, handOver } from "../actions";

export default async function Bills({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await pagePerm("billing");
  const sp = await searchParams; const p = listParams(sp); const sw = await schemeWhere(u);
  const where = { ...sw, ...billFilter(p) };
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  const [rows, total, counts, overdue] = await Promise.all([
    db.consumerBill.findMany({ where, orderBy: { createdAt: "desc" }, skip: (p.page - 1) * p.size, take: p.size, include: { consumer: { select: { code: true, name: true, meterNo: true } } } }), db.consumerBill.count({ where }),
    db.consumerBill.groupBy({ by: ["status"], where: sw, _count: true }), db.consumerBill.count({ where: { ...sw, status: { in: ["GENERATED", "HANDED_OVER", "PARTIALLY_PAID"] }, dueDate: { lt: today } } }),
  ]);
  const c = (s: string) => counts.find((x) => x.status === s)?._count ?? 0;
  const canCollect = can(u, "billing", "create"), canEdit = can(u, "billing", "edit"), canCancel = can(u, "billing", "delete");
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="Bill / Demand Register" sub="All consumer bills — instant field bills and scheduled runs" crumbs={[["Dhandera Work"]]}>{canCollect && <Link className="btn p" href="/dhandera/reading">New reading</Link>}</PageHead>
      <Kpis cols={5} items={[{ k: "Generated", v: c("GENERATED") }, { k: "Handed over", v: c("HANDED_OVER") }, { k: "Paid", v: c("PAID"), color: "var(--green)" }, { k: "Partially paid", v: c("PARTIALLY_PAID") }, { k: "Overdue", v: overdue, color: "var(--red)", href: "/dhandera/bills?status=OVERDUE" }]} />
      <DataTable<R> sp={sp} rows={rows} total={total} dates exportKey="water-bills" ph="Search bill, demand, consumer, meter…" rowClass={(r) => (r.status === "CANCELLED" ? "muted" : r.dueDate < today && !["PAID", "CANCELLED"].includes(r.status) ? "rr" : "")}
        filters={[{ name: "status", label: "Status", options: ["GENERATED", "HANDED_OVER", "PARTIALLY_PAID", "PAID", "OVERDUE", "CANCELLED"] }, { name: "mode", label: "Mode", options: ["INSTANT", "SCHEDULED", "MANUAL"] }]}
        cols={[{ h: "Bill no.", nw: true, r: (r) => <Link href={`/dhandera/bills/${r.id}`}><b>{r.billNo}</b></Link> }, { h: "Demand no.", nw: true, r: (r) => r.demandNo }, { h: "Bill date", nw: true, r: (r) => fmtDateTime(r.billDate) }, { h: "Consumer code", r: (r) => r.consumer.code }, { h: "Name", r: (r) => r.consumer.name }, { h: "Meter", r: (r) => <span className="mono">{r.consumer.meterNo}</span> },
          { h: "Prev", num: true, r: (r) => toNum(r.prevReading) }, { h: "Curr", num: true, r: (r) => toNum(r.currReading) }, { h: "Units", num: true, r: (r) => toNum(r.units) }, { h: "Charges", num: true, r: (r) => inr(r.charges) }, { h: "Arrears", num: true, r: (r) => inr(r.arrears) }, { h: "Net payable", num: true, r: (r) => <b>{inr(r.total)}</b> }, { h: "Paid", num: true, r: (r) => inr(r.paidAmount) },
          { h: "Due date", nw: true, r: (r) => fmtDate(r.dueDate) }, { h: "Mode", r: (r) => r.mode }, { h: "Status", r: (r) => <Badge s={r.status === "CANCELLED" || r.status === "PAID" || r.dueDate >= today ? r.status : "OVERDUE"} /> },
          { h: "Action", r: (r) => <div style={{ display: "flex", gap: 4 }}><Link className="btn sm" href={`/dhandera/bills/${r.id}`}>🖨</Link>
            {canEdit && r.status === "GENERATED" && <ConfirmButton className="btn sm" action={handOver.bind(null, r.id)} label="Handed over" confirm={`Mark ${r.billNo} as handed over to the consumer?`} />}
            {canCollect && !["PAID", "CANCELLED"].includes(r.status) && <Link className="btn sm g" href={`/dhandera/collect?bill=${r.id}`}>Collect</Link>}
            {canCancel && r.status !== "CANCELLED" && toNum(r.paidAmount) === 0 && <ConfirmButton action={cancelBillAction.bind(null, r.id)} label="Cancel" confirm={`Cancel ${r.billNo}? The bill is kept as Cancelled, a reversal is posted and the reading reopens for a corrected bill.`} reason />}</div> }]} />
    </>
  );
}
