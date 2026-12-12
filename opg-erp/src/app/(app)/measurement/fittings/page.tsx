import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { fmtDate, qty } from "@/lib/money";
import { Badge, PageHead } from "@/components/ui";
import { MapSvg } from "@/components/MapSvg";
import SiteMap from "@/components/SiteMap";
import MapToggle from "./MapToggle";

export default async function FittingsMap() {
  const u = await pagePerm("measurement");
  const sw = await schemeWhere(u);
  const rows = await db.fitting.findMany({ where: sw, orderBy: { createdAt: "desc" } });
  const schemes = new Map((await db.scheme.findMany()).map((s) => [s.id, s.name]));
  const pts = [] as { lat: number; lng: number; color: string; label: string }[];
  const color = (t: string) => (t.toLowerCase().includes("valve") ? "#b91c1c" : t.toLowerCase().includes("hydrant") ? "#6d28d9" : "#1d4ed8");
  for (const r of rows) if (r.lat != null && r.lng != null) pts.push({ lat: r.lat, lng: r.lng, color: color(r.fittingType), label: `FT-${r.code} ${r.fittingType} · ${r.pipeId} ${r.node}` });
  return (
    <>
      <PageHead title="Fittings Map Location" sub="Fitting locations captured with GPS · pick a scheme in the top bar to focus" crumbs={[["Measurement"]]}>{can(u, "measurement", "create") && <Link className="btn p" href="/measurement/fittings/new">+ Add fitting</Link>}</PageHead>
      <div className="grid g21">
        <div className="card"><div className="ch"><h3>Map</h3><div className="grow" /><div className="legend"><span><i style={{ background: "#b91c1c" }} />Valves</span><span><i style={{ background: "#6d28d9" }} />Hydrants</span><span><i style={{ background: "#1d4ed8" }} />Other</span></div></div>
          <MapToggle
            live={<SiteMap points={pts} />}
            schematic={<div className="mapbox"><MapSvg points={pts} /></div>}
          />
          <div className="pg">Street map uses OpenStreetMap tiles — no API key needed. Switch to the schematic plot when the site has no internet.</div></div>
        <div className="card"><div className="ch"><h3>Fittings ({rows.length})</h3></div>
          <ul className="list" style={{ maxHeight: 520, overflow: "auto" }}>{rows.map((r) => <li key={r.id}><span className="dot" style={{ background: color(r.fittingType) }} /><div className="grow">FT-{r.code} · {r.fittingType} ×{qty(r.quantity, 0)}<div className="small muted">{schemes.get(r.schemeId)} · {r.pipeId} / {r.node} · {fmtDate(r.createdAt)}{r.photoId && <> · <a href={`/api/files/${r.photoId}`} target="_blank">photo</a></>}</div></div><Badge s={r.status} /></li>)}</ul></div>
      </div>
    </>
  );
}
