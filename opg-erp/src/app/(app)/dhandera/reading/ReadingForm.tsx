"use client";
import { useState } from "react";
import { ActionForm, Field, GpsField, Submit } from "@/components/forms";
import { waterBill, type TariffInput } from "@/lib/calc";
import { liveReading } from "../actions";

const f2 = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export default function ReadingForm({ consumerId, last, arrears, tariff, dueDays, photoRequired, instant, exceptions }: { consumerId: string; last: number; arrears: number; tariff: TariffInput; dueDays: number; photoRequired: boolean; instant: boolean; exceptions: string[] }) {
  const [idem] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random()));
  const [r, setR] = useState(""); const [x, setX] = useState("None");
  const u = r === "" ? null : Math.round((Number(r) - last) * 100) / 100;
  const exception = x !== "None" || (u != null && u < 0);
  const bill = u != null && !exception ? waterBill(u, tariff) : null;
  return (
    <ActionForm action={liveReading} encType className="form" footer={
      <div style={{ marginTop: 12 }}>
        {bill && <table className="t" style={{ marginBottom: 10 }}><tbody>{bill.rows.map((row) => <tr key={row.label}><td>{row.label}</td><td className="num">{f2(row.amount)}</td></tr>)}<tr><td>Arrears</td><td className="num">{f2(Math.max(0, arrears))}</td></tr><tr><td><b>Net payable</b></td><td className="num"><b>{f2(bill.charges + Math.max(0, arrears))}</b></td></tr><tr><td className="muted">Due date</td><td className="num muted">bill date + {dueDays} days</td></tr></tbody></table>}
        {exception ? <Submit className="btn" >Save exception (no bill)</Submit> : <Submit className="btn p">{instant ? "🖨 Generate & print bill" : "Save reading (scheduled billing)"}</Submit>}
        <p className="small muted" style={{ margin: "6px 0 0" }}>One active bill per reading — a repeated submit returns the same bill (no duplicate).</p>
      </div>}>
      <input type="hidden" name="consumerId" value={consumerId} /><input type="hidden" name="idem" value={idem} />
      <Field name="photo" label={`Meter photo${photoRequired ? " (required)" : ""}`} type="photo" full />
      <div className="f full"><label>Current reading</label><input className="input" type="number" name="value" min={0} step="any" value={r} onChange={(e) => setR(e.target.value)} /><div className="err">Invalid</div></div>
      <div className="f full"><label>Exception</label><select className="select" name="exceptionCode" value={x} onChange={(e) => setX(e.target.value)}>{exceptions.map((o) => <option key={o}>{o}</option>)}</select></div>
      <div className="full"><GpsField /></div>
      {u != null && <div className="full">{exception ? <div className="note er small">{u < 0 ? `Current reading ${r} is lower than last reading ${last}. ` : ""}Exception <b>{u < 0 && x === "None" ? "Reading lower" : x}</b> — no bill; sent to supervisor review.</div> : <div className="calc">Last {last} → current {r} = <b>{u} units</b>{bill?.placeholder ? " · placeholder tariff" : ""}</div>}</div>}
    </ActionForm>
  );
}
