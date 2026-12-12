"use client";
import { useState, useTransition, type ReactNode } from "react";
import { quickSaveItem, type QuickItem } from "@/server/quick-create";

type V = Record<string, string>;
const GST = [["0", "None (0%)"], ["5", "GST @ 5%"], ["12", "GST @ 12%"], ["18", "GST @ 18%"], ["28", "GST @ 28%"]];
const TABS = [
  ["basic", "Basic Details", ["kind", "name", "category", "salePrice", "gstRate", "unit", "openingStock"]],
  ["stock", "Stock Details", ["code", "hsn", "defaultGodownId", "lowStockAlert"]],
  ["pricing", "Pricing Details", ["purchasePrice", "mrp"]],
  ["other", "Description", ["description"]],
] as const;

/** "Create New Item" popup in the My Bill Book layout. */
export default function ItemDialog({ onClose, onSaved, categories, units, godowns, init, id }: {
  onClose: () => void; onSaved: (it: QuickItem, again: boolean) => void; categories: string[]; units: string[]; godowns: { id: string; name: string }[]; init?: V; id?: string;
}) {
  const fresh = (): V => ({ kind: "PRODUCT", unit: units.includes("PCS") ? "PCS" : units[0] ?? "", gstRate: "18", saleTax: "WITHOUT", purchaseTax: "WITHOUT", defaultGodownId: godowns[0]?.id ?? "", ...init });
  const [v, setV] = useState<V>(fresh);
  const [tab, setTab] = useState("basic");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [busy, start] = useTransition();
  const set = (k: string, x: string) => { setV((o) => ({ ...o, [k]: x })); if (errs[k]) setErrs((e) => { const n = { ...e }; delete n[k]; return n; }); };
  const product = v.kind !== "SERVICE";

  const save = (again: boolean) => start(async () => {
    setMsg("");
    const r = await quickSaveItem(v, id);
    if (!r.ok) {
      setMsg(r.message); setErrs(r.errors ?? {});
      const first = TABS.find(([, , f]) => f.some((k) => r.errors?.[k])); if (first) setTab(first[0]);
      return;
    }
    onSaved(r.rec, again);
    if (again) { setV(fresh()); setErrs({}); setTab("basic"); }
  });

  // Called as a function (not <F/>) so inputs keep focus while typing.
  const F = (k: string, label: string, body?: ReactNode, o: { req?: boolean; full?: boolean } = {}) => (
    <div key={k} className={o.full ? "full" : undefined}>
      <label>{label}{o.req && <span style={{ color: "var(--red)" }}> *</span>}</label>
      {body ?? <input className={`input ${errs[k] ? "bad" : ""}`} style={{ width: "100%" }} value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)} />}
      {errs[k] && <div className="ferr">{errs[k]}</div>}
    </div>
  );
  const sel = (k: string, opts: (string | string[])[], blank?: string) => (
    <select className={`select ${errs[k] ? "bad" : ""}`} style={{ width: "100%" }} value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)}>
      {blank !== undefined && <option value="">{blank}</option>}
      {opts.map((o) => { const [a, b] = Array.isArray(o) ? o : [o, o]; return <option key={a} value={a}>{b}</option>; })}
    </select>
  );
  const price = (k: string, side: string, ph: string) => (
    <div className="mb-join">
      <span className="sfx" style={{ borderLeft: "1px solid var(--line)", borderRight: 0, borderRadius: "7px 0 0 7px" }}>₹</span>
      <input className={`input ${errs[k] ? "bad" : ""}`} style={{ flex: 1, minWidth: 0 }} type="number" min={0} step="any" placeholder={ph} value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)} />
      <select className="select" style={{ width: 130 }} value={v[side]} onChange={(e) => set(side, e.target.value)}><option value="WITH">With Tax</option><option value="WITHOUT">Without Tax</option></select>
    </div>
  );

  return (
    <div className="ov" onClick={onClose}>
      <div className="mdl w" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
        <div className="mh" style={{ background: "var(--grey-50)", borderRadius: "10px 10px 0 0" }}><h3 style={{ margin: 0, flex: 1, fontSize: 20 }}>{id ? "Edit Item" : "Create New Item"}</h3><button type="button" className="btn sm" onClick={onClose} aria-label="Close">✕</button></div>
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
            {tab === "basic" && <>
              {F("kind", "Item Type", <div className="mb-pill">{[["PRODUCT", "Product"], ["SERVICE", "Service"]].map(([x, l]) => <label key={x} className={v.kind === x ? "on" : ""}>{l}<input type="radio" checked={v.kind === x} onChange={() => set("kind", x)} /></label>)}</div>, { req: true })}
              {F("category", "Category", sel("category", categories, "Search categories"))}
              {F("name", "Item Name", <input className={`input ${errs.name ? "bad" : ""}`} style={{ width: "100%" }} placeholder="ex: MDPE Pipe 90 mm" value={v.name ?? ""} onChange={(e) => set("name", e.target.value)} autoFocus />, { req: true })}
              <div />
              {F("salePrice", "Sales Price", price("salePrice", "saleTax", "ex: ₹200"))}
              {F("gstRate", "GST Tax Rate (%)", sel("gstRate", GST))}
              {F("unit", "Measuring Unit", sel("unit", units), { req: true })}
              {product && F("openingStock", "Opening Stock", id ? <div className="small muted" style={{ padding: "9px 0" }}>Change stock from Godown / Stock adjustment</div> : (
                <div className="mb-join"><input className={`input ${errs.openingStock ? "bad" : ""}`} style={{ flex: 1 }} type="number" min={0} step="any" placeholder={`ex: 150 ${v.unit}`} value={v.openingStock ?? ""} onChange={(e) => set("openingStock", e.target.value)} /><span className="sfx">{v.unit}</span></div>))}
            </>}
            {tab === "stock" && <>
              {F("code", "Item Code / Barcode", <input className={`input ${errs.code ? "bad" : ""}`} style={{ width: "100%" }} placeholder="auto (ITM-0001)" value={v.code ?? ""} onChange={(e) => set("code", e.target.value)} />)}
              {F("hsn", "HSN / SAC Code", <input className="input" style={{ width: "100%" }} placeholder="ex: 3917" value={v.hsn ?? ""} onChange={(e) => set("hsn", e.target.value)} />)}
              {F("defaultGodownId", "Godown", sel("defaultGodownId", godowns.map((g) => [g.id, g.name]), "— none —"))}
              {F("lowStockAlert", "Low Stock Warning", <div className="mb-join"><input className="input" style={{ flex: 1 }} type="number" min={0} value={v.lowStockAlert ?? ""} onChange={(e) => set("lowStockAlert", e.target.value)} placeholder="ex: 10" /><span className="sfx">{v.unit}</span></div>)}
              {product && !id && <div className="full small muted">Opening stock goes into the godown selected here (or the first godown).</div>}
            </>}
            {tab === "pricing" && <>
              {F("salePrice", "Sales Price", price("salePrice", "saleTax", "ex: ₹200"))}
              {F("purchasePrice", "Purchase Price", price("purchasePrice", "purchaseTax", "ex: ₹150"))}
              {F("mrp", "MRP", <input className="input" style={{ width: "100%" }} type="number" min={0} step="any" value={v.mrp ?? ""} onChange={(e) => set("mrp", e.target.value)} />)}
              {F("gstRate", "GST Tax Rate (%)", sel("gstRate", GST))}
              <div className="full small muted">&quot;With Tax&quot; prices are saved without GST (price ÷ (1 + GST%)), so invoices add tax correctly.</div>
            </>}
            {tab === "other" && F("description", "Item Description", <textarea className="input" rows={5} style={{ width: "100%" }} value={v.description ?? ""} onChange={(e) => set("description", e.target.value)} placeholder="Size, make, specification…" />, { full: true })}
          </div>
        </div>
        <div className="mf"><button type="button" className="btn" onClick={onClose} style={{ marginRight: "auto" }}>Cancel</button>
          {!id && <button type="button" className="btn" disabled={busy} onClick={() => save(true)}>Save &amp; New</button>}
          <button type="button" className="btn p" disabled={busy} onClick={() => save(false)}>{busy ? "Saving…" : "Save Item"}</button></div>
      </div>
    </div>
  );
}
