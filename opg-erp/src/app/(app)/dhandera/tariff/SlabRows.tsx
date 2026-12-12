"use client";
import { useState } from "react";
type S = { from: string; to: string; rate: string };
export default function SlabRows({ initial }: { initial: { from: number; to: number | null; rate: number }[] }) {
  const [rows, setRows] = useState<S[]>(initial.length ? initial.map((s) => ({ from: String(s.from), to: s.to == null ? "" : String(s.to), rate: s.rate ? String(s.rate) : "" })) : [{ from: "0", to: "", rate: "" }]);
  const set = (i: number, k: keyof S, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <>
      <table className="t"><thead><tr><th>From (units)</th><th>To (units)</th><th>Rate ₹ / unit</th><th></th></tr></thead><tbody>
        {rows.map((r, i) => <tr key={i}>
          <td><input className="input" style={{ width: 90 }} name="slabFrom" type="number" min={0} value={r.from} onChange={(e) => set(i, "from", e.target.value)} /></td>
          <td><input className="input" style={{ width: 90 }} name="slabTo" type="number" min={0} placeholder="above" value={r.to} onChange={(e) => set(i, "to", e.target.value)} /></td>
          <td><input className="input" style={{ width: 90 }} name="slabRate" type="number" min={0} step="any" placeholder="—" value={r.rate} onChange={(e) => set(i, "rate", e.target.value)} /></td>
          <td><button type="button" className="btn sm d" onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button></td></tr>)}
      </tbody></table>
      <button type="button" className="btn sm" style={{ margin: "8px 0 14px" }} onClick={() => setRows([...rows, { from: String(Number(rows.at(-1)?.to || 0) + 1), to: "", rate: "" }])}>+ Add slab</button>
    </>
  );
}
