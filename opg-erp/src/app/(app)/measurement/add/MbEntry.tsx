"use client";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { dimsForUnit, mbQuantity } from "@/lib/calc";
import { ActionForm, Field, GpsField, Sec, Submit } from "@/components/forms";
import { saveMbBulk, saveMbSingle, type BulkRow, type BulkResult } from "../actions";

type Boq = { id: string; schemeId: string; srNo: string; category: string; description: string; unit: string; qty: number; rate: number; exec: number };
type Pipe = { schemeId: string; pipeId: string; startNode: string; stopNode: string; length: number; material: string; zone: string };
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const emptyRow = (): BulkRow & { category: string } => ({ mbDate: today(), category: "", boqItemId: "", pipeId: "", startNode: "", stopNode: "", zone: "", length: null, width: null, depth: null, nos: null });

export type Po = { id: string; schemeId: string | null; label: string; lines: { name: string; rate: number; unit: string }[] };

export default function MbEntry({ schemes, boq, pipes, zones, contractors, pos, initialScheme, initialPo = "", initialContractor = "" }: { initialPo?: string; initialContractor?: string; pos: Po[]; schemes: { id: string; name: string; code: string }[]; boq: Boq[]; pipes: Pipe[]; zones: { schemeId: string; name: string }[]; contractors: string[]; initialScheme: string }) {
  const [scheme, setScheme] = useState(initialScheme);
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [contractor, setContractor] = useState(contractors.includes(initialContractor) ? initialContractor : contractors[0] ?? "");
  const sBoq = useMemo(() => boq.filter((b) => b.schemeId === scheme), [boq, scheme]);
  const cats = [...new Set(sBoq.map((b) => b.category))];
  const sPipes = pipes.filter((p) => p.schemeId === scheme);
  const sZones = zones.filter((z) => z.schemeId === scheme).map((z) => z.name);
  return (
    <>
      <div className="grid g21" style={{ marginBottom: 14, alignItems: "start" }}>
        <div className="card cb"><div className="form c3">
          <div className="f"><label>Scheme <span className="req">*</span></label><select className="select" value={scheme} onChange={(e) => setScheme(e.target.value)}><option value="">Select scheme…</option>{schemes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          <div className="f" style={{ textAlign: "center" }}><label>Entry mode</label><div className="pill-tabs"><button type="button" className={mode === "single" ? "on" : ""} onClick={() => setMode("single")}>Single entry</button><button type="button" className={mode === "bulk" ? "on" : ""} onClick={() => setMode("bulk")}>Bulk / Excel view</button></div></div>
          <div className="f"><label>Contractor (default)</label>{contractors.length
            ? <select className="select" value={contractor} onChange={(e) => setContractor(e.target.value)}>{contractors.map((c) => <option key={c}>{c}</option>)}</select>
            : <Link className="btn sm" href="/r/contractors/new">+ Add a contractor first</Link>}</div>
        </div></div>
        <div className="card"><div className="ch"><h3>Instructions</h3></div><div className="cb"><ol className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>Select the <b>scheme</b> first — categories, items and pipe IDs come only from that scheme&apos;s BOQ and design masters.</li>
          <li><b>Single entry</b> for one row with photo, or <b>Bulk / Excel view</b> to type or paste many rows (copy from Excel and press Ctrl+V in the grid).</li>
          <li>Quantity = product of the dimensions entered (L × W × D × N); leave unused dimensions blank.</li>
          <li>Rows matching an existing entry (scheme + pipe + nodes + item + MB date) are flagged as duplicates and not saved.</li>
          <li>Above-BOQ entries are allowed but are highlighted for approval. Draft rows can be edited; Submit sends them for approval.</li>
        </ol></div></div>
      </div>
      {!scheme ? <div className="card cb muted" style={{ textAlign: "center", padding: 40 }}>Select a scheme to start entering measurements.</div>
        : mode === "single" ? <Single key={scheme} scheme={scheme} contractor={contractor} cats={cats} boq={sBoq} pipes={sPipes} zones={sZones} pos={pos.filter((p) => !p.schemeId || p.schemeId === scheme)} initialPo={initialPo} />
        : <Bulk key={scheme} scheme={scheme} contractor={contractor} cats={cats} boq={sBoq} pipes={sPipes} zones={sZones} />}
    </>
  );
}

function Single({ scheme, contractor, cats, boq, pipes, zones, pos, initialPo = "" }: { initialPo?: string; scheme: string; contractor: string; cats: string[]; boq: Boq[]; pipes: Pipe[]; zones: string[]; pos: Po[] }) {
  const [cat, setCat] = useState(""); const [itemId, setItemId] = useState(""); const [pipe, setPipe] = useState<Pipe | null>(null);
  const [dims, setDims] = useState<[string, string, string, string]>(["", "", "", ""]);
  const [nodes, setNodes] = useState<[string, string]>(["", ""]);
  const [formKey, setFormKey] = useState(0);
  const [poId, setPoId] = useState(pos.some((p) => p.id === initialPo) ? initialPo : "");
  const [poRate, setPoRate] = useState("");
  const item = boq.find((b) => b.id === itemId);
  const need = dimsForUnit(item?.unit);
  const pickPipe = (id: string) => { const p = pipes.find((x) => x.pipeId === id) ?? null; setPipe(p); setNodes([p?.startNode ?? "", p?.stopNode ?? ""]); };
  const swapNodes = () => setNodes(([a, b]) => [b, a]);
  const resetAll = () => { setCat(""); setItemId(""); setPipe(null); setNodes(["", ""]); setDims(["", "", "", ""]); setPoId(""); setPoRate(""); setFormKey((k) => k + 1); };
  // Pick the PO line whose description matches the BOQ item, so the contractor's agreed rate
  // fills itself. No match is not an error — the rate stays open to type.
  const rateFromPo = (po: string, boqId: string) => {
    const p = pos.find((x) => x.id === po);
    const name = boq.find((b) => b.id === boqId)?.description?.trim().toLowerCase();
    if (!p || !name) return "";
    const hit = p.lines.find((l) => l.name.trim().toLowerCase() === name)
      ?? p.lines.find((l) => l.name.trim().toLowerCase().includes(name) || name.includes(l.name.trim().toLowerCase()));
    return hit ? String(hit.rate) : "";
  };
  const pickPo = (id: string) => { setPoId(id); setPoRate(rateFromPo(id, itemId)); };
  const pickItem = (id: string) => { setItemId(id); if (poId) setPoRate(rateFromPo(poId, id)); };
  const qty = mbQuantity(...(dims.map((x) => Number(x) || null) as [number, number, number, number]));
  const over = item && item.exec + qty > item.qty;
  const setDim = (i: number, v: string) => setDims((d) => { const n = [...d] as typeof d; n[i] = v; return n; });
  return (
    <div className="grid g21">
      <div className="card"><div className="ch"><h3>Single entry</h3></div><div className="cb">
        <ActionForm key={formKey} action={saveMbSingle} className="form c3" encType footer={<div className="mf" style={{ marginTop: 14, border: "1px solid var(--line)", borderRadius: 8 }}><span className="small muted" style={{ marginRight: "auto" }}>A duplicate entry cannot be saved.</span><button type="button" className="btn" onClick={resetAll}>Reset form</button><Submit className="btn" name="intent" value="draft">Save draft</Submit><Submit name="intent" value="submit">Submit for approval</Submit></div>}>
          <input type="hidden" name="schemeId" value={scheme} /><input type="hidden" name="contractor" value={contractor} />
          <Field name="mbDate" label="MB date" type="date" required defaultValue={today()} />
          <div className="f"><label>Category <span className="req">*</span></label><select className="select" value={cat} onChange={(e) => { setCat(e.target.value); setItemId(""); }}><option value="">Select…</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>{cats.length === 0 && <div className="small" style={{ color: "var(--red)", marginTop: 3 }}>This scheme has no BOQ yet — categories come from the BOQ. <a href="/admin/upload">Upload the BOQ or load sample data →</a></div>}</div>
          <div className="f"><label>Item (BOQ master) <span className="req">*</span></label><select className="select" name="boqItemId" value={itemId} onChange={(e) => pickItem(e.target.value)}><option value="">{cat ? "Select item…" : "Select category first"}</option>{boq.filter((b) => b.category === cat).map((b) => <option key={b.id} value={b.id}>{b.srNo} · {b.description.slice(0, 70)}</option>)}</select><div className="err">Required</div></div>
          <div className="f"><label>Pipe ID (design master) <span className="req">*</span></label><select className="select" name="pipeId" value={pipe?.pipeId ?? ""} onChange={(e) => pickPipe(e.target.value)}><option value="">Select…</option>{pipes.map((p) => <option key={p.pipeId}>{p.pipeId}</option>)}</select><div className="err">Required</div></div>
          <div className="f full"><label>Start node → Stop node</label><div className="nodepair">
            <input className="input" name="startNode" value={nodes[0]} onChange={(e) => setNodes([e.target.value, nodes[1]])} placeholder="Start" style={{ textAlign: "center" }} />
            <button type="button" className="swapn" onClick={swapNodes} title="Swap start and stop node">⇄ Swap</button>
            <input className="input" name="stopNode" value={nodes[1]} onChange={(e) => setNodes([nodes[0], e.target.value])} placeholder="Stop" style={{ textAlign: "center" }} />
          </div></div>
          <div className="f"><label>Zone</label><select className="select" name="zone" key={"z" + pipe?.pipeId} defaultValue={pipe?.zone}><option value="">—</option>{zones.map((z) => <option key={z}>{z}</option>)}</select></div>
          <div className="f"><label>Unit</label><input className="input" readOnly value={item?.unit ?? ""} style={{ textAlign: "center" }} /></div>
          <GpsField />
          <Sec>Dimensions{item ? ` — as per unit ${item.unit}` : " — L × W × D × N"}</Sec>
          {(["length", "width", "depth", "nos"] as const).map((n, i) => (need[(["l", "w", "d", "n"] as const)[i]] ? <div className="f" key={n}><label>{["Length (L)", "Width (W)", "Depth (D)", "Nos (N)"][i]}</label><input className="input" type="number" min={0} step="any" name={n} value={dims[i]} onChange={(e) => setDim(i, e.target.value)} style={{ textAlign: "center" }} /><div className="err">Must be zero or more</div></div> : <input key={n} type="hidden" name={n} value="" />))}
          <div className="f"><label>Quantity</label><div className="calc">{qty.toFixed(3)} {item?.unit}</div></div>
          <Field name="manualQty" label="Manual quantity override" type="number" placeholder="only with reason" />
          <Field name="manualReason" label="Override reason" full />
          <div className="f"><label>Purchase order (contractor&apos;s rate)</label>
            <select className="select" name="poId" value={poId} onChange={(e) => pickPo(e.target.value)}>
              <option value="">— no purchase order —</option>
              {pos.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </div>
          <div className="f"><label>PO rate (₹)</label>
            <input className="input num" type="number" min={0} step="any" name="poRate" value={poRate}
                   onChange={(e) => setPoRate(e.target.value)} placeholder={poId ? "No matching line — type it" : "Pick a purchase order"} />
            <div className="small muted" style={{ marginTop: 4 }}>
              {item ? `Department rate ₹${item.rate} · ` : ""}the contractor is billed at this purchase-order rate. Left blank, the BOQ rate is used.
            </div>
          </div>
          <Field name="photo" label="Site image" type="photo" />
          <Field name="remarks" label="Remarks" type="textarea" />
          {over && <div className="full note">This entry takes cumulative quantity to <b>{(item!.exec + qty).toFixed(2)} {item!.unit}</b>, above the sanctioned {item!.qty}. It will be highlighted as above-BOQ for approval.</div>}
        </ActionForm>
      </div></div>
      <div className="card">
        <div className="ch"><h3>BOQ status for item</h3></div>
        <div className="cb">{item ? <><div className="kv"><div><small>Sanctioned</small><b>{item.qty} {item.unit}</b></div><div><small>Executed (approved)</small><b>{item.exec.toFixed(2)}</b></div><div><small>Balance</small><b style={{ color: item.qty - item.exec < 0 ? "var(--red)" : "var(--green)" }}>{(item.qty - item.exec).toFixed(2)}</b></div><div><small>Rate</small>₹{item.rate.toLocaleString("en-IN")}</div></div><div className="prog" style={{ marginTop: 10 }}><span style={{ width: `${Math.min(100, (item.exec / item.qty) * 100)}%`, background: item.exec > item.qty ? "var(--red)" : undefined }} /></div></> : <p className="muted small">Select an item.</p>}</div>
        <div className="ch" style={{ borderTop: "1px solid var(--line)" }}><h3>Design length for pipe</h3></div>
        <div className="cb">{pipe ? <div className="kv"><div><small>Design length</small><b>{pipe.length} m</b></div><div><small>Material</small>{pipe.material}</div><div><small>Nodes</small>{pipe.startNode} → {pipe.stopNode}</div><div><small>Zone</small>{pipe.zone}</div></div> : <p className="muted small">Select a pipe ID.</p>}</div>
      </div>
    </div>
  );
}

function Bulk({ scheme, contractor, cats, boq, pipes, zones }: { scheme: string; contractor: string; cats: string[]; boq: Boq[]; pipes: Pipe[]; zones: string[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(() => Array.from({ length: 5 }, emptyRow));
  const [result, setResult] = useState<BulkResult | null>(null);
  const [pending, start] = useTransition();
  const set = (i: number, patch: Partial<ReturnType<typeof emptyRow>>) => setRows((rs) => rs.map((r, k) => {
    if (k !== i) return r; const n = { ...r, ...patch };
    if (patch.category !== undefined) n.boqItemId = "";
    if (patch.pipeId) { const p = pipes.find((x) => x.pipeId === patch.pipeId); if (p) Object.assign(n, { startNode: p.startNode, stopNode: p.stopNode, zone: p.zone }); }
    return n;
  }));
  const check = (r: ReturnType<typeof emptyRow>) => {
    if (!r.category && !r.boqItemId && !r.pipeId && !r.length && !r.nos) return { cls: "", msg: "empty", ok: false };
    const miss = [!r.boqItemId && "item", !r.pipeId && "pipe", !mbQuantity(r.length, r.width, r.depth, r.nos) && "dimensions"].filter(Boolean);
    return miss.length ? { cls: "bad", msg: "Missing: " + miss.join(", "), ok: false } : { cls: "", msg: "✓ OK", ok: true };
  };
  const onPaste = (e: React.ClipboardEvent) => {
    const t = e.clipboardData.getData("text"); if (!t.includes("\t") && !t.includes("\n")) return;
    e.preventDefault();
    const pasted = t.trim().split(/\r?\n/).map((line) => {
      const c = line.split("\t"); const sr = (c[2] ?? "").split(" ")[0];
      const b = boq.find((x) => x.srNo === sr || x.description.toLowerCase().startsWith((c[2] ?? "").toLowerCase().slice(0, 12)));
      const num = (v?: string) => (v && !isNaN(Number(v)) && Number(v) > 0 ? Number(v) : null);
      return { mbDate: /^\d{4}-\d{2}-\d{2}$/.test(c[0] ?? "") ? c[0] : today(), category: c[1] || b?.category || "", boqItemId: b?.id ?? "", pipeId: c[3] ?? "", startNode: c[4] ?? "", stopNode: c[5] ?? "", zone: c[6] ?? "", length: num(c[7]), width: num(c[8]), depth: num(c[9]), nos: num(c[10]) };
    });
    setRows((rs) => [...rs.filter((r) => check(r).msg !== "empty"), ...pasted]);
  };
  const commit = (submit: boolean) => start(async () => {
    const valid = rows.map((r, i) => ({ r, i })).filter(({ r }) => check(r).ok);
    if (!valid.length) { setResult({ ok: false, message: "No valid rows to save — fix the highlighted rows", rows: [] }); return; }
    const res = await saveMbBulk(scheme, contractor, valid.map(({ r }) => r), submit);
    const failed = new Set(res.rows.filter((x) => x.status !== "saved").map((x) => valid[x.index].i));
    setResult({ ...res, rows: res.rows.map((x) => ({ ...x, index: valid[x.index].i })) });
    setRows((rs) => { const keep = rs.filter((_r, i) => failed.has(i)); return keep.length ? keep : Array.from({ length: 5 }, emptyRow); });
    router.refresh();
  });
  const statusFor = (i: number) => result?.rows.find((x) => x.index === i);
  return (
    <div className="card">
      <div className="ch"><h3>Excel view data entry</h3><span className="small muted">Type in cells or paste rows copied from Excel (Ctrl+V): MB date · Category · Item (Sr no.) · Pipe · Start · Stop · Zone · L · W · D · N</span></div>
      {result && <div className={`note ${result.ok ? "ok" : "er"}`} style={{ margin: 12 }}>{result.message}</div>}
      <div className="tw"><table className="t grid-in mb-grid" onPaste={onPaste}>
        <thead><tr><th>#</th><th>MB date</th><th>Category</th><th>Item</th><th>Pipe ID</th><th>Start</th><th /><th>Stop</th><th>Zone</th><th>L</th><th>W</th><th>D</th><th>N</th><th>Unit</th><th className="num">Qty</th><th>Check</th><th /></tr></thead>
        <tbody>{rows.map((r, i) => {
          const c = check(r); const it = boq.find((b) => b.id === r.boqItemId); const srv = statusFor(i);
          return (
            <tr key={i} className={srv && srv.status !== "saved" ? (srv.status === "duplicate" ? "dup" : "bad") : c.cls}>
              <td className="muted" style={{ textAlign: "center" }}>{i + 1}</td>
              <td><input type="date" value={r.mbDate} onChange={(e) => set(i, { mbDate: e.target.value })} /></td>
              <td><select value={r.category} onChange={(e) => set(i, { category: e.target.value })}><option value="" />{cats.map((x) => <option key={x}>{x}</option>)}</select></td>
              <td style={{ minWidth: 200 }}><select value={r.boqItemId} onChange={(e) => set(i, { boqItemId: e.target.value })}><option value="" />{boq.filter((b) => b.category === r.category).map((b) => <option key={b.id} value={b.id}>{b.srNo} · {b.description.slice(0, 40)}</option>)}</select></td>
              <td><select value={r.pipeId} onChange={(e) => set(i, { pipeId: e.target.value })}><option value="" />{pipes.map((p) => <option key={p.pipeId}>{p.pipeId}</option>)}{r.pipeId && !pipes.some((p) => p.pipeId === r.pipeId) && <option>{r.pipeId}</option>}</select></td>
              <td><input value={r.startNode} onChange={(e) => set(i, { startNode: e.target.value })} style={{ width: 60, textAlign: "center" }} /></td>
              <td style={{ padding: 0, textAlign: "center" }}><button type="button" className="swapn" title="Swap start and stop node" onClick={() => set(i, { startNode: r.stopNode, stopNode: r.startNode })}>⇄</button></td>
              <td><input value={r.stopNode} onChange={(e) => set(i, { stopNode: e.target.value })} style={{ width: 60, textAlign: "center" }} /></td>
              <td><select value={r.zone} onChange={(e) => set(i, { zone: e.target.value })}><option value="" />{zones.map((z) => <option key={z}>{z}</option>)}</select></td>
              {(["length", "width", "depth", "nos"] as const).map((k) => <td key={k}><input type="number" min={0} step="any" style={{ width: 64, textAlign: "center" }} value={r[k] ?? ""} onChange={(e) => set(i, { [k]: e.target.value === "" ? null : Number(e.target.value) })} /></td>)}
              <td className="muted" style={{ textAlign: "center" }}>{it?.unit}</td>
              <td className="num"><b>{mbQuantity(r.length, r.width, r.depth, r.nos) || ""}</b></td>
              <td className="small" style={{ minWidth: 120, color: srv ? (srv.status === "saved" ? "var(--green)" : "var(--red)") : c.cls === "bad" ? "var(--red)" : c.ok ? "var(--green)" : "var(--muted)" }}>{srv ? srv.message : c.msg}</td>
              <td><button type="button" className="btn sm d" onClick={() => setRows((rs) => rs.filter((_x, k) => k !== i))}>✕</button></td>
            </tr>);
        })}</tbody>
      </table></div>
      <div className="mf" style={{ justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 8 }}><button type="button" className="btn sm" onClick={() => setRows((r) => [...r, emptyRow()])}>+ Add row</button><button type="button" className="btn sm" onClick={() => setRows((r) => [...r, ...Array.from({ length: 10 }, emptyRow)])}>+10 rows</button><button type="button" className="btn sm" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, startNode: r.stopNode, stopNode: r.startNode })))}>⇄ Swap all nodes</button><button type="button" className="btn sm" onClick={() => { setRows(Array.from({ length: 5 }, emptyRow)); setResult(null); }}>Clear grid</button></div>
        <div style={{ display: "flex", gap: 8 }}><button type="button" className="btn" disabled={pending} onClick={() => commit(false)}>Save valid rows as draft</button><button type="button" className="btn p" disabled={pending} onClick={() => commit(true)}>{pending ? "Saving…" : "Validate & submit"}</button></div>
      </div>
    </div>
  );
}
