import Link from "next/link";
import BackLink from "./BackLink";
import type { ReactNode } from "react";

const BADGE: Record<string, number> = {
  DRAFT: 0, INACTIVE: 0, CLOSED: 0, CANCELLED: 0, WITHDRAWN: 0, SUBMITTED: 1, OPEN: 1, ASSIGNED: 1, GENERATED: 1, HANDED_OVER: 1, SENT: 1, SCHEDULED: 1, RUNNING: 1, IN_PROGRESS: 1, SHORTLISTED: 1, DOC_CHECK: 1, SITE_VERIFICATION: 1, CONVERTED: 5,
  APPROVED: 2, ACTIVE: 2, PAID: 2, RESOLVED: 2, COMPLETED: 2, DELIVERED: 2, SUCCESS: 2, PUBLISHED: 2, SELECTED: 2, INSTALLED: 2, OK: 2, POSTED: 5, INTERVIEW: 5, VALID: 2, BILLED: 2,
  REJECTED: 3, DUPLICATE: 3, OVERDUE: 3, EXCEPTION: 3, FAILED: 3, LOW: 3, DISCONNECTED: 3, METER_FAULTY: 3, ESCALATED: 4,
  UNPAID: 4, PARTIALLY_PAID: 4, PARTIALLY_BILLED: 4, PENDING: 4, RETURNED: 4, NEW: 4, HOUSE_CLOSED: 0, ROLLED_BACK: 0,
};
export const label = (s: string) => s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
export function Badge({ s }: { s: string | null | undefined }) {
  if (!s) return null;
  return <span className={`badge b${BADGE[s.toUpperCase()] ?? 0}`}>{label(s)}</span>;
}

export function PageHead({ title, sub, crumbs, children, back = true }: { title: string; sub?: ReactNode; crumbs?: [string, string?][]; children?: ReactNode; back?: boolean }) {
  return (
    <>
      {back && crumbs ? <BackLink fallback={crumbs[0]?.[1] ?? "/"} /> : null}
      <div className="crumbs"><Link href="/">Home</Link>{(crumbs ?? []).map(([t, h], i) => <span key={i}> / {h ? <Link href={h}>{t}</Link> : t}</span>)} / {title}</div>
      <div className="ph-h"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="grow" />{children}</div>
    </>
  );
}

export function Kpis({ items, cols = 4 }: { items: { k: string; v: ReactNode; s?: ReactNode; color?: string; href?: string }[]; cols?: 3 | 4 | 5 | 6 }) {
  return (
    <div className={`grid g${cols}`} style={{ marginBottom: 14 }}>
      {items.map((x) => {
        const inner = <><div className="k">{x.k}</div><div className="v" style={x.color ? { color: x.color } : undefined}>{x.v}</div>{x.s && <div className="s">{x.s}</div>}</>;
        return x.href ? <Link key={x.k} href={x.href} className="card kpi click" style={{ color: "inherit" }}>{inner}</Link> : <div key={x.k} className="card kpi">{inner}</div>;
      })}
    </div>
  );
}

export function Card({ title, actions, children, pad = false }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; pad?: boolean }) {
  return (
    <div className="card">
      {title && <div className="ch"><h3>{title}</h3><div className="grow" />{actions}</div>}
      {pad ? <div className="cb">{children}</div> : children}
    </div>
  );
}

export function Note({ kind, children }: { kind?: "i" | "ok" | "er"; children: ReactNode }) {
  return <div className={`note ${kind ?? ""}`} style={{ marginBottom: 14 }}>{children}</div>;
}

export function KV({ items, cols = 2 }: { items: [string, ReactNode][]; cols?: 2 | 3 }) {
  return <div className={`kv ${cols === 3 ? "c3" : ""}`}>{items.map(([k, v]) => <div key={k}><small>{k}</small>{v ?? "—"}</div>)}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="card cb muted" style={{ textAlign: "center", padding: 36 }}>{children}</div>;
}

export function BarChart({ labels, series, colors, h = 200 }: { labels: string[]; series: number[][]; colors: string[]; h?: number }) {
  const max = Math.max(1, ...series.flat()) * 1.15;
  const W = Math.max(420, labels.length * 80);
  const bw = Math.min(26, 60 / series.length);
  return (
    <svg viewBox={`0 0 ${W} ${h + 24}`} width="100%" role="img" aria-label="Chart">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}><line x1={36} x2={W} y1={h - f * (h - 20)} y2={h - f * (h - 20)} stroke="#eef2f7" /><text x={30} y={h - f * (h - 20) + 4} textAnchor="end" fontSize={10.5} fill="#94a3b8">{(max * f).toFixed(max > 20 ? 0 : 1)}</text></g>
      ))}
      {labels.map((l, i) => {
        const x = 50 + i * ((W - 60) / labels.length);
        return (
          <g key={l}>
            {series.map((s, j) => { const hh = (s[i] / max) * (h - 20); return <rect key={j} x={x + j * (bw + 3)} y={h - hh} width={bw} height={hh} rx={3} fill={colors[j]}><title>{`${l}: ${s[i]}`}</title></rect>; })}
            <text x={x + (series.length * (bw + 3)) / 2} y={h + 16} textAnchor="middle" fontSize={11} fill="#64748b">{l}</text>
          </g>
        );
      })}
    </svg>
  );
}
