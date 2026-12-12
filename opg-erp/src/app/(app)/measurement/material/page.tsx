import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { qty, toNum, inr } from "@/lib/money";
import { Kpis, PageHead } from "@/components/ui";
import { DataTable, type SP } from "@/components/table";

/** Site-wise material: received into the site store (approved supply) vs issued/consumed (HSC fittings, fittings, issues). */
export default async function MaterialConsumption({ searchParams }: { searchParams: Promise<SP> }) {
  await pagePerm("inventory");
  const sp = await searchParams;
  const [moves, items, godowns] = await Promise.all([db.stockMovement.groupBy({ by: ["godownId", "itemId", "type"], _sum: { qty: true } }), db.item.findMany(), db.godown.findMany()]);
  const key = (g: string, i: string) => g + "|" + i; const agg = new Map<string, { g: string; i: string; inQ: number; used: number; bal: number }>();
  for (const m of moves) {
    const k = key(m.godownId, m.itemId); const r = agg.get(k) ?? { g: m.godownId, i: m.itemId, inQ: 0, used: 0, bal: 0 }; const q = toNum(m._sum.qty);
    if (q > 0) r.inQ += q; if (["ISSUE", "SALE", "DELIVERY_CHALLAN"].includes(m.type)) r.used += -q; r.bal += q; agg.set(k, r);
  }
  const gname = new Map(godowns.map((g) => [g.id, g.name])); const item = new Map(items.map((i) => [i.id, i]));
  const rows = [...agg.values()].filter((r) => !sp.store || r.g === sp.store).map((r) => ({ ...r, site: gname.get(r.g) ?? "", it: item.get(r.i)! })).sort((a, b) => a.site.localeCompare(b.site));
  type R = (typeof rows)[number];
  const over = rows.filter((r) => r.used > r.inQ).length;
  return (
    <>
      <PageHead title="Material Consumption" sub="Site-wise material received (approved supply) vs used — from HSC fittings, fitting entries, issues and sales" crumbs={[["Measurement"]]} />
      <Kpis items={[{ k: "Item-store lines", v: rows.length }, { k: "Received value", v: inr(rows.reduce((a, r) => a + r.inQ * toNum(r.it.purchasePrice), 0)) }, { k: "Consumed value", v: inr(rows.reduce((a, r) => a + r.used * toNum(r.it.purchasePrice), 0)) }, { k: "Over-consumed lines", v: over, color: over ? "var(--red)" : undefined }]} />
      <DataTable<R> sp={sp} rows={rows} total={rows.length} filters={[{ name: "store", label: "Site / store", options: godowns.map((g) => [g.id, g.name]) }]}
        rowClass={(r) => (r.used > r.inQ ? "rr" : "")}
        cols={[{ h: "Site / store", r: (r) => r.site }, { h: "Material", r: (r) => r.it.name }, { h: "Unit", r: (r) => r.it.unit }, { h: "Received", num: true, r: (r) => qty(r.inQ, 0) }, { h: "Used / issued", num: true, r: (r) => qty(r.used, 0) }, { h: "Balance in store", num: true, r: (r) => <b>{qty(r.bal, 0)}</b> },
          { h: "Utilisation", r: (r) => <div style={{ minWidth: 110 }}><div className="prog"><span style={{ width: `${r.inQ ? Math.min(100, (r.used / r.inQ) * 100) : 0}%` }} /></div><span className="small muted">{r.inQ ? Math.round((r.used / r.inQ) * 100) : 0}%</span></div> }]} />
    </>
  );
}
