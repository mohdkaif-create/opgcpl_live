import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, inr, toNum } from "@/lib/money";
import { lookups } from "@/lib/masters";
import { Badge, Kpis, PageHead } from "@/components/ui";
import { DataTable, listParams, type SP } from "@/components/table";

export default async function DeptBills({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await pagePerm("accounts");
  const sp = await searchParams;
  const p = listParams(sp);
  const where = {
    ...(p.f("state") ? { state: p.f("state") } : {}),
    ...(p.f("status") ? { status: p.f("status") } : {}),
    ...(p.from || p.to ? { billDate: { ...(p.from ? { gte: new Date(p.from) } : {}), ...(p.to ? { lte: new Date(p.to) } : {}) } } : {}),
    ...(p.q ? { OR: [{ invoiceNo: { contains: p.q, mode: "insensitive" as const } }, { partyInvoiceNo: { contains: p.q, mode: "insensitive" as const } }, { siteName: { contains: p.q, mode: "insensitive" as const } }, { workOrderNo: { contains: p.q, mode: "insensitive" as const } }] } : {}),
  };
  const [rows, total, agg, parties, L] = await Promise.all([
    db.deptBill.findMany({ where, orderBy: { billDate: "desc" }, skip: (p.page - 1) * p.size, take: p.size }),
    db.deptBill.count({ where }),
    db.deptBill.aggregate({ where, _sum: { billAmount: true, receivedAmount: true, totalDeduction: true } }),
    db.party.findMany({ where: { type: "CUSTOMER", deletedAt: null }, select: { id: true, name: true } }),
    lookups("STATE"),
  ]);
  const name = new Map(parties.map((x) => [x.id, x.name]));
  const billed = toNum(agg._sum.billAmount), got = toNum(agg._sum.receivedAmount), ded = toNum(agg._sum.totalDeduction);

  return (
    <>
      <PageHead title="Department Bills" sub="Running-account bills raised on departments, with everything they withhold" crumbs={[["Accounts", "/accounts"]]}>
        <Link className="btn" href="/accounts/dept-bills/rules">Deduction rules</Link>
        {can(u, "accounts", "create") && <Link className="btn p" href="/accounts/dept-bills/new">+ New bill</Link>}
      </PageHead>
      <Kpis cols={4} items={[
        { k: "Bills", v: total }, { k: "Billed", v: inr(billed) },
        { k: "Received", v: inr(got), color: "#15803d" },
        { k: "Deducted / withheld", v: inr(ded), color: "#b45309" },
      ]} />
      <DataTable
        sp={sp} total={total} rows={rows} dates exportKey="dept-bills" ph="Invoice, department RA bill, site or work order…"
        filters={[{ name: "state", label: "State", options: L.STATE }, { name: "status", label: "Status", options: ["RAISED", "PART_RECEIVED", "RECEIVED", "CANCELLED"] }]}
        cols={[
          { h: "Invoice", r: (r) => <Link href={`/accounts/dept-bills/${r.id}`}><b>{r.invoiceNo}</b></Link> },
          { h: "Date", nw: true, r: (r) => fmtDate(r.billDate) },
          { h: "Department", r: (r) => name.get(r.partyId) ?? "—" },
          { h: "State", r: (r) => r.state },
          { h: "Site / WO", r: (r) => <span className="small">{r.siteName ?? "—"}{r.workOrderNo ? ` · ${r.workOrderNo}` : ""}</span> },
          { h: "Their RA bill", r: (r) => r.partyInvoiceNo ?? "—" },
          { h: "Work done", num: true, r: (r) => inr(r.workDone) },
          { h: "Bill amount", num: true, r: (r) => <b>{inr(r.billAmount)}</b> },
          { h: "Deductions", num: true, r: (r) => inr(r.totalDeduction) },
          { h: "Received", num: true, r: (r) => inr(r.receivedAmount) },
          { h: "Pending", num: true, r: (r) => <b style={{ color: toNum(r.billAmount) - toNum(r.receivedAmount) - toNum(r.totalDeduction) > 0 ? "#b91c1c" : undefined }}>{inr(toNum(r.billAmount) - toNum(r.receivedAmount) - toNum(r.totalDeduction))}</b> },
          { h: "Status", r: (r) => <Badge s={r.status} /> },
        ]}
      />
    </>
  );
}
