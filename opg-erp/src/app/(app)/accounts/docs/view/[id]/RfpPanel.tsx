"use client";
import { useEffect, useState } from "react";
import { addRfpInvitesAction, cancelRfpInviteAction, markRfpSentAction } from "../../../actions";

export type InviteRow = {
  id: string; name: string; mobile: string; token: string; status: string;
  revisions: number; latestTotal: number | null; submittedAt: string | null;
};

const f2 = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function RfpPanel(p: {
  documentId: string; rfpNo: string; company: string;
  parties: { id: string; name: string; phone: string | null }[];
  invites: InviteRow[];
}) {
  // Vendors to invite in one go: tick them from the master, add any by hand, then one click invites all.
  const [rows, setRows] = useState<{ partyId: string; name: string; mobile: string }[]>([]);
  const [q, setQ] = useState("");
  const invitedNames = new Set(p.invites.filter((x) => x.status !== "CANCELLED").map((x) => x.name.toLowerCase()));
  const choices = p.parties.filter((x) => !invitedNames.has(x.name.toLowerCase()) && (!q || x.name.toLowerCase().includes(q.toLowerCase())));
  const picked = (id: string) => rows.some((r) => r.partyId === id);
  const toggle = (id: string) => {
    if (picked(id)) { setRows(rows.filter((r) => r.partyId !== id)); return; }
    const party = p.parties.find((x) => x.id === id)!;
    setRows([...rows, { partyId: id, name: party.name, mobile: (party.phone ?? "").replace(/[^0-9]/g, "").slice(-10) }]);
  };
  const allShown = choices.length > 0 && choices.every((x) => picked(x.id));
  const toggleAll = () => {
    if (allShown) { const ids = new Set(choices.map((x) => x.id)); setRows(rows.filter((r) => !ids.has(r.partyId))); return; }
    const add = choices.filter((x) => !picked(x.id)).map((x) => ({ partyId: x.id, name: x.name, mobile: (x.phone ?? "").replace(/[^0-9]/g, "").slice(-10) }));
    setRows([...rows, ...add]);
  };

  // Built in the browser so the link always carries the host the user is actually on —
  // a LAN address while testing, the real domain in production.
  // Read after mount: the server render has no window, and React does not patch a mismatched href
  // on hydration, so a value computed during render would stay empty until the next client render.
  const [origin, setOrigin] = useState("");
  useEffect(() => { setOrigin(window.location.origin); }, []);
  const linkFor = (token: string) => (origin ? `${origin}/rfp/${token}` : "");
  const waFor = (inv: InviteRow) => {
    const d = inv.mobile.replace(/[^0-9]/g, "");
    const num = d.length === 10 ? `91${d}` : d.replace(/^0+/, "");
    const text = [
      `Dear ${inv.name},`, "",
      `Rate demand ${p.rfpNo} from ${p.company.replace(/\.$/, "")}.`,
      "Open the link below, enter your rate against each item and submit.", "",
      linkFor(inv.token), "",
      "This link is meant for you alone — please do not forward it.",
    ].join("\n");
    return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
  };

  const set = (i: number, k: "name" | "mobile", v: string) => {
    const next = [...rows]; next[i] = { ...next[i], [k]: v }; setRows(next);
  };

  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="ch"><h3>Parties invited to quote</h3></div>

      {p.invites.length > 0 && (
        <div className="tw">
          <table className="t">
            <thead><tr><th>Party</th><th>Mobile</th><th>Status</th><th className="num">Revisions</th><th className="num">Latest total</th><th>Link</th><th></th></tr></thead>
            <tbody>
              {p.invites.map((inv) => (
                <tr key={inv.id}>
                  <td><b>{inv.name}</b></td>
                  <td className="small">{inv.mobile}</td>
                  <td><span className={`pill ${inv.status === "SUBMITTED" ? "ok" : inv.status === "CANCELLED" ? "er" : ""}`}>{inv.status}</span></td>
                  <td className="num">{inv.revisions || "—"}</td>
                  <td className="num">{inv.latestTotal == null ? "—" : <b>₹{f2(inv.latestTotal)}</b>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {inv.status === "CANCELLED" ? <span className="muted small">withdrawn</span> : (
                      <>
                        <a className="btn sm p" href={waFor(inv)} target="_blank" rel="noreferrer">WhatsApp</a>{" "}
                        <button type="button" className="btn sm" onClick={() => navigator.clipboard?.writeText(linkFor(inv.token))}>Copy link</button>
                      </>
                    )}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {inv.status === "DRAFT" && (
                      <form action={markRfpSentAction} style={{ display: "inline" }}>
                        <input type="hidden" name="inviteId" value={inv.id} />
                        <button className="btn sm">Mark sent</button>
                      </form>
                    )}{" "}
                    {inv.status !== "CANCELLED" && (
                      <form action={cancelRfpInviteAction} style={{ display: "inline" }}>
                        <input type="hidden" name="inviteId" value={inv.id} />
                        <button className="btn sm d">Withdraw</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form action={addRfpInvitesAction} className="cb" style={{ borderTop: p.invites.length ? "1px solid var(--line)" : undefined }}>
        <input type="hidden" name="documentId" value={p.documentId} />
        <div className="grid g2" style={{ gap: 14 }}>
          <div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
              <b className="small">Select vendors from master</b>
              <input className="input" style={{ flex: 1 }} placeholder="Search vendor…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div style={{ border: "1px solid var(--line)", borderRadius: 8, maxHeight: 260, overflowY: "auto" }}>
              {choices.length === 0
                ? <div className="small muted" style={{ padding: 10 }}>{p.parties.length ? "No more vendors to pick — everyone matching is already invited." : "No suppliers in Parties yet — add them in Accounts → Parties, or type one by hand."}</div>
                : <>
                  <label className="small" style={{ display: "flex", gap: 8, padding: "8px 10px", borderBottom: "1px solid var(--line)", background: "var(--bg)" }}>
                    <input type="checkbox" checked={allShown} onChange={toggleAll} /> <b>Select all {q ? "shown" : ""} ({choices.length})</b>
                  </label>
                  {choices.map((x) => (
                    <label key={x.id} style={{ display: "flex", gap: 8, padding: "7px 10px", borderBottom: "1px solid var(--line)", cursor: "pointer", alignItems: "center" }}>
                      <input type="checkbox" checked={picked(x.id)} onChange={() => toggle(x.id)} />
                      <span style={{ flex: 1 }}>{x.name}</span>
                      <span className="small muted mono">{x.phone || "no mobile"}</span>
                    </label>
                  ))}
                </>}
            </div>
          </div>
          <div>
            <b className="small">To invite ({rows.length})</b>
            {rows.length === 0 && <div className="small muted" style={{ marginTop: 6 }}>Tick vendors on the left, or add one by hand.</div>}
            {rows.map((r, i) => (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 150px 32px", gap: 6, marginTop: 6 }}>
                <input type="hidden" name="partyId" value={r.partyId} />
                <input className="input" name="name" placeholder="Vendor name" value={r.name} onChange={(e) => set(i, "name", e.target.value)} readOnly={!!r.partyId} />
                <input className="input" name="mobile" inputMode="tel" placeholder="WhatsApp no." value={r.mobile} onChange={(e) => set(i, "mobile", e.target.value)} style={r.mobile.replace(/\D/g, "").length < 10 ? { borderColor: "var(--red)" } : undefined} />
                <button type="button" className="btn sm d" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Remove">✕</button>
              </div>
            ))}
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <button type="button" className="btn sm" onClick={() => setRows([...rows, { partyId: "", name: "", mobile: "" }])}>+ Add vendor by hand</button>
              <button className="btn p sm" disabled={!rows.length}>Invite {rows.length > 1 ? `all ${rows.length} vendors` : rows.length === 1 ? "1 vendor" : ""}</button>
            </div>
          </div>
        </div>
        <div className="small muted" style={{ marginTop: 8 }}>
          Every vendor gets a private link of their own — WhatsApp it from the list above. A vendor without a 10-digit mobile (red box) is skipped until one is entered.
        </div>
      </form>
    </div>
  );
}
