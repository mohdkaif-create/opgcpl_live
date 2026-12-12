import Link from "next/link";
import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { fmtDate, toNum } from "@/lib/money";
import { Empty, Kpis, PageHead } from "@/components/ui";

export default async function AuditMb() {
  const u = await pagePerm("utilities");
  const rows = await db.measurementEntry.findMany({ where: { deletedAt: null, ...(await schemeWhere(u)) }, include: { boqItem: true, scheme: { select: { name: true } } }, orderBy: { mbNo: "asc" }, take: 20000 });
  type R = (typeof rows)[number];
  const issues: { r: R; kind: string; detail: string }[] = [];
  const keyOf = (r: R) => [r.schemeId, r.pipeId, r.startNode, r.stopNode, r.boqItemId, r.mbDate.toISOString().slice(0, 10)].join("|");
  const seen = new Map<string, R>(); const used = new Map<string, number>();
  for (const r of rows) {
    const k = keyOf(r); const first = seen.get(k);
    if (first) issues.push({ r, kind: "Duplicate", detail: `Same pipe/nodes/item/date as MB #${first.mbNo}` }); else seen.set(k, r);
    if (toNum(r.quantity) <= 0) issues.push({ r, kind: "Zero quantity", detail: "Quantity is zero or negative" });
    if (r.manualQty == null && r.length != null) { const calc = toNum(r.length) * (toNum(r.width) || 1) * (toNum(r.depth) || 1) * (toNum(r.nos) || 1); if (Math.abs(calc - toNum(r.quantity)) > 0.01) issues.push({ r, kind: "Qty mismatch", detail: `Stored ${toNum(r.quantity)} vs calculated ${calc.toFixed(3)}` }); }
    if (r.manualQty != null && !r.manualReason) issues.push({ r, kind: "Manual w/o reason", detail: "Manual quantity has no reason" });
    if (r.status === "APPROVED") used.set(r.boqItemId, (used.get(r.boqItemId) ?? 0) + toNum(r.quantity));
  }
  const boq = new Map(rows.map((r) => [r.boqItemId, r.boqItem]));
  const over = [...used.entries()].filter(([id, q]) => q > toNum(boq.get(id)!.quantity) + 0.001).map(([id, q]) => ({ b: boq.get(id)!, q }));
  return (
    <>
      <PageHead title="Audit MB" sub="Read-only integrity checks across all measurement entries in your schemes" crumbs={[["Utilities"]]} />
      <Kpis cols={4} items={[{ k: "Entries checked", v: rows.length }, { k: "Entry issues", v: issues.length, color: issues.length ? "#b91c1c" : undefined }, { k: "BOQ over-measured", v: over.length, color: over.length ? "#b91c1c" : undefined }, { k: "Approved", v: rows.filter((r) => r.status === "APPROVED").length }]} />
      <div className="card"><div className="ch"><h3>Entry issues</h3></div>{issues.length ? <div className="tw"><table className="t"><thead><tr><th>MB #</th><th>Scheme</th><th>Pipe</th><th>Date</th><th>Issue</th><th>Detail</th></tr></thead><tbody>{issues.slice(0, 500).map((i, k) => <tr key={k}><td><Link href={`/measurement/mb/${i.r.id}`}>{i.r.mbNo}</Link></td><td>{i.r.scheme.name}</td><td>{i.r.pipeId}</td><td>{fmtDate(i.r.mbDate)}</td><td><b>{i.kind}</b></td><td>{i.detail}</td></tr>)}</tbody></table></div> : <div className="cb"><Empty>No issues found.</Empty></div>}</div>
      <div className="card" style={{ marginTop: 14 }}><div className="ch"><h3>Approved quantity above BOQ</h3></div>{over.length ? <div className="tw"><table className="t"><thead><tr><th>Sr</th><th>Item</th><th className="num">BOQ qty</th><th className="num">Approved MB qty</th></tr></thead><tbody>{over.map((o) => <tr key={o.b.id}><td>{o.b.srNo}</td><td>{o.b.description}</td><td className="num">{toNum(o.b.quantity)}</td><td className="num"><b>{o.q.toFixed(3)}</b></td></tr>)}</tbody></table></div> : <div className="cb"><Empty>No BOQ item is over-measured.</Empty></div>}</div>
    </>
  );
}
