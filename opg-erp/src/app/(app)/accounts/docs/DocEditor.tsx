"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { invoiceTotals } from "@/lib/calc";
import PartyDialog from "@/components/mbb/PartyDialog";
import ItemDialog from "@/components/mbb/ItemDialog";
import { saveDocument } from "../actions";

type Party = { id: string; name: string; state: string | null; gstin: string | null; creditDays: number; balance: number; phone?: string | null; billingAddress?: string | null };
type Item = { id: string; name: string; unit: string; hsn: string | null; gst: number; sale: number; purchase: number; stock: number; stockBy: Record<string, number>; kind: string };
type Line = { itemId: string; qty: number; rate: number; discountPct: number; taxRate: number; details?: string | null };
export type EditorProps = {
  type: string; title: string; sale: boolean; pays: boolean; stockOut: boolean; parties: Party[]; items: Item[]; godowns: { id: string; name: string }[]; schemes: { id: string; name: string }[];
  banks: { id: string; name: string; type: string }[]; bizState: string; terms: string; listHref?: string;
  partyCats?: string[]; itemCats?: string[]; units?: string[];
  init?: { partyId?: string; lines?: Line[]; schemeId?: string | null; godownId?: string | null; notes?: string | null; reference?: string | null; convertedFromId?: string; charges?: number; discount?: number };
};
const f2 = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const plus = (d: string, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const nice = (d: string) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "");

/** Searchable drop-down used for both "+ Add Party" and "+ Add Item" (My Bill Book style). */
function Picker<T extends { id: string; name: string }>({ list, addLabel, onAdd, onPick, onClose, right, placeholder }: {
  list: T[]; addLabel: string; onAdd: () => void; onPick: (x: T) => void; onClose: () => void; right: (x: T) => React.ReactNode; placeholder: string;
}) {
  const [q, setQ] = useState(""); const [hi, setHi] = useState(0); const box = useRef<HTMLDivElement>(null);
  const shown = list.filter((x) => x.name.toLowerCase().includes(q.toLowerCase())).slice(0, 60);
  useEffect(() => { const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); }; document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h); }, [onClose]);
  return (
    <div ref={box} style={{ position: "relative" }}>
      <input className="input" autoFocus style={{ width: "100%" }} placeholder={placeholder} value={q} onChange={(e) => { setQ(e.target.value); setHi(0); }}
        onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, shown.length - 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); } else if (e.key === "Enter") { e.preventDefault(); if (shown[hi]) onPick(shown[hi]); } else if (e.key === "Escape") onClose(); }} />
      <div className="mb-pop">
        <div className="add" onMouseDown={(e) => { e.preventDefault(); onAdd(); }}>{addLabel}</div>
        {shown.map((x, i) => <div key={x.id} className={`o ${i === hi ? "hi" : ""}`} onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); onPick(x); }}><span>{x.name}</span><span className="small muted" style={{ whiteSpace: "nowrap" }}>{right(x)}</span></div>)}
        {!shown.length && <div className="o muted">No match — use “{addLabel.replace("+ ", "")}”</div>}
      </div>
    </div>
  );
}

export default function DocEditor(p: EditorProps) {
  const [parties, setParties] = useState<Party[]>(p.parties);
  const [items, setItems] = useState<Item[]>(p.items);
  const [partyId, setPartyId] = useState(p.init?.partyId ?? ""); const party = parties.find((x) => x.id === partyId);
  const [date, setDate] = useState(today());
  const [dueOn, setDueOn] = useState(!!party && party.creditDays > 0); const [dueDate, setDueDate] = useState(plus(today(), party?.creditDays ?? 30));
  const [number, setNumber] = useState(""); const [schemeId, setSchemeId] = useState(p.init?.schemeId ?? ""); const [godownId, setGodownId] = useState(p.init?.godownId ?? p.godowns[0]?.id ?? "");
  const [lines, setLines] = useState<Line[]>(p.init?.lines?.filter((l) => l.itemId) ?? []);
  const [charges, setCharges] = useState(p.init?.charges ?? 0); const [chargesLabel, setChargesLabel] = useState("Transport"); const [discount, setDiscount] = useState(p.init?.discount ?? 0);
  const [showCharges, setShowCharges] = useState(!!p.init?.charges); const [showDisc, setShowDisc] = useState(!!p.init?.discount);
  const [tds, setTds] = useState(false); const [tcs, setTcs] = useState(false); const [roundOff, setRoundOff] = useState(true);
  const [notes, setNotes] = useState(p.init?.notes ?? ""); const [terms, setTerms] = useState(p.terms); const [reference, setReference] = useState(p.init?.reference ?? "");
  const [showNotes, setShowNotes] = useState(!!p.init?.notes); const [showTerms, setShowTerms] = useState(!!p.terms);
  const [eway, setEway] = useState(""); const [vehicle, setVehicle] = useState(""); const [showTransport, setShowTransport] = useState(false);
  const [paidAmt, setPaidAmt] = useState(""); const [fullPaid, setFullPaid] = useState(false); const [mode, setMode] = useState("Cash"); const [bankId, setBankId] = useState(p.banks.find((b) => b.type === "CASH")?.id ?? p.banks[0]?.id ?? "");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [pickParty, setPickParty] = useState(false); const [pickItem, setPickItem] = useState(false);
  const [newParty, setNewParty] = useState(false); const [newItem, setNewItem] = useState(false);
  const [err, setErr] = useState(""); const [ok, setOk] = useState(""); const [pending, start] = useTransition();
  const inter = !!party?.state && party.state !== p.bizState;
  const t = useMemo(() => invoiceTotals({ lines, interState: inter, charges: showCharges ? charges : 0, discount: showDisc ? discount : 0, tdsPct: tds ? 2 : 0, tcsPct: tcs ? 0.1 : 0, roundOff }), [lines, inter, charges, discount, showCharges, showDisc, tds, tcs, roundOff]);
  const due = Math.max(0, t.total - t.tds);
  const paid = fullPaid ? due : Math.min(Number(paidAmt) || 0, due);
  const setLine = (i: number, patch: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  // Line order: drag the ⋮⋮ handle, or use ▲ ▼ (works on phones, where drag-and-drop does not).
  const [drag, setDrag] = useState<number | null>(null); const [over, setOver] = useState<number | null>(null); const [grab, setGrab] = useState<number | null>(null);
  const move = (from: number, to: number) => { if (from === to || to < 0 || to >= lines.length) return; const next = [...lines]; const [x] = next.splice(from, 1); next.splice(to, 0, x); setLines(next); };
  const addItem = (it: Item) => { setLines((ls) => [...ls, { itemId: it.id, qty: 1, rate: p.sale ? it.sale : it.purchase, discountPct: 0, taxRate: it.gst, details: "" }]); setPickItem(false); };
  const choose = (pp: Party) => { setPartyId(pp.id); setPickParty(false); if (pp.creditDays > 0) { setDueOn(true); setDueDate(plus(date, pp.creditDays)); } };
  const discAmt = (l: Line) => (l.qty * l.rate * l.discountPct) / 100;
  const sub = lines.reduce((a, l, i) => ({ disc: a.disc + discAmt(l), tax: a.tax + (t.lines[i]?.tax ?? 0), amt: a.amt + (t.lines[i]?.amount ?? 0) }), { disc: 0, tax: 0, amt: 0 });

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName ?? "");
      if (e.shiftKey && e.key.toLowerCase() === "m" && !typing) { e.preventDefault(); setView("edit"); setPickItem(true); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); document.getElementById("mb-save")?.click(); }
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, []);

  const reset = () => { setPartyId(""); setLines([]); setNumber(""); setReference(""); setNotes(""); setShowNotes(false); setCharges(0); setShowCharges(false); setDiscount(0); setShowDisc(false); setPaidAmt(""); setFullPaid(false); setEway(""); setVehicle(""); setDueOn(false); setTds(false); setTcs(false); setView("edit"); };
  const submit = (again: boolean) => {
    setErr(""); setOk("");
    if (!partyId) return setErr(`Add the party — ${p.sale ? "Bill To" : "Bill From"}`);
    if (!lines.length) return setErr("Add at least one item");
    if (p.stockOut) { for (const l of lines) { const it = items.find((x) => x.id === l.itemId)!; const g = it.stockBy[godownId] ?? 0; if (it.kind === "PRODUCT" && l.qty > g) return setErr(`Only ${g} ${it.unit} of ${it.name} in the selected godown`); } }
    if (paid > 0 && !bankId) return setErr("Select the account for the amount received / paid");
    start(async () => {
      const r = await saveDocument({ type: p.type, partyId, date, dueDate: p.pays && dueOn ? dueDate : undefined, number: number || undefined, schemeId: schemeId || null, godownId, reference, ewayBillNo: eway, vehicleNo: vehicle, notes: showNotes ? notes : "", terms: showTerms ? terms : "", charges: showCharges ? charges : 0, chargesLabel, discount: showDisc ? discount : 0, tds, tcs, roundOff, lines, paid: p.pays && paid > 0 ? { amount: paid, mode, bankAccountId: bankId } : null, convertedFromId: p.init?.convertedFromId }, again ? { stay: true } : undefined);
      if (r && "error" in r) return setErr(r.error);
      if (r && "ok" in r) { reset(); setOk(`${p.title} ${r.number} saved — start the next one`); window.scrollTo({ top: 0 }); }
    });
  };
  const word = p.sale ? "Received" : "Paid";

  return (
    <div>
      <div className="mb-bar">
        <button type="button" className="btn" onClick={() => history.back()}>← Exit</button>
        <h2>Create {p.title}</h2>
        <div className="mb-seg"><button type="button" className={view === "edit" ? "on" : ""} onClick={() => setView("edit")}>✎ Edit Mode</button><button type="button" className={view === "preview" ? "on" : ""} onClick={() => setView("preview")}>👁 Preview Mode</button></div>
        <button type="button" className="btn" disabled={pending} onClick={() => submit(true)}>Save &amp; New</button>
        <button type="button" id="mb-save" className="btn p" disabled={pending} onClick={() => submit(false)}>{pending ? "Saving…" : "Save"}</button>
      </div>
      {err && <div className="note er" style={{ marginBottom: 10 }}>{err}</div>}
      {ok && <div className="note ok" style={{ marginBottom: 10 }}>{ok}</div>}

      {view === "preview" ? <Preview {...{ p, party, items, lines, t, inter, date, dueDate: p.pays && dueOn ? dueDate : "", number, reference, notes: showNotes ? notes : "", terms: showTerms ? terms : "", chargesLabel, showCharges, showDisc, paid, word }} /> : (
      <div className="mb-doc">
        <div className="mb-top">
          <div>
            <div className="mb-cap">{p.sale ? "Bill To" : "Bill From"}</div>
            {party ? (
              <div style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "10px 14px", maxWidth: 420 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><b style={{ fontSize: 15 }}>{party.name}</b><button type="button" className="mb-link small" onClick={() => { setPartyId(""); setPickParty(true); }}>Change Party</button></div>
                {party.billingAddress && <div className="small">{party.billingAddress}</div>}
                <div className="small muted">{[party.phone && `Phone: ${party.phone}`, party.gstin ? `GSTIN: ${party.gstin}` : "Unregistered", party.state && `State: ${party.state}`].filter(Boolean).join(" · ")}</div>
                <div className="small" style={{ marginTop: 4, color: party.balance > 0 ? "var(--green)" : party.balance < 0 ? "var(--red)" : "var(--muted)" }}>Balance: {party.balance >= 0 ? `₹${f2(party.balance)} to collect` : `₹${f2(-party.balance)} to pay`} · {inter ? "IGST (inter-state)" : "CGST + SGST"}</div>
              </div>
            ) : pickParty ? (
              <div style={{ maxWidth: 420 }}><Picker list={parties} placeholder="Search party by name…" addLabel="+ Create Party" onAdd={() => { setPickParty(false); setNewParty(true); }} onPick={choose} onClose={() => setPickParty(false)}
                right={(x) => (x.balance ? <span style={{ color: x.balance > 0 ? "var(--green)" : "var(--red)" }}>₹{f2(Math.abs(x.balance))}</span> : x.phone ?? "")} /></div>
            ) : (
              <button type="button" className="mb-dash" style={{ maxWidth: 260, height: 150 }} onClick={() => setPickParty(true)}>+ Add Party</button>
            )}
          </div>
          <div>
            <div className="mb-cap">{p.title} Details</div>
            <div className="form c2" style={{ gap: 12 }}>
              <div className="f"><label>{p.title} No.</label><input className="input" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Auto (next number)" /></div>
              <div className="f"><label>{p.title} Date</label><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
            </div>
            {p.pays && (dueOn ? (
              <div className="form c2" style={{ gap: 12, marginTop: 10 }}>
                <div className="f"><label>Payment Terms</label><div className="mb-join"><input className="input" style={{ flex: 1, minWidth: 0 }} type="number" min={0} value={Math.max(0, Math.round((new Date(dueDate).getTime() - new Date(date).getTime()) / 864e5))} onChange={(e) => setDueDate(plus(date, Number(e.target.value)))} /><span className="sfx">days</span></div></div>
                <div className="f"><label>Due Date <button type="button" className="mb-link small" style={{ color: "var(--red)", fontWeight: 400 }} onClick={() => setDueOn(false)}>✕</button></label><input className="input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
              </div>
            ) : <button type="button" className="mb-dash" style={{ marginTop: 10 }} onClick={() => setDueOn(true)}>+ Add Due Date</button>)}
            <div className="form c2" style={{ gap: 12, marginTop: 10 }}>
              <div className="f"><label>{p.sale ? "PO / Reference No." : "Original Invoice / Ref No."}</label><input className="input" value={reference ?? ""} onChange={(e) => setReference(e.target.value)} /></div>
              <div className="f"><label>Godown</label><select className="select" value={godownId} onChange={(e) => setGodownId(e.target.value)}>{p.godowns.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></div>
              <div className="f" style={{ gridColumn: "1 / -1" }}><label>Scheme / Project</label><select className="select" value={schemeId ?? ""} onChange={(e) => setSchemeId(e.target.value)}><option value="">— none —</option>{p.schemes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            </div>
            {p.sale && (showTransport ? (
              <div className="form c2" style={{ gap: 12, marginTop: 10 }}><div className="f"><label>E-way Bill No.</label><input className="input" value={eway} onChange={(e) => setEway(e.target.value)} /></div><div className="f"><label>Vehicle No.</label><input className="input" value={vehicle} onChange={(e) => setVehicle(e.target.value)} /></div></div>
            ) : <button type="button" className="mb-link small" style={{ marginTop: 10 }} onClick={() => setShowTransport(true)}>+ Add E-way Bill / Vehicle No.</button>)}
          </div>
        </div>

        <div className="tw"><table className="t inv">
          <thead><tr><th style={{ width: 70 }}>No</th><th style={{ minWidth: 260 }}>Items</th><th>HSN</th><th className="num">Qty</th><th className="num">Price/Item (₹)</th><th className="num">Discount</th><th className="num">Tax</th><th className="num">Amount (₹)</th><th></th></tr></thead>
          <tbody>
            {lines.map((l, i) => { const it = items.find((x) => x.id === l.itemId); const c = t.lines[i]; return (
              <tr key={`${l.itemId}-${i}`} draggable={grab === i}
                onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = "move"; }}
                onDragOver={(e) => { if (drag === null) return; e.preventDefault(); setOver(i); }}
                onDrop={(e) => { e.preventDefault(); if (drag !== null) move(drag, i); setDrag(null); setOver(null); setGrab(null); }}
                onDragEnd={() => { setDrag(null); setOver(null); setGrab(null); }}
                style={{ opacity: drag === i ? 0.45 : 1, boxShadow: over === i && drag !== null && drag !== i ? "inset 0 3px 0 var(--blue)" : undefined, verticalAlign: "top" }}>
                <td style={{ whiteSpace: "nowrap" }}>
                  <span title="Drag to reorder" onMouseDown={() => setGrab(i)} onMouseUp={() => setGrab(null)} style={{ cursor: "grab", userSelect: "none", padding: "0 4px", color: "var(--muted)" }}>⋮⋮</span>{i + 1}
                  <div style={{ display: "flex", gap: 2, marginTop: 4 }}>
                    <button type="button" className="btn sm" style={{ padding: "0 5px" }} disabled={i === 0} onClick={() => move(i, i - 1)} aria-label="Move up">▲</button>
                    <button type="button" className="btn sm" style={{ padding: "0 5px" }} disabled={i === lines.length - 1} onClick={() => move(i, i + 1)} aria-label="Move down">▼</button>
                  </div>
                </td>
                <td><b>{it?.name}</b>{it?.kind === "PRODUCT" && <span className="small muted"> · {it.stockBy[godownId] ?? 0} {it.unit} in godown</span>}
                  <textarea className="input" rows={1} style={{ width: "100%", marginTop: 6, minHeight: 34, resize: "vertical", fontSize: 13 }} placeholder="Enter description (optional) — size, make, spec" value={l.details ?? ""} onChange={(e) => setLine(i, { details: e.target.value })} /></td>
                <td className="small">{it?.hsn}</td>
                <td><div className="mb-join" style={{ justifyContent: "flex-end" }}><input className="input num" style={{ width: 80 }} type="number" min={0} step="any" value={l.qty} onChange={(e) => setLine(i, { qty: Number(e.target.value) })} /><span className="sfx small">{it?.unit}</span></div></td>
                <td className="num"><input className="input num" style={{ width: 110 }} type="number" min={0} step="any" value={l.rate} onChange={(e) => setLine(i, { rate: Number(e.target.value) })} /></td>
                <td className="num"><div className="mb-join" style={{ justifyContent: "flex-end" }}><input className="input num" style={{ width: 60 }} type="number" min={0} max={100} value={l.discountPct} onChange={(e) => setLine(i, { discountPct: Number(e.target.value) })} /><span className="sfx small">%</span></div><div className="small muted">₹{f2(discAmt(l))}</div></td>
                <td className="num"><select className="select" value={l.taxRate} onChange={(e) => setLine(i, { taxRate: Number(e.target.value) })}>{[0, 0.25, 3, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r === 0 ? "None" : `GST ${r}%`}</option>)}</select><div className="small muted">₹{f2(c?.tax ?? 0)}</div></td>
                <td className="num"><b>{f2(c?.amount ?? 0)}</b></td>
                <td><button type="button" className="btn sm d" title="Remove" onClick={() => setLines(lines.filter((_, j) => j !== i))}>🗑</button></td>
              </tr>); })}
            <tr><td colSpan={9} style={{ padding: 10 }}>
              {pickItem ? <Picker list={items} placeholder="Search item by name…  (↑ ↓ Enter)" addLabel="+ Create New Item" onAdd={() => { setPickItem(false); setNewItem(true); }} onPick={addItem} onClose={() => setPickItem(false)}
                right={(x) => <>{x.kind === "PRODUCT" ? `${x.stockBy[godownId] ?? 0} ${x.unit} · ` : ""}₹{f2(p.sale ? x.sale : x.purchase)}</>} />
                : <button type="button" className="mb-dash" title="Shift + M" onClick={() => setPickItem(true)}>+ Add Item <span className="small muted">(Shift + M)</span></button>}
            </td></tr>
            <tr className="mb-sub"><td colSpan={5} className="num">Subtotal</td><td className="num">₹{f2(sub.disc)}</td><td className="num">₹{f2(sub.tax)}</td><td className="num">₹{f2(sub.amt)}</td><td /></tr>
          </tbody>
        </table></div>

        <div className="mb-bottom">
          <div>
            <div className="mb-row" style={{ display: "block" }}>{showNotes ? <><div style={{ display: "flex", justifyContent: "space-between" }}><b>Notes</b><button type="button" className="mb-link small" style={{ color: "var(--red)" }} onClick={() => setShowNotes(false)}>Remove</button></div><textarea className="input" rows={3} style={{ width: "100%", marginTop: 6 }} value={notes ?? ""} onChange={(e) => setNotes(e.target.value)} placeholder="Enter your notes" /></> : <button type="button" className="mb-link" onClick={() => setShowNotes(true)}>🗒 Add Notes</button>}</div>
            <div className="mb-row" style={{ display: "block" }}>{showTerms ? <><div style={{ display: "flex", justifyContent: "space-between" }}><b>Terms and Conditions</b><button type="button" className="mb-link small" style={{ color: "var(--red)" }} onClick={() => setShowTerms(false)}>Remove</button></div><textarea className="input" rows={4} style={{ width: "100%", marginTop: 6 }} value={terms} onChange={(e) => setTerms(e.target.value)} /></> : <button type="button" className="mb-link" onClick={() => setShowTerms(true)}>📄 Add Terms &amp; Conditions</button>}</div>
            {p.pays && <div className="mb-row small muted" style={{ borderBottom: 0 }}>Saving posts to the ledger, updates stock and the party balance.</div>}
          </div>
          <div>
            <div className="mb-row">{showCharges ? <><span style={{ display: "flex", gap: 6, alignItems: "center" }}><input className="input" style={{ width: 130 }} value={chargesLabel} onChange={(e) => setChargesLabel(e.target.value)} /> charges <button type="button" className="mb-link small" style={{ color: "var(--red)" }} onClick={() => setShowCharges(false)}>✕</button></span><input className="input num" style={{ width: 120 }} type="number" min={0} value={charges} onChange={(e) => setCharges(Number(e.target.value))} /></> : <button type="button" className="mb-link" onClick={() => setShowCharges(true)}>⊕ Add Additional Charges</button>}</div>
            <div className="mb-row"><b>Taxable Amount</b><span>₹{f2(t.taxable)}</span></div>
            {inter ? <div className="mb-row"><span>IGST</span><span>₹{f2(t.igst)}</span></div> : <><div className="mb-row"><span>CGST</span><span>₹{f2(t.cgst)}</span></div><div className="mb-row"><span>SGST</span><span>₹{f2(t.sgst)}</span></div></>}
            <div className="mb-row">{showDisc ? <><span>Discount on total <button type="button" className="mb-link small" style={{ color: "var(--red)" }} onClick={() => setShowDisc(false)}>✕</button></span><span>− <input className="input num" style={{ width: 110 }} type="number" min={0} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} /></span></> : <button type="button" className="mb-link" onClick={() => setShowDisc(true)}>% Add Discount</button>}</div>
            <div className="mb-row"><label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={tcs} onChange={(e) => setTcs(e.target.checked)} /> Apply TCS @0.1%</label><span>₹{f2(t.tcs)}</span></div>
            <div className="mb-row"><label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={roundOff} onChange={(e) => setRoundOff(e.target.checked)} /> Auto Round Off</label><span>{t.roundOff >= 0 ? "+" : "−"} ₹{f2(Math.abs(t.roundOff))}</span></div>
            <div className="mb-row"><b style={{ fontSize: 18 }}>Total Amount:</b><b style={{ fontSize: 20 }}>₹{f2(t.total)}</b></div>
            <div className="mb-row"><label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={tds} onChange={(e) => setTds(e.target.checked)} /> TDS @2% {p.sale ? "deducted by customer" : "deducted by us"}</label><span>{t.tds ? `− ₹${f2(t.tds)}` : "—"}</span></div>
            {p.pays && <>
              <div className="mb-row" style={{ justifyContent: "flex-end" }}><label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={fullPaid} onChange={(e) => setFullPaid(e.target.checked)} /> Mark as fully {word.toLowerCase()}</label></div>
              <div className="mb-row"><span>Amount {word}</span><div className="mb-join"><span className="sfx" style={{ borderLeft: "1px solid var(--line)", borderRight: 0, borderRadius: "7px 0 0 7px" }}>₹</span><input className="input num" style={{ width: 150 }} type="number" min={0} placeholder="Enter payment amount" value={fullPaid ? String(due) : paidAmt} disabled={fullPaid} onChange={(e) => setPaidAmt(e.target.value)} /></div></div>
              {paid > 0 && <div className="mb-row" style={{ gap: 8 }}><select className="select" value={mode} onChange={(e) => setMode(e.target.value)}>{["Cash", "UPI", "Bank transfer", "Cheque", "Card"].map((m) => <option key={m}>{m}</option>)}</select><select className="select" style={{ flex: 1 }} value={bankId} onChange={(e) => setBankId(e.target.value)}>{p.banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>}
              <div className="mb-row" style={{ borderBottom: 0 }}><b style={{ color: "var(--green)" }}>Balance Amount</b><b style={{ color: "var(--green)" }}>₹{f2(due - paid)}</b></div>
            </>}
          </div>
        </div>
      </div>)}

      {newParty && <PartyDialog type={p.sale ? "CUSTOMER" : "SUPPLIER"} lockType categories={p.partyCats ?? []} onClose={() => setNewParty(false)}
        onSaved={(x, again) => { const pp: Party = { ...x, balance: x.balance }; setParties((ps) => [...ps, pp].sort((a, b) => a.name.localeCompare(b.name))); if (!again) { setNewParty(false); choose(pp); } }} />}
      {newItem && <ItemDialog categories={p.itemCats ?? []} units={p.units ?? ["PCS"]} godowns={p.godowns} init={{ defaultGodownId: godownId }} onClose={() => setNewItem(false)}
        onSaved={(x, again) => { setItems((is) => [...is, x].sort((a, b) => a.name.localeCompare(b.name))); if (!again) { setNewItem(false); addItem(x); } }} />}
    </div>
  );
}

/** Read-only look of the document before saving (Preview Mode). */
function Preview({ p, party, items, lines, t, inter, date, dueDate, number, reference, notes, terms, chargesLabel, showCharges, showDisc, paid, word }: {
  p: EditorProps; party?: Party; items: Item[]; lines: Line[]; t: ReturnType<typeof invoiceTotals>; inter: boolean; date: string; dueDate: string; number: string; reference: string | null;
  notes: string | null; terms: string; chargesLabel: string; showCharges: boolean; showDisc: boolean; paid: number; word: string;
}) {
  return (
    <div className="mb-doc" style={{ padding: 28, maxWidth: 960, margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "2px solid var(--ink)", paddingBottom: 10 }}>
        <h2 style={{ margin: 0 }}>{p.title.toUpperCase()}</h2>
        <div className="small" style={{ textAlign: "right" }}>{p.title} No.: <b>{number || "(auto)"}</b><br />Date: <b>{nice(date)}</b>{dueDate && <><br />Due: <b>{nice(dueDate)}</b></>}{reference && <><br />Ref: {reference}</>}</div>
      </div>
      <div style={{ margin: "14px 0" }}><div className="small muted">{p.sale ? "BILL TO" : "BILL FROM"}</div>{party ? <><b>{party.name}</b><div className="small">{party.billingAddress}</div><div className="small">{party.gstin ? `GSTIN: ${party.gstin}` : ""} {party.state ? `· ${party.state}` : ""}</div></> : <span className="muted">No party selected</span>}</div>
      <table className="t"><thead><tr><th>No</th><th>Items</th><th>HSN</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Disc</th><th className="num">Tax</th><th className="num">Amount</th></tr></thead>
        <tbody>{lines.map((l, i) => { const it = items.find((x) => x.id === l.itemId); return <tr key={i} style={{ verticalAlign: "top" }}><td>{i + 1}</td><td><b>{it?.name}</b>{l.details && <div className="small muted" style={{ whiteSpace: "pre-wrap" }}>{l.details}</div>}</td><td className="small">{it?.hsn}</td><td className="num">{l.qty} {it?.unit}</td><td className="num">{f2(l.rate)}</td><td className="num">{l.discountPct ? `${l.discountPct}%` : ""}</td><td className="num">{f2(t.lines[i]?.tax ?? 0)}<div className="small muted">{l.taxRate}%</div></td><td className="num">{f2(t.lines[i]?.amount ?? 0)}</td></tr>; })}
          {!lines.length && <tr><td colSpan={8} className="muted">No items yet</td></tr>}</tbody></table>
      <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 20, marginTop: 14 }}>
        <div className="small">{notes && <><b>Notes</b><div style={{ whiteSpace: "pre-wrap" }}>{notes}</div></>}{terms && <><b>Terms &amp; Conditions</b><div style={{ whiteSpace: "pre-wrap" }}>{terms}</div></>}</div>
        <table className="t"><tbody>
          <tr><td>Taxable amount</td><td className="num">₹{f2(t.taxable)}</td></tr>
          {showCharges && t.charges > 0 && <tr><td>{chargesLabel} charges</td><td className="num">₹{f2(t.charges)}</td></tr>}
          {inter ? <tr><td>IGST</td><td className="num">₹{f2(t.igst)}</td></tr> : <><tr><td>CGST</td><td className="num">₹{f2(t.cgst)}</td></tr><tr><td>SGST</td><td className="num">₹{f2(t.sgst)}</td></tr></>}
          {showDisc && t.discount > 0 && <tr><td>Discount</td><td className="num">− ₹{f2(t.discount)}</td></tr>}
          {t.tcs > 0 && <tr><td>TCS</td><td className="num">₹{f2(t.tcs)}</td></tr>}
          {t.roundOff !== 0 && <tr><td>Round off</td><td className="num">₹{f2(t.roundOff)}</td></tr>}
          <tr><td><b>Total</b></td><td className="num"><b>₹{f2(t.total)}</b></td></tr>
          {t.tds > 0 && <tr><td>TDS</td><td className="num">− ₹{f2(t.tds)}</td></tr>}
          {p.pays && <><tr><td>{word}</td><td className="num">₹{f2(paid)}</td></tr><tr><td><b>Balance</b></td><td className="num"><b>₹{f2(Math.max(0, t.total - t.tds - paid))}</b></td></tr></>}
        </tbody></table>
      </div>
    </div>
  );
}
