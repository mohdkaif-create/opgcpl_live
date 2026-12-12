import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { selectedSchemeId, allowedSchemes } from "@/lib/scope";
import { toNum } from "@/lib/money";
import { PageHead, Empty } from "@/components/ui";
import { DataTable, type SP } from "@/components/table";

export default async function PipesMap({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await pagePerm("measurement");
  const sp = await searchParams;
  const schemes = await allowedSchemes(u);
  const sid = (await selectedSchemeId(u)) ?? schemes.find((s) => s.status === "ACTIVE")?.id;
  if (!sid) return <Empty>No scheme available.</Empty>;
  const scheme = schemes.find((s) => s.id === sid)!;
  const pipes = await db.designPipe.findMany({ where: { schemeId: sid }, orderBy: { createdAt: "asc" } });
  const laid = await db.measurementEntry.groupBy({ by: ["pipeId"], where: { schemeId: sid, unit: "m", status: "APPROVED", deletedAt: null }, _sum: { quantity: true } });
  const fit = await db.fitting.groupBy({ by: ["pipeId"], where: { schemeId: sid }, _count: true });
  const lm = new Map(laid.map((l) => [l.pipeId, toNum(l._sum.quantity)])); const fm = new Map(fit.map((f) => [f.pipeId, f._count]));
  const rows = pipes.map((p) => { const d = toNum(p.length), l = lm.get(p.pipeId) ?? 0; return { ...p, d, l, pct: d ? l / d : 0, fittings: fm.get(p.pipeId) ?? 0 }; });
  const col = (p: number) => (p === 0 ? "#94a3b8" : p > 1 ? "#b91c1c" : p >= 0.98 ? "#1d4ed8" : "#15803d");
  const pos = (i: number) => [60 + (i % 5) * 150, 70 + Math.floor(i / 5) * 150 + (i % 2) * 30];
  const H = 70 + Math.ceil(rows.length / 5) * 150 + 40;
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="Fittings & Pipes Map" sub={`Distribution network from the design master, coloured by approved MB laid length · ${scheme.name}`} crumbs={[["Measurement"]]} />
      <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Network — {scheme.name}</h3><div className="grow" /><div className="legend"><span><i style={{ background: "#94a3b8" }} />Not started</span><span><i style={{ background: "#15803d" }} />In progress</span><span><i style={{ background: "#1d4ed8" }} />Complete</span><span><i style={{ background: "#b91c1c" }} />MB above design</span><span><i style={{ background: "#b45309" }} />Has fittings</span></div></div>
        <div className="mapbox"><svg viewBox={`0 0 760 ${H}`} width="100%">
          {rows.map((r, i) => { const [x1, y1] = pos(i); const last = i % 5 === 4; const [x2, y2] = last ? [x1, y1 + 150] : pos(i + 1); return <g key={r.id}><line x1={x1} y1={y1} x2={x2} y2={y2} stroke={col(r.pct)} strokeWidth={7} strokeLinecap="round" /><text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 10} fontSize={11} textAnchor="middle" fill="#334155">{r.pipeId} · {Math.round(r.pct * 100)}%</text></g>; })}
          {rows.map((r, i) => { const [x, y] = pos(i); return <g key={"n" + r.id}><circle cx={x} cy={y} r={8} fill="#fff" stroke="#0f2a4a" strokeWidth={2} /><text x={x} y={y + 24} fontSize={10.5} textAnchor="middle" fill="#64748b">{r.startNode}</text>{r.fittings > 0 && <rect x={x + 10} y={y - 18} width={10} height={10} fill="#b45309"><title>{`${r.fittings} fittings`}</title></rect>}</g>; })}
        </svg></div>
      </div>
      <DataTable<R> sp={sp} rows={rows} total={rows.length} exportKey="r-design" cols={[{ h: "Pipe ID", r: (r) => <b>{r.pipeId}</b> }, { h: "Nodes", r: (r) => `${r.startNode} → ${r.stopNode}` }, { h: "Material", r: (r) => r.material }, { h: "Zone", r: (r) => r.zone }, { h: "Design (m)", num: true, r: (r) => r.d }, { h: "MB laid (m)", num: true, r: (r) => r.l.toFixed(2) }, { h: "Progress", r: (r) => <div style={{ minWidth: 100 }}><div className="prog"><span style={{ width: `${Math.min(100, r.pct * 100)}%`, background: col(r.pct) }} /></div><span className="small muted">{Math.round(r.pct * 100)}%</span></div> }, { h: "Fittings", num: true, r: (r) => r.fittings }]} rowClass={(r) => (r.pct > 1 ? "rr" : "")} />
    </>
  );
}
