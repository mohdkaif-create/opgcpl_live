"use client";
import { useMemo, useState, useTransition } from "react";
import { invoiceTotals } from "@/lib/calc";
import { saveDocument } from "../actions";

type Item = { id: string; name: string; unit: string; price: number; gst: number; stock: number; stockBy: Record<string, number>; kind: string; category: string | null };
const f2 = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export default function Pos({ items, customers, banks, godowns, bizState, defaultCustomer }: { items: Item[]; customers: { id: string; name: string; state: string | null }[]; banks: { id: string; name: string; type: string }[]; godowns: { id: string; name: string }[]; bizState: string; defaultCustomer?: string }) {
  const [q, setQ] = useState(""); const [cart, setCart] = useState<{ id: string; qty: number }[]>([]);
  const [cust, setCust] = useState(defaultCustomer ?? ""); const [godown, setGodown] = useState(godowns[0]?.id ?? "");
  const [mode, setMode] = useState("Cash"); const [bank, setBank] = useState(banks.find((b) => b.type === "CASH")?.id ?? "");
  const [err, setErr] = useState(""); const [pending, start] = useTransition();
  const shown = items.filter((i) => !q || i.name.toLowerCase().includes(q.toLowerCase())).slice(0, 40);
  const lines = cart.map((c) => { const it = items.find((i) => i.id === c.id)!; return { itemId: it.id, qty: c.qty, rate: it.price, discountPct: 0, taxRate: it.gst }; });
  const party = customers.find((c) => c.id === cust);
  const t = useMemo(() => invoiceTotals({ lines, interState: !!party?.state && party.state !== bizState, roundOff: true }), [lines, party, bizState]);
  const add = (id: string, d = 1) => setCart((c) => { const x = c.find((y) => y.id === id); const next = x ? c.map((y) => (y.id === id ? { ...y, qty: y.qty + d } : y)) : [...c, { id, qty: d }]; return next.filter((y) => y.qty > 0); });
  const pay = () => {
    setErr("");
    if (!cust) return setErr("Select customer"); if (!cart.length) return setErr("Cart is empty");
    for (const c of cart) { const it = items.find((i) => i.id === c.id)!; const g = it.stockBy[godown] ?? 0; if (it.kind === "PRODUCT" && c.qty > g) return setErr(`Only ${g} ${it.unit} of ${it.name} in this godown`); }
    start(async () => { const r = await saveDocument({ type: "SALE", partyId: cust, date: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), godownId: godown, lines, roundOff: true, notes: "POS sale", paid: { amount: t.total, mode, bankAccountId: bank } }); if (r && "error" in r) setErr(r.error); });
  };
  return (
    <div className="grid g21">
      <div className="card"><div className="cb"><input className="input" style={{ width: "100%" }} placeholder="Search or scan item…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></div>
        <div className="cb" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))", gap: 10, paddingTop: 0 }}>
          {shown.map((i) => <button key={i.id} type="button" className="card cb" style={{ textAlign: "left", cursor: "pointer", opacity: i.kind === "PRODUCT" && (i.stockBy[godown] ?? 0) <= 0 ? 0.5 : 1 }} onClick={() => add(i.id)}><b style={{ fontSize: 13 }}>{i.name}</b><div className="small muted">{i.category}</div><div style={{ marginTop: 6 }}>₹{f2(i.price)}</div><div className="small muted">{i.kind === "PRODUCT" ? `${i.stockBy[godown] ?? 0} ${i.unit} here` : "service"}</div></button>)}
        </div></div>
      <div className="card"><div className="ch"><h3>Bill</h3><div className="grow" /><button className="btn sm" type="button" onClick={() => setCart([])}>Clear</button></div><div className="cb">
        {err && <div className="note er">{err}</div>}
        <div className="form c2" style={{ marginBottom: 10 }}><div className="f"><label>Customer</label><select className="select" value={cust} onChange={(e) => setCust(e.target.value)}><option value="">Select…</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div><div className="f"><label>Godown</label><select className="select" value={godown} onChange={(e) => setGodown(e.target.value)}>{godowns.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></div></div>
        <table className="t"><tbody>{cart.map((c) => { const it = items.find((i) => i.id === c.id)!; return <tr key={c.id}><td>{it.name}<div className="small muted">₹{f2(it.price)} + {it.gst}%</div></td><td className="nw"><button type="button" className="btn sm" onClick={() => add(c.id, -1)}>−</button> {c.qty} <button type="button" className="btn sm" onClick={() => add(c.id)}>+</button></td><td className="num">{f2(c.qty * it.price * (1 + it.gst / 100))}</td></tr>; })}{!cart.length && <tr><td className="muted">Tap items to add</td></tr>}</tbody></table>
        <table className="t" style={{ marginTop: 10 }}><tbody><tr><td>Taxable</td><td className="num">{f2(t.taxable)}</td></tr><tr><td>GST</td><td className="num">{f2(t.tax)}</td></tr><tr><td>Round off</td><td className="num">{f2(t.roundOff)}</td></tr><tr><td><b>Total</b></td><td className="num"><b style={{ fontSize: 18 }}>₹{f2(t.total)}</b></td></tr></tbody></table>
        <div className="form c2" style={{ marginTop: 10 }}><div className="f"><label>Mode</label><select className="select" value={mode} onChange={(e) => setMode(e.target.value)}>{["Cash", "UPI", "Card"].map((m) => <option key={m}>{m}</option>)}</select></div><div className="f"><label>Account</label><select className="select" value={bank} onChange={(e) => setBank(e.target.value)}>{banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div></div>
        <button className="btn p" style={{ width: "100%", justifyContent: "center", marginTop: 12 }} disabled={pending} onClick={pay}>{pending ? "Saving…" : `Collect ₹${f2(t.total)} & print`}</button>
      </div></div>
    </div>
  );
}
