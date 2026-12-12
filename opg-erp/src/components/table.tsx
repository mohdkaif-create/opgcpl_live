import Link from "next/link";
import type { ReactNode } from "react";

export type SP = Record<string, string | string[] | undefined>;
export const sp1 = (sp: SP, k: string) => { const v = sp[k]; return Array.isArray(v) ? v[0] : v ?? ""; };

export type ListParams = { q: string; page: number; size: number; from: string; to: string; f: (k: string) => string };
export function listParams(sp: SP, defSize = 25): ListParams {
  return { q: sp1(sp, "q"), page: Math.max(1, Number(sp1(sp, "page")) || 1), size: Math.min(200, Number(sp1(sp, "size")) || defSize), from: sp1(sp, "from"), to: sp1(sp, "to"), f: (k) => sp1(sp, k) };
}

export type Col<T> = { h: string; r: (row: T) => ReactNode; num?: boolean; nw?: boolean };
export type Filter = { name: string; label: string; options: (string | [string, string])[] };

/** Server-rendered list: GET filter form (works without JS), table, pagination and Excel/CSV export link. */
export function DataTable<T>({ sp, cols, rows, total, filters = [], dates = false, ph = "Search…", exportKey, title, tools, rowClass, foot }: {
  sp: SP; cols: Col<T>[]; rows: T[]; total: number; filters?: Filter[]; dates?: boolean; ph?: string; exportKey?: string; title?: ReactNode; tools?: ReactNode; rowClass?: (r: T) => string; foot?: ReactNode;
}) {
  const p = listParams(sp);
  const pages = Math.max(1, Math.ceil(total / p.size));
  const qs = (over: Record<string, string | number>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v) u.set(k, v);
    for (const [k, v] of Object.entries(over)) u.set(k, String(v));
    return "?" + u.toString();
  };
  const exportQs = new URLSearchParams(Object.entries(sp).filter(([, v]) => typeof v === "string" && v) as [string, string][]).toString();
  return (
    <div className="card">
      {title && <div className="ch"><h3>{title}</h3></div>}
      <form className="tb no-print" method="get">
        {Object.entries(sp).filter(([k, v]) => typeof v === "string" && v && !["q", "from", "to", "page", "size"].includes(k) && !filters.some((f) => f.name === k)).map(([k, v]) => <input key={k} type="hidden" name={k} value={v as string} />)}
        <div className="srch"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg><input className="input" name="q" defaultValue={p.q} placeholder={ph} /></div>
        {filters.map((f) => (
          <select key={f.name} className="select" name={f.name} defaultValue={p.f(f.name)}>
            <option value="">{f.label}: All</option>
            {f.options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}
          </select>
        ))}
        {dates && <><label className="dt">From<input className="input" type="date" name="from" defaultValue={p.from} /></label><label className="dt">To<input className="input" type="date" name="to" defaultValue={p.to} /></label></>}
        <button className="btn sm p">Apply</button><Link className="btn sm" href={sp.tab ? `?tab=${sp.tab}` : "?"}>Clear</Link>
        <div className="grow" />{tools}
        {exportKey && <a className="btn sm" href={`/api/export/${exportKey}?${exportQs}`}>Export Excel</a>}
        <button type="button" className="btn sm" data-print="1">Print</button>
      </form>
      <div className="tw"><table className="t">
        <thead><tr>{cols.map((c, ci) => <th key={ci} className={c.num ? "num" : ""}>{c.h}</th>)}</tr></thead>
        <tbody>{rows.length ? rows.map((r, i) => <tr key={i} className={rowClass?.(r) ?? ""}>{cols.map((c, ci) => <td key={ci} className={`${c.num ? "num" : ""} ${c.nw ? "nw" : ""}`}>{c.r(r)}</td>)}</tr>) : <tr><td colSpan={cols.length} className="muted" style={{ textAlign: "center", padding: 24 }}>No records found</td></tr>}</tbody>
        {foot && <tfoot>{foot}</tfoot>}
      </table></div>
      <div className="pg no-print">
        <span>{total ? `Showing ${(p.page - 1) * p.size + 1}–${Math.min(p.page * p.size, total)} of ${total} records` : "No records"}</span>
        <div className="grow" />
        <span className="pager" style={{ display: "flex", gap: 4 }}>
          {p.page > 1 ? <Link href={qs({ page: p.page - 1 })}>Prev</Link> : <span className="muted">Prev</span>}
          <span className="cur">{p.page} / {pages}</span>
          {p.page < pages ? <Link href={qs({ page: p.page + 1 })}>Next</Link> : <span className="muted">Next</span>}
        </span>
      </div>
    </div>
  );
}

/** Builds a Prisma date-range filter from from/to params. */
export function dateRange(p: ListParams) {
  if (!p.from && !p.to) return undefined;
  return { ...(p.from ? { gte: new Date(p.from) } : {}), ...(p.to ? { lte: new Date(p.to + "T23:59:59") } : {}) };
}
