import Link from "next/link";
import { pagePerm, can } from "@/lib/auth";
import { comparison } from "@/server/rfp";
import { PageHead } from "@/components/ui";
import { fmtDateTime, toNum } from "@/lib/money";
import AcceptBar from "./AcceptBar";

const f2 = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Dense rank: equal values share a rank. L = lowest first, H = highest first. */
function ranks(values: (number | null)[], high: boolean): (number | null)[] {
  const uniq = [...new Set(values.filter((v): v is number => v != null))].sort((a, b) => (high ? b - a : a - b));
  return values.map((v) => (v == null ? null : uniq.indexOf(v) + 1));
}

export default async function Compare({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ order?: string }> }) {
  const u = await pagePerm("accounts");
  const { id } = await params;
  const high = (await searchParams).order === "high";
  const P = high ? "H" : "L";
  const c = await comparison(id);
  const quoted = c.cols.filter((x) => x.latest);
  const itemCount = c.rows.length;

  // Vendor ranking on the quoted total, with how many items each actually priced.
  const totalRank = ranks(c.totals, high);
  const board = c.cols.map((x, i) => ({
    x, i, total: c.totals[i], rank: totalRank[i],
    items: c.rows.filter((r) => r.cells[i] != null).length,
  })).filter((b) => b.total != null).sort((a, b) => (a.rank! - b.rank!) || a.x.invite.name.localeCompare(b.x.invite.name));
  const lowest = board.length ? Math.min(...board.map((b) => b.total!)) : 0;
  const highest = board.length ? Math.max(...board.map((b) => b.total!)) : 0;
  const rowRanks = c.rows.map((r) => ranks(r.cells, high));
  const pill = (rk: number | null) => rk == null ? null : <span className={`pill ${rk === 1 ? "ok" : ""}`} style={{ marginLeft: 6, fontSize: 11 }}>{P}{rk}</span>;

  return (
    <>
      <PageHead
        title={`Rate comparison — ${c.doc.number}`}
        sub="Every vendor's latest rate ranked L1…Ln (or H1…Hn) — per item and on the total"
        crumbs={[["Accounts"], ["RFPs / Rate Demands", "/accounts/docs/rfp"], [c.doc.number, `/accounts/docs/view/${c.doc.id}`]]}
      />

      {quoted.length === 0 ? (
        <div className="card"><div className="cb">No party has sent rates yet. They appear here once the WhatsApp links go out.</div></div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <Link className={`btn sm ${high ? "" : "p"}`} href={`/accounts/rfp/${c.doc.id}/compare`}>Lowest first (L1…L{Math.max(1, board.length)})</Link>
            <Link className={`btn sm ${high ? "p" : ""}`} href={`/accounts/rfp/${c.doc.id}/compare?order=high`}>Highest first (H1…H{Math.max(1, board.length)})</Link>
          </div>

          <div className="grid g4" style={{ marginBottom: 14 }}>
            <div className="card kpi"><div className="k">Vendors invited</div><div className="v">{c.cols.length}</div><div className="s">{quoted.length} sent rates</div></div>
            <div className="card kpi"><div className="k">L1 (lowest total)</div><div className="v" style={{ fontSize: 18 }}>{board.find((b) => b.total === lowest)?.x.invite.name ?? "—"}</div><div className="s">₹{f2(lowest)}</div></div>
            <div className="card kpi"><div className="k">Highest total</div><div className="v" style={{ fontSize: 18 }}>₹{f2(highest)}</div><div className="s">{board.find((b) => b.total === highest)?.x.invite.name ?? ""}</div></div>
            <div className="card kpi"><div className="k">Spread (highest − lowest)</div><div className="v" style={{ color: "var(--green)" }}>₹{f2(highest - lowest)}</div><div className="s">{lowest ? `${(((highest - lowest) / lowest) * 100).toFixed(1)}% above L1` : ""}</div></div>
          </div>

          <div className="card" style={{ marginBottom: 14 }}>
            <div className="ch"><h3>Vendor ranking — {high ? "highest" : "lowest"} total first</h3></div>
            <div className="tw">
              <table className="t">
                <thead><tr><th>Rank</th><th>Vendor</th><th className="num">Quoted total</th><th className="num">vs L1</th><th className="num">Items quoted</th><th className="num">Delivery</th><th className="num">Valid for</th><th className="num">Revisions</th><th>Last sent</th></tr></thead>
                <tbody>
                  {board.map((b) => (
                    <tr key={b.x.invite.id} style={b.total === lowest ? { background: "rgba(22,163,74,.06)" } : undefined}>
                      <td><span className={`pill ${b.total === lowest ? "ok" : ""}`}><b>{P}{b.rank}</b></span></td>
                      <td><b>{b.x.invite.name}</b>{b.items < itemCount && <div className="small" style={{ color: "var(--red)" }}>quoted {b.items} of {itemCount} items — total not like-for-like</div>}</td>
                      <td className="num"><b>₹{f2(b.total!)}</b></td>
                      <td className="num small">{b.total === lowest ? "—" : `+₹${f2(b.total! - lowest)} (${(((b.total! - lowest) / lowest) * 100).toFixed(1)}%)`}</td>
                      <td className="num">{b.items}/{itemCount}</td>
                      <td className="num small">{b.x.latest?.deliveryDays ? `${b.x.latest.deliveryDays} days` : "—"}</td>
                      <td className="num small">{b.x.latest?.validDays ? `${b.x.latest.validDays} days` : "—"}</td>
                      <td className="num">{b.x.revisions}</td>
                      <td className="small">{b.x.latest ? fmtDateTime(b.x.latest.submittedAt) : "—"}</td>
                    </tr>
                  ))}
                  {c.cols.filter((x) => !x.latest).map((x) => (
                    <tr key={x.invite.id}><td>—</td><td className="muted">{x.invite.name}</td><td colSpan={7} className="small muted">no rates yet</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="ch"><h3>Item-wise rates — {P}1 on each line marked</h3></div>
            <div className="tw">
              <table className="t">
                <thead>
                  <tr>
                    <th style={{ minWidth: 220 }}>Item</th><th className="num">Qty</th><th>Unit</th>
                    {c.cols.map((x) => <th key={x.invite.id} className="num">{x.invite.name}{x.revisions > 1 ? <div className="small muted">rev {x.latest?.revision}</div> : null}</th>)}
                    <th>{P}1 vendor</th>
                  </tr>
                </thead>
                <tbody>
                  {c.rows.map((r, ri) => (
                    <tr key={r.line.id}>
                      <td>{r.line.description}{r.line.details ? <div className="small muted" style={{ whiteSpace: "pre-wrap" }}>{r.line.details}</div> : null}{r.line.hsn ? <div className="small muted">HSN {r.line.hsn}</div> : null}</td>
                      <td className="num">{f2(toNum(r.line.qty))}</td>
                      <td className="small">{r.line.unit}</td>
                      {r.cells.map((v, i) => (
                        <td key={i} className="num" style={v != null && v === r.best ? { color: "var(--green)", fontWeight: 700 } : undefined}>
                          {v == null ? "—" : <>{f2(v)}{pill(rowRanks[ri][i])}</>}
                        </td>
                      ))}
                      <td className="small">{c.cols.filter((_, i) => rowRanks[ri][i] === 1).map((x) => x.invite.name).join(", ") || "—"}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={3}><b>Total</b></td>
                    {c.totals.map((t, i) => (
                      <td key={i} className="num" style={t != null && t === c.bestTotal ? { color: "var(--green)", fontWeight: 700 } : { fontWeight: 600 }}>
                        {t == null ? "—" : <>₹{f2(t)}{pill(totalRank[i])}</>}
                      </td>
                    ))}
                    <td></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="card" style={{ marginTop: 14 }}>
            <div className="ch"><h3>Negotiation trail</h3></div>
            <div className="cb">
              {c.cols.filter((x) => x.invite.responses.length).map((x) => (
                <div key={x.invite.id} style={{ marginBottom: 10 }}>
                  <b>{x.invite.name}</b>
                  <ul className="list">
                    {x.invite.responses.map((r) => (
                      <li key={r.id}>
                        Revision {r.revision} · ₹{f2(toNum(r.total))} · {fmtDateTime(r.submittedAt)}
                        {r.validDays ? ` · ${r.validDays} days valid` : ""}
                        {r.deliveryDays ? ` · delivery in ${r.deliveryDays} days` : ""}
                        {r.note ? <div className="small muted">{r.note}</div> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div className="small muted">Every submission is its own revision — no rate is lost, so the whole negotiation stays readable.</div>
            </div>
          </div>

          {can(u, "accounts", "create") && (
            <AcceptBar
              documentId={c.doc.id}
              options={quoted.map((x) => ({ inviteId: x.invite.id, name: x.invite.name, total: toNum(x.latest!.total), best: toNum(x.latest!.total) === c.bestTotal }))}
            />
          )}
        </>
      )}

      <div style={{ marginTop: 12 }}><Link className="btn" href={`/accounts/docs/view/${c.doc.id}`}>← Back to the rate demand</Link></div>
    </>
  );
}
