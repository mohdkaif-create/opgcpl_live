"use client";
import { useState } from "react";
import { acceptRfpQuoteAction } from "../../../actions";

const f2 = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function AcceptBar(p: {
  documentId: string;
  options: { inviteId: string; name: string; total: number; best: boolean }[];
}) {
  const best = p.options.find((o) => o.best) ?? p.options[0];
  const [inviteId, setInviteId] = useState(best?.inviteId ?? "");
  const chosen = p.options.find((o) => o.inviteId === inviteId);

  return (
    <form action={acceptRfpQuoteAction} className="card" style={{ marginTop: 14 }}>
      <div className="ch"><h3>Accept and raise the purchase order</h3></div>
      <div className="cb">
        <input type="hidden" name="documentId" value={p.documentId} />
        <div className="form c2">
          <div className="f">
            <label>Award to</label>
            <select className="select" name="inviteId" value={inviteId} onChange={(e) => setInviteId(e.target.value)}>
              {p.options.map((o) => (
                <option key={o.inviteId} value={o.inviteId}>{o.name} — ₹{f2(o.total)}{o.best ? " (lowest)" : ""}</option>
              ))}
            </select>
          </div>
          <div className="f">
            <label>Order value</label>
            <div className="input" style={{ fontWeight: 700 }}>{chosen ? `₹${f2(chosen.total)}` : "—"}</div>
          </div>
        </div>
        {chosen && !chosen.best && (
          <p className="note">Note: this is not the lowest quote. Record the reason in the remarks — the audit will ask.</p>
        )}
        <button className="btn p">Create purchase order</button>
        <div className="small muted" style={{ marginTop: 6 }}>
          The order is raised at the rates they sent. A purchase order posts nothing to the ledger — money moves when the purchase bill is booked.
        </div>
      </div>
    </form>
  );
}
