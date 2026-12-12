import Link from "next/link";

type Pt = { lat: number; lng: number; color?: string; label?: string; href?: string };
/** Schematic GPS plot (no external map tiles needed). Production can swap to Google Maps / OSM using the same points. */
export function MapSvg({ points, h = 420 }: { points: Pt[]; h?: number }) {
  const W = 760; const pts = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  if (!pts.length) return <div className="cb muted">No GPS points recorded yet.</div>;
  const la = pts.map((p) => p.lat), lo = pts.map((p) => p.lng);
  const mnA = Math.min(...la) - 0.002, mxA = Math.max(...la) + 0.002, mnO = Math.min(...lo) - 0.002, mxO = Math.max(...lo) + 0.002;
  const X = (v: number) => 30 + ((v - mnO) / (mxO - mnO)) * (W - 60), Y = (v: number) => h - 30 - ((v - mnA) / (mxA - mnA)) * (h - 60);
  return (
    <svg viewBox={`0 0 ${W} ${h}`} width="100%" style={{ display: "block", background: "#eef3f8" }} role="img" aria-label="Location map">
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M0 ${60 + i * 80} C200 ${40 + i * 80} 500 ${100 + i * 70} ${W} ${70 + i * 78}`} stroke="#fff" strokeWidth={i % 2 ? 6 : 10} fill="none" />)}
      {pts.map((p, i) => { const c = <g key={i}><circle cx={X(p.lng)} cy={Y(p.lat)} r={7} fill={p.color ?? "#1d4ed8"} stroke="#fff" strokeWidth={2} /><title>{p.label}</title></g>; return p.href ? <Link key={i} href={p.href}>{c}</Link> : c; })}
    </svg>
  );
}
export const parseGps = (g?: string | null) => { if (!g) return null; const [a, b] = g.split(",").map((x) => Number(x.trim())); return Number.isFinite(a) && Number.isFinite(b) ? { lat: a, lng: b } : null; };
