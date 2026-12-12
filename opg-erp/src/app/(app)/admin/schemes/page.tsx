import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, inr } from "@/lib/money";
import { Badge, PageHead } from "@/components/ui";

export default async function Schemes() {
  const u = await pagePerm("admin");
  const schemes = await db.scheme.findMany({ include: { zones: true, _count: { select: { measurements: true, boqItems: true, users: true } } }, orderBy: { name: "asc" } });
  const cons = await db.consumer.groupBy({ by: ["schemeId"], _count: true });
  return (
    <>
      <PageHead title="Scheme Data Management" sub="Projects / schemes — every record in the ERP belongs to one" crumbs={[["Admin Control Panel"]]}>{can(u, "admin", "create") && <Link className="btn p" href="/admin/schemes/new">+ Add new scheme</Link>}</PageHead>
      <div className="grid g3">{schemes.map((s) => (
        <Link key={s.id} href={`/admin/schemes/${s.id}`} className="card cb" style={{ color: "inherit" }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}><b>{s.name.replace(/_/g, " ")}</b><Badge s={s.status} /></div>
          <div className="small muted">{s.code} · {s.department ?? "—"} {s.liveBilling && "· live billing"}</div>
          <div className="kv" style={{ marginTop: 10 }}><div><small>Agreement</small>{inr(s.agreementValue)}</div><div><small>Period</small>{fmtDate(s.startDate)} → {fmtDate(s.endDate)}</div><div><small>MB entries</small>{s._count.measurements}</div><div><small>BOQ items</small>{s._count.boqItems}</div><div><small>Consumers</small>{cons.find((c) => c.schemeId === s.id)?._count ?? 0}</div><div><small>Zones</small>{s.zones.length}</div></div>
          <div className="prog" style={{ marginTop: 8 }}><span style={{ width: `${s.progress}%` }} /></div><div className="small muted">{s.progress}% physical progress</div>
        </Link>))}</div>
    </>
  );
}
