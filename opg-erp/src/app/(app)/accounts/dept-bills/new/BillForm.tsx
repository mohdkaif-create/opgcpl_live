"use client";
import { useMemo, useState } from "react";
import { ActionForm, Field, Submit } from "@/components/forms";
import { saveDeptBill } from "../actions";

type Rule = { state: string | null; head: string; percent: number; base: string };
const r2 = (n: number) => Math.round(n * 100) / 100;
const inr = (n: number) => "₹" + r2(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function BillForm({ parties, schemes, states, categories, heads, rules }: {
  parties: { id: string; name: string; state: string }[]; schemes: { id: string; name: string }[];
  states: string[]; categories: string[]; heads: string[]; rules: Rule[];
}) {
  const [state, setState] = useState(states[0] ?? "");
  const [workDone, setWork] = useState(0);
  const [gstRate, setGst] = useState(18);
  const [interState, setInter] = useState(false);
  const [freight, setFreight] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [tcs, setTcs] = useState(0);
  const [edits, setEdits] = useState<Record<string, number>>({});
  const [extra, setExtra] = useState<string[]>([]);

  const t = useMemo(() => {
    const taxable = r2(workDone + freight - discount);
    const tax = r2((taxable * gstRate) / 100);
    const cgst = interState ? 0 : r2(tax / 2), sgst = interState ? 0 : r2(tax - cgst), igst = interState ? tax : 0;
    return { taxable, tax, cgst, sgst, igst, billAmount: r2(taxable + tax + tcs) };
  }, [workDone, freight, discount, gstRate, interState, tcs]);

  // the rule for this state wins over the general one
  const applicable = useMemo(() => {
    const m = new Map<string, Rule>();
    for (const r of rules) if (!m.has(r.head) || r.state === state) if (r.state === state || r.state === null) m.set(r.head, r);
    return [...m.values()].sort((a, b) => a.head.localeCompare(b.head));
  }, [rules, state]);

  const rows = useMemo(() => {
    const auto = applicable.map((r) => ({ head: r.head, note: `${r.percent}% of ${r.base === "WORK" ? "work value" : "gross bill"}`,
      amount: r2(((r.base === "WORK" ? workDone : t.billAmount) * r.percent) / 100) }));
    const manual = extra.map((h) => ({ head: h, note: "entered by hand", amount: 0 }));
    return [...auto, ...manual].map((x) => ({ ...x, amount: edits[x.head] ?? x.amount }));
  }, [applicable, workDone, t.billAmount, extra, edits]);

  const totalDed = r2(rows.reduce((s, x) => s + (x.amount || 0), 0));
  const net = r2(t.billAmount - totalDed);

  return (
    <ActionForm action={saveDeptBill} footer={
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 12 }}>
        <Submit>Save bill</Submit><span className="small muted">Posts to the ledger: debtors debited, work income and GST credited.</span>
      </div>}>
      <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Bill</h3></div><div className="cb"><div className="form c3">
        <Field name="state" label="State" type="select" required options={states} defaultValue={state} onChange={(v) => setState(v)} />
        <Field name="partyId" label="Department / client" type="select" required options={parties.map((p) => [p.id, p.name])} />
        <Field name="billCategory" label="Bill category" type="select" options={categories} />
        <Field name="billDate" label="Bill date" type="date" required defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })} />
        <Field name="partyInvoiceNo" label="Department's RA bill no." placeholder="RA BILL_21" />
        <Field name="workOrderNo" label="Work order / CB no." />
        <Field name="schemeId" label="Scheme" type="select" options={schemes.map((s) => [s.id, s.name])} blank="— none —" />
        <Field name="siteName" label="Site name" placeholder="Hastinapur" />
        <Field name="remarks" label="Remarks" />
      </div></div></div>

      <div className="grid g2">
        <div className="card"><div className="ch"><h3>Amount</h3></div><div className="cb">
          <div className="form c2">
            <Field name="workDone" label="Work done (₹)" type="number" required min={0} step="0.01" onChange={(v) => setWork(Number(v) || 0)} />
            <Field name="gstRate" label="GST %" type="select" options={["18", "12", "5", "0"]} defaultValue="18" onChange={(v) => setGst(Number(v))} />
            <Field name="freightOther" label="Freight / other (₹)" type="number" min={0} onChange={(v) => setFreight(Number(v) || 0)} />
            <Field name="discount" label="Discount (₹)" type="number" min={0} onChange={(v) => setDiscount(Number(v) || 0)} />
            <Field name="tcs" label="TCS (₹)" type="number" min={0} onChange={(v) => setTcs(Number(v) || 0)} />
            <div className="f"><label>Inter-state (IGST)</label><label className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="checkbox" name="interState" checked={interState} onChange={(e) => setInter(e.currentTarget.checked)} /> charge IGST instead of CGST + SGST</label></div>
          </div>
          <div className="kv" style={{ marginTop: 10 }}>
            <div><small>Taxable value</small>{inr(t.taxable)}</div>
            <div><small>{interState ? "IGST" : "CGST + SGST"}</small>{inr(t.tax)}</div>
            <div><small>Bill amount</small><b>{inr(t.billAmount)}</b></div>
            <div><small>Net expected in bank</small><b style={{ color: net < 0 ? "#b91c1c" : "#15803d" }}>{inr(net)}</b></div>
          </div>
        </div></div>

        <div className="card"><div className="ch"><h3>Deductions the department will withhold</h3></div>
          <div className="tw"><table className="t"><thead><tr><th>Head</th><th>Basis</th><th className="num">Amount (₹)</th></tr></thead><tbody>
            {rows.map((x) => (
              <tr key={x.head}>
                <td>{x.head}</td><td className="small muted">{x.note}</td>
                <td className="num"><input className="input num" style={{ width: 130 }} type="number" step="0.01" min={0}
                  name={`ded_${encodeURIComponent(x.head)}`} value={String(x.amount || "")}
                  onChange={(e) => setEdits((s) => ({ ...s, [x.head]: Number(e.currentTarget.value) || 0 }))} /></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={3} className="muted">Nothing to deduct.</td></tr>}
            <tr><td colSpan={2} style={{ textAlign: "right" }}><b>Total deduction</b></td><td className="num"><b>{inr(totalDed)}</b></td></tr>
          </tbody></table></div>
          <div className="cb" style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <select className="select" defaultValue="" onChange={(e) => { const v = e.currentTarget.value; if (v && !rows.some((r) => r.head === v)) setExtra((s) => [...s, v]); e.currentTarget.value = ""; }}>
              <option value="">+ add another head…</option>
              {heads.filter((h) => !rows.some((r) => r.head === h)).map((h) => <option key={h}>{h}</option>)}
            </select>
            <span className="small muted">Every amount can be overwritten with what the department actually deducted.</span>
          </div>
        </div>
      </div>
    </ActionForm>
  );
}
