import { notFound } from "next/navigation";
import { pagePerm } from "@/lib/auth";
import { inr } from "@/lib/money";
import { PageHead } from "@/components/ui";
import { REPORTS, parseRange } from "@/server/reports";

export default async function ReportPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  await pagePerm("reports"); await pagePerm("accounts"); // money reports need accounts access too
  const key = (await params).key; const def = REPORTS[key]; if (!def) notFound();
  const sp = await searchParams; const rg = parseRange(sp); const r = await def.run(rg);
  const fmt = (c: { money?: boolean; num?: boolean }, v: unknown) => (c.money && typeof v === "number" ? inr(v) : c.num && typeof v === "number" ? v.toLocaleString("en-IN") : (v as string) ?? "");
  const qs = new URLSearchParams({ from: rg.from.toISOString().slice(0, 10), to: rg.to.toISOString().slice(0, 10) }).toString();
  return (
    <>
      <PageHead title={r.title} sub={r.sub} crumbs={[["Accounts"], ["Reports", "/accounts/reports"]]}><a className="btn" href={`/api/export/report-${key}?${qs}`}>Export Excel</a><button className="btn p" data-print>🖨 Print</button></PageHead>
      {r.dates && <form className="tb no-print card" style={{ marginBottom: 12 }}><label className="small">From <input className="input" type="date" name="from" defaultValue={rg.from.toISOString().slice(0, 10)} /></label><label className="small">To <input className="input" type="date" name="to" defaultValue={rg.to.toISOString().slice(0, 10)} /></label><button className="btn sm p">Apply</button></form>}
      {r.note && <div className="note i small">{r.note}</div>}
      <div className="card"><div className="tw"><table className="t"><thead><tr>{r.cols.map((c) => <th key={c.k} className={c.money || c.num ? "num" : ""}>{c.h}</th>)}</tr></thead><tbody>
        {r.rows.map((row, i) => <tr key={i}>{r.cols.map((c) => <td key={c.k} className={c.money || c.num ? "num" : ""}>{fmt(c, row[c.k])}</td>)}</tr>)}
        {!r.rows.length && <tr><td colSpan={r.cols.length} className="muted">No data for this period.</td></tr>}
      </tbody>{r.total && <tfoot><tr>{r.cols.map((c, i) => <td key={c.k} className={c.money || c.num ? "num" : ""}><b>{i === 0 ? "Total" : r.total![c.k] != null ? fmt(c, r.total![c.k]) : ""}</b></td>)}</tr></tfoot>}</table></div></div>
    </>
  );
}
