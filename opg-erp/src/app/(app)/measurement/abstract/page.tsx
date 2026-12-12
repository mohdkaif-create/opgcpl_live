import Link from "next/link";
import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { inr, qty, toNum } from "@/lib/money";
import { executedMap } from "@/server/mb";
import { Kpis, PageHead } from "@/components/ui";
import { DataTable, listParams, type SP } from "@/components/table";

export default async function AbstractMb({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await pagePerm("measurement");
  const sp = await searchParams; const p = listParams(sp, 50);
  const sw = await schemeWhere(u);
  const where = { ...sw, deletedAt: null, ...(p.f("category") ? { category: p.f("category") } : {}), ...(p.q ? { OR: [{ description: { contains: p.q, mode: "insensitive" as const } }, { srNo: { contains: p.q } }] } : {}) };
  const all = await db.boqItem.findMany({ where, include: { scheme: true }, orderBy: [{ schemeId: "asc" }, { srNo: "asc" }] });
  const exec = await executedMap(db);
  const rows = all.map((b) => { const e = toNum(exec.get(b.id)); const q = toNum(b.quantity); return { ...b, e, q, bal: q - e, st: e > q ? "Higher value" : e === 0 ? "Not executed" : e >= q ? "Fully executed" : "Balance" }; })
    .filter((r) => !p.f("st") || r.st === p.f("st"));
  const tb = rows.reduce((a, r) => a + r.q * toNum(r.rate), 0), te = rows.reduce((a, r) => a + r.e * toNum(r.rate), 0);
  const page = rows.slice((p.page - 1) * p.size, p.page * p.size);
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="Abstract MB" sub={`Abstract BOQ · executed quantity from approved MB only · synced ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`} crumbs={[["Measurement"]]} />
      <Kpis cols={5} items={[{ k: "Rows", v: rows.length }, { k: "BOQ value", v: inr(tb) }, { k: "Executed value", v: inr(te), s: tb ? `${Math.round((te / tb) * 100)}% of BOQ` : "" }, { k: "Balance value", v: inr(tb - te) }, { k: "Higher than BOQ", v: rows.filter((r) => r.e > r.q).length, color: "var(--red)" }]} />
      <div className="legend" style={{ marginBottom: 10 }}><span><i style={{ background: "#fecaca" }} />Red — higher than BOQ</span><span><i style={{ background: "#bbf7d0" }} />Green — balance remaining</span><span><i style={{ background: "#e2e8f0" }} />Grey — not executed</span><span><i style={{ background: "#bfdbfe" }} />Blue — fully executed</span></div>
      <DataTable<R> sp={sp} rows={page} total={rows.length} ph="Search item or Sr no…" exportKey="r-boq"
        filters={[{ name: "category", label: "Category", options: ["Excavation", "Pipe Laying", "HSC", "Water Meter", "Road Reinstatement"] }, { name: "st", label: "Status", options: ["Higher value", "Balance", "Not executed", "Fully executed"] }]}
        rowClass={(r) => (r.st === "Higher value" ? "rr" : r.st === "Not executed" ? "rx" : r.st === "Fully executed" ? "rb" : "rg")}
        cols={[{ h: "ID", nw: true, r: (r) => <span className="mono small">{r.srNo}</span> }, { h: "Scheme", r: (r) => r.scheme.name }, { h: "Category", r: (r) => r.category }, { h: "Item", r: (r) => <div style={{ minWidth: 280 }}><b>{r.srNo}</b> · {r.description}</div> },
          { h: "BOQ qty", num: true, r: (r) => qty(r.q) }, { h: "Executed qty", num: true, r: (r) => <b style={{ color: r.e > r.q ? "var(--red)" : r.e === 0 ? "var(--muted)" : r.e >= r.q ? "var(--blue)" : "var(--green)" }}>{qty(r.e)}</b> }, { h: "Balance qty", num: true, r: (r) => <b style={{ color: r.bal < 0 ? "var(--red)" : undefined }}>{qty(r.bal)}</b> },
          { h: "Unit", r: (r) => r.unit }, { h: "Rate", num: true, r: (r) => inr(r.rate) }, { h: "Executed value", num: true, r: (r) => inr(r.e * toNum(r.rate)) }, { h: "Status", r: (r) => <span className="small">{r.st}</span> },
          { h: "", r: (r) => <Link className="btn sm" href={`/measurement/mb?boq=${r.id}`}>MB rows</Link> }]} />
    </>
  );
}
