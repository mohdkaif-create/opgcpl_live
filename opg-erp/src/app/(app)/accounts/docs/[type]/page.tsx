import Link from "next/link";
import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { D, fmtDate, inr } from "@/lib/money";
import { DOC_META, DOC_SLUG } from "@/server/documents";
import { Badge, Kpis, PageHead } from "@/components/ui";
import { DataTable, dateRange, listParams, type SP } from "@/components/table";

export default async function DocList({ params, searchParams }: { params: Promise<{ type: string }>; searchParams: Promise<SP> }) {
  const u = await pagePerm("accounts");
  const slug = (await params).type; const type = DOC_SLUG[slug]; if (!type) notFound();
  const meta = DOC_META[type]; const sp = await searchParams; const p = listParams(sp);
  const parties = await db.party.findMany({ where: { type: meta.partyType }, select: { id: true, name: true } });
  const pn = new Map(parties.map((x) => [x.id, x.name]));
  const qIds = p.q ? parties.filter((x) => x.name.toLowerCase().includes(p.q.toLowerCase())).map((x) => x.id) : [];
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  const st = p.f("status");
  const where = { type, ...(st === "OVERDUE" ? { status: { in: ["UNPAID", "PARTIALLY_PAID"] }, dueDate: { lt: today } } : st ? { status: st } : {}), ...(dateRange(p) ? { date: dateRange(p) } : {}), ...(p.q ? { OR: [{ number: { contains: p.q, mode: "insensitive" as const } }, { partyId: { in: qIds } }] } : {}) };
  const [rows, total, sum, unpaid] = await Promise.all([
    db.document.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip: (p.page - 1) * p.size, take: p.size }), db.document.count({ where }),
    db.document.aggregate({ where: { ...where, status: { not: "CANCELLED" } }, _sum: { total: true, paidAmount: true, tds: true } }),
    db.document.aggregate({ where: { type, status: { in: ["UNPAID", "PARTIALLY_PAID"] }, dueDate: { lt: today } }, _sum: { total: true, paidAmount: true }, _count: true }),
  ]);
  const totalAmt = D(sum._sum.total ?? 0), paid = D(sum._sum.paidAmount ?? 0);
  const statuses = meta.pays ? ["UNPAID", "PARTIALLY_PAID", "PAID", "OVERDUE", "CANCELLED"] : ["OPEN", "SENT", "DELIVERED", "PARTIALLY_BILLED", "CONVERTED", "CANCELLED"];
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title={meta.plural} sub={meta.pays ? `Posted to ${meta.partyType === "CUSTOMER" ? "sales" : "purchase"} ledger with GST · stock ${meta.stock < 0 ? "reduced" : meta.stock > 0 ? "increased" : "unchanged"}` : "Not posted to ledger until converted"} crumbs={[["Accounts"]]}>
        {can(u, "accounts", "create") && <Link className="btn p" href={`/accounts/docs/${slug}/new`}>+ Create {meta.title.split(" (")[0].toLowerCase()}</Link>}
      </PageHead>
      <Kpis cols={meta.pays ? 4 : 3} items={[{ k: "Total", v: inr(totalAmt), s: `${total} documents` }, ...(meta.pays ? [{ k: meta.partyType === "CUSTOMER" ? "Received" : "Paid", v: inr(paid), color: "var(--green)" }, { k: "Unpaid", v: inr(totalAmt.minus(paid).minus(sum._sum.tds ?? 0)), color: "var(--amber)" }, { k: "Overdue", v: inr(D(unpaid._sum.total ?? 0).minus(unpaid._sum.paidAmount ?? 0)), s: `${unpaid._count} documents`, color: "var(--red)", href: `/accounts/docs/${slug}?status=OVERDUE` }] : [{ k: "Open", v: rows.filter((r) => r.status === "OPEN").length }, { k: "Converted", v: rows.filter((r) => r.status === "CONVERTED").length }])]} />
      <DataTable<R> sp={sp} rows={rows} total={total} dates exportKey={`docs-${slug}`} ph="Search number or party…" filters={[{ name: "status", label: "Status", options: statuses }]} rowClass={(r) => (r.status === "CANCELLED" ? "muted" : "")}
        cols={[{ h: "Date", nw: true, r: (r) => fmtDate(r.date) }, { h: "Number", nw: true, r: (r) => <Link href={`/accounts/docs/view/${r.id}`}><b>{r.number}</b></Link> }, { h: "Party", r: (r) => <Link href={`/accounts/parties/${r.partyId}`}>{pn.get(r.partyId)}</Link> },
          ...(meta.pays ? [{ h: "Due date", nw: true, r: (r: R) => fmtDate(r.dueDate) }] : []), { h: "Amount", num: true, r: (r) => <b>{inr(r.total)}</b> },
          ...(meta.pays ? [{ h: "Balance", num: true, r: (r: R) => inr(D(r.total).minus(r.tds).minus(r.paidAmount)) }] : []),
          { h: "Status", r: (r) => <Badge s={meta.pays && r.dueDate && r.dueDate < today && ["UNPAID", "PARTIALLY_PAID"].includes(r.status) ? "OVERDUE" : r.status} /> }, { h: "", r: (r) => <Link className="btn sm" href={`/accounts/docs/view/${r.id}`}>Open</Link> }]} />
    </>
  );
}
