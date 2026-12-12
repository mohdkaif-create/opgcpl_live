"use client";
import { useState, useTransition } from "react";
import { STATE_OPTIONS } from "@/lib/gst";
import { lookupGstin } from "@/server/gst-lookup";
import { quickSaveParty, type QuickParty } from "@/server/quick-create";

type V = Record<string, string>;
const TABS = [
  ["general", "General Details", ["name", "type", "phone", "email", "gstin", "pan", "category"]],
  ["address", "Address", ["billingAddress", "state", "shippingAddress"]],
  ["credit", "Credit & Balance", ["openingBalance", "creditDays", "creditLimit"]],
  ["bank", "Bank Details", ["contactPerson", "bankAccountNo", "ifsc", "upi"]],
] as const;

/** "Create Party" popup in the My Bill Book layout: left sections, right fields, GSTIN fetch built in. */
export default function PartyDialog({ onClose, onSaved, type = "CUSTOMER", lockType, categories, init, id }: {
  onClose: () => void; onSaved: (p: QuickParty, again: boolean) => void; type?: string; lockType?: boolean; categories: string[]; init?: V; id?: string;
}) {
  const fresh = (): V => ({ type, state: "Uttar Pradesh", creditDays: "30", balanceSide: "COLLECT", ...init });
  const [v, setV] = useState<V>(fresh);
  const [tab, setTab] = useState("general");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [gst, setGst] = useState<{ note: string; bad?: boolean } | null>(null);
  const [same, setSame] = useState(!init?.shippingAddress);
  const [busy, start] = useTransition();
  const set = (k: string, x: string) => { setV((o) => ({ ...o, [k]: x })); if (errs[k]) setErrs((e) => { const n = { ...e }; delete n[k]; return n; }); };

  const fetchGst = () => start(async () => {
    const r = await lookupGstin(v.gstin ?? "");
    if (r.error) return setGst({ note: r.error, bad: true });
    setV((o) => ({ ...o, gstin: r.gstin!, pan: r.pan ?? o.pan, state: r.state ?? o.state, name: r.tradeName || r.name || o.name, billingAddress: r.address || o.billingAddress }));
    setGst({ note: r.existing ? `Already saved as ${r.existing.name}` : r.source === "api" ? `✓ ${r.name ?? "Details fetched"}${r.status ? ` · ${r.status}` : ""}` : `✓ Valid · ${r.state ?? ""} · PAN ${r.pan}. ${r.apiNote ?? ""}`, bad: !!r.existing });
  });

  const save = (again: boolean) => start(async () => {
    setMsg("");
    const body = { ...v, shippingAddress: same ? v.billingAddress : v.shippingAddress };
    const r = await quickSaveParty(body, id);
    if (!r.ok) {
      setMsg(r.message); setErrs(r.errors ?? {});
      const first = TABS.find(([, , f]) => f.some((k) => r.errors?.[k])); if (first) setTab(first[0]);
      return;
    }
    onSaved(r.rec, again);
    if (again) { setV(fresh()); setErrs({}); setGst(null); setTab("general"); }
  });

  const F = ({ k, label, req, full, children }: { k: string; label: string; req?: boolean; full?: boolean; children?: React.ReactNode }) => ( // called as a function, not <F/>, so inputs keep focus
    <div key={k} className={full ? "full" : undefined}>
      <label>{label}{req && <span style={{ color: "var(--red)" }}> *</span>}</label>
      {children ?? <input className={`input ${errs[k] ? "bad" : ""}`} style={{ width: "100%" }} value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)} />}
      {errs[k] && <div className="ferr">{errs[k]}</div>}
    </div>
  );
  const sel = (k: string, opts: string[], blank = "Select…") => (
    <select className={`select ${errs[k] ? "bad" : ""}`} style={{ width: "100%" }} value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)}>
      <option value="">{blank}</option>{opts.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );

  return (
    <div className="ov" onClick={onClose}>
      <div className="mdl w" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
        <div className="mh" style={{ background: "var(--grey-50)", borderRadius: "10px 10px 0 0" }}><h3 style={{ margin: 0, flex: 1, fontSize: 20 }}>{id ? "Edit Party" : "Create New Party"}</h3><button type="button" className="btn sm" onClick={onClose} aria-label="Close">✕</button></div>
        {msg && <div className="note er" style={{ margin: "12px 18px 0" }}>{msg}</div>}
        <div className="mb-dlg">
          <div className="mb-nav">
            {TABS.map(([k, label, f], i) => (
              <div key={k}>
                {i === 1 && <h5>Advance Details</h5>}
                <button type="button" className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{label}{i === 0 && <span style={{ color: "var(--red)" }}>*</span>}{f.some((x) => errs[x]) && <span className="er" />}</button>
              </div>
            ))}
          </div>
          <div className="mb-pane">
            {tab === "general" && <>
              {F({ k: "name", label: "Party Name", req: true })}
              {F({ k: "type", label: "Party Type", req: true, children: <>
                <div className="mb-pill">{[["CUSTOMER", "Customer"], ["SUPPLIER", "Supplier"]].map(([x, l]) => (
                  <label key={x} className={v.type === x ? "on" : ""} style={lockType && v.type !== x ? { opacity: 0.5 } : undefined}>{l}<input type="radio" checked={v.type === x} disabled={lockType && v.type !== x} onChange={() => set("type", x)} /></label>))}</div>
              </> })}
              {F({ k: "phone", label: "Mobile Number", children: <><input className={`input ${errs.phone ? "bad" : ""}`} style={{ width: "100%" }} inputMode="tel" maxLength={10} value={v.phone ?? ""} onChange={(e) => set("phone", e.target.value.replace(/\D/g, ""))} placeholder="10-digit mobile" /></> })}
              {F({ k: "email", label: "Email" })}
              {F({ k: "gstin", label: "GSTIN", children: <>
                <div className="mb-join">
                  <input className={`input ${errs.gstin ? "bad" : ""}`} style={{ flex: 1, textTransform: "uppercase", fontFamily: "monospace" }} maxLength={15} placeholder="ex: 09AAACH7409R1ZZ" value={v.gstin ?? ""} onChange={(e) => set("gstin", e.target.value.toUpperCase())} />
                  <button type="button" className="btn p" disabled={busy || (v.gstin ?? "").length !== 15} onClick={fetchGst}>{busy ? "…" : "Get Details"}</button>
                </div>
                {gst && <div className="small" style={{ marginTop: 4, color: gst.bad ? "var(--red)" : "var(--green)" }}>{gst.note}</div>}
              </> })}
              {F({ k: "pan", label: "PAN Number" })}
              {F({ k: "category", label: "Party Category", children: <>{sel("category", categories, "Search categories")}</> })}
            </>}
            {tab === "address" && <>
              {F({ k: "billingAddress", label: "Billing Address", full: true, children: <><textarea className={`input ${errs.billingAddress ? "bad" : ""}`} rows={3} style={{ width: "100%" }} value={v.billingAddress ?? ""} onChange={(e) => set("billingAddress", e.target.value)} placeholder="Enter billing address" /></> })}
              {F({ k: "state", label: "State", req: true, children: <>{sel("state", STATE_OPTIONS)}</> })}
              <div />
              <div className="full"><label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={same} onChange={(e) => setSame(e.target.checked)} /> Shipping address same as billing address</label></div>
              {!same && F({ k: "shippingAddress", label: "Shipping Address", full: true, children: <><textarea className="input" rows={3} style={{ width: "100%" }} value={v.shippingAddress ?? ""} onChange={(e) => set("shippingAddress", e.target.value)} /></> })}
            </>}
            {tab === "credit" && <>
              {F({ k: "openingBalance", label: "Opening Balance", children: <>
                <div className="mb-join">
                  <span className="sfx" style={{ borderLeft: "1px solid var(--line)", borderRight: 0, borderRadius: "7px 0 0 7px" }}>₹</span>
                  <input className={`input ${errs.openingBalance ? "bad" : ""}`} style={{ flex: 1 }} type="number" min={0} value={v.openingBalance ? String(Math.abs(Number(v.openingBalance))) : ""} onChange={(e) => set("openingBalance", e.target.value)} placeholder="ex: 1000" />
                  <select className="select" style={{ width: 120 }} value={v.balanceSide} onChange={(e) => set("balanceSide", e.target.value)}><option value="COLLECT">To Collect</option><option value="PAY">To Pay</option></select>
                </div>
              </> })}
              {F({ k: "creditDays", label: "Credit Period", children: <>
                <div className="mb-join"><input className={`input ${errs.creditDays ? "bad" : ""}`} style={{ flex: 1 }} type="number" min={0} value={v.creditDays ?? ""} onChange={(e) => set("creditDays", e.target.value)} /><span className="sfx">Days</span></div>
              </> })}
              {F({ k: "creditLimit", label: "Credit Limit", children: <>
                <div className="mb-join"><span className="sfx" style={{ borderLeft: "1px solid var(--line)", borderRight: 0, borderRadius: "7px 0 0 7px" }}>₹</span><input className="input" style={{ flex: 1 }} type="number" min={0} value={v.creditLimit ?? ""} onChange={(e) => set("creditLimit", e.target.value)} placeholder="ex: 50000" /></div>
              </> })}
            </>}
            {tab === "bank" && <>
              {F({ k: "contactPerson", label: "Contact Person Name" })}
              {F({ k: "upi", label: "UPI ID" })}
              {F({ k: "bankAccountNo", label: "Bank Account Number" })}
              {F({ k: "ifsc", label: "IFSC Code", children: <><input className="input" style={{ width: "100%", textTransform: "uppercase" }} value={v.ifsc ?? ""} onChange={(e) => set("ifsc", e.target.value.toUpperCase())} /></> })}
            </>}
          </div>
        </div>
        <div className="mf"><button type="button" className="btn" onClick={onClose} style={{ marginRight: "auto" }}>Cancel</button>
          {!id && <button type="button" className="btn" disabled={busy} onClick={() => save(true)}>Save &amp; New</button>}
          <button type="button" className="btn p" disabled={busy} onClick={() => save(false)}>{busy ? "Saving…" : "Save"}</button></div>
      </div>
    </div>
  );
}
