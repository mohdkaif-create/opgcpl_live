"use client";
import { useActionState, useMemo, useState } from "react";
import { sendQuote, type QuoteState } from "./actions";

type Line = { id: string; name: string; details: string; hsn: string; qty: number; unit: string; rate: number | null };

const f2 = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function QuoteForm(p: {
  token: string; revision: number; note: string; validDays: number | null; deliveryDays: number | null; lines: Line[];
}) {
  const [state, action, pending] = useActionState<QuoteState, FormData>(sendQuote, {});
  // Seeded from the last revision so a party revising a quote edits their own numbers rather
  // than typing the whole sheet again.
  const [rates, setRates] = useState<Record<string, string>>(
    Object.fromEntries(p.lines.map((l) => [l.id, l.rate == null ? "" : String(l.rate)])),
  );

  const total = useMemo(
    () => p.lines.reduce((s, l) => { const r = Number(rates[l.id]); return Number.isFinite(r) ? s + r * l.qty : s; }, 0),
    [rates, p.lines],
  );
  const filled = p.lines.filter((l) => String(rates[l.id] ?? "").trim() !== "").length;

  if (state.ok) {
    return (
      <div className="pubok">
        <div className="pubtick">✓</div>
        <h2>Rates received</h2>
        <p>Revision {state.revision} · total ₹{f2(state.total ?? 0)}</p>
        <p className="small">Our team will review them and get in touch. To revise, open this same link again.</p>
      </div>
    );
  }

  return (
    <form action={action}>
      <input type="hidden" name="token" value={p.token} />
      {p.revision > 0 && (
        <p className="note">You sent revision {p.revision} earlier. You may revise and send again — the earlier one is kept.</p>
      )}
      {state.message && <p className="note er">{state.message}</p>}

      <div className="tw">
        <table className="t">
          <thead>
            <tr><th>#</th><th>Item</th><th className="num">Qty</th><th>Unit</th><th className="num">Your rate (₹)</th><th className="num">Amount</th><th>Remark</th></tr>
          </thead>
          <tbody>
            {p.lines.map((l, i) => {
              const r = Number(rates[l.id]);
              const amt = Number.isFinite(r) && String(rates[l.id] ?? "").trim() !== "" ? r * l.qty : null;
              return (
                <tr key={l.id}>
                  <td>{i + 1}</td>
                  <td>{l.name}{l.details ? <div className="small muted" style={{ whiteSpace: "pre-wrap" }}>{l.details}</div> : null}{l.hsn ? <div className="small muted">HSN {l.hsn}</div> : null}</td>
                  <td className="num">{f2(l.qty)}</td>
                  <td className="small">{l.unit}</td>
                  <td>
                    <input className="input num" style={{ width: 120 }} type="number" min={0} step="any" inputMode="decimal"
                           name={`rate__${l.id}`} value={rates[l.id] ?? ""}
                           onChange={(e) => setRates({ ...rates, [l.id]: e.target.value })} />
                  </td>
                  <td className="num"><b>{amt == null ? "" : f2(amt)}</b></td>
                  <td><input className="input" style={{ minWidth: 140 }} name={`remark__${l.id}`} placeholder="optional" /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="form c3" style={{ marginTop: 12 }}>
        <div className="f"><label>Rate valid for (days)</label><input className="input" type="number" min={1} name="validDays" defaultValue={p.validDays ?? ""} placeholder="e.g. 30" /></div>
        <div className="f"><label>Delivery / completion (days)</label><input className="input" type="number" min={1} name="deliveryDays" defaultValue={p.deliveryDays ?? ""} placeholder="e.g. 15" /></div>
        <div className="f"><label>Total at your rates</label><div className="input" style={{ fontWeight: 700 }}>₹{f2(total)}</div></div>
      </div>

      <div className="f" style={{ marginTop: 8 }}>
        <label>Anything to add</label>
        <textarea name="note" defaultValue={p.note} placeholder="Taxes, transport, conditions…" />
      </div>

      <button className="btn p" disabled={pending || filled === 0} style={{ marginTop: 12, width: "100%" }}>
        {pending ? "Sending…" : `Submit (${filled} / ${p.lines.length} item)`}
      </button>
    </form>
  );
}
