import Link from "next/link";
import { pagePerm } from "@/lib/auth";
import { allowedSchemes } from "@/lib/scope";
import { inr, qty } from "@/lib/money";
import { jobCosting } from "@/server/job-costing";
import { Kpis, PageHead } from "@/components/ui";

export default async function JobCostingPage({ searchParams }: { searchParams: Promise<{ scheme?: string }> }) {
  const u = await pagePerm("reports"); await pagePerm("accounts"); // costs come from accounts
  const schemes = await allowedSchemes(u);
  const { scheme } = await searchParams;
  const id = scheme && schemes.some((s) => s.id === scheme) ? scheme : schemes[0]?.id;

  if (!id) return (<><PageHead title="Job Costing" sub="End-to-end cost of a job" crumbs={[["Site Operations"]]} /><div className="note">No scheme yet. Create one in Admin → Schemes.</div></>);

  const j = await jobCosting(id);
  const pos = (v: number) => (v >= 0 ? "var(--green)" : "var(--red)");

  return (
    <>
      <PageHead title="Job Costing" sub="What the job earned, what it cost, and where every material went" crumbs={[["Site Operations"]]}>
        <form><select className="select" name="scheme" defaultValue={id}>{schemes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select><button className="btn">Show</button></form>
      </PageHead>

      <Kpis cols={4} items={[
        { k: "Work done (billed to dept.)", v: inr(j.revenue.workDone), s: `${inr(j.revenue.received)} received` },
        { k: "Total cost", v: inr(j.cost.total), s: "material + contractor + expenses" },
        { k: "Margin", v: inr(j.margin), s: `${j.marginPct.toFixed(1)}% of work done`, color: pos(j.margin) },
        { k: "Work completed", v: `${j.work.percent.toFixed(1)}%`, s: `${inr(j.work.executedValue)} of ${inr(j.work.boqValue)} BOQ` },
      ]} />

      <div className="grid g2" style={{ marginTop: 14 }}>
        <div className="card"><div className="ch"><h3>Where the money went</h3></div>
          <div className="tw"><table className="t"><tbody>
            <tr><td>Material consumed</td><td className="num">{inr(j.cost.material)}</td></tr>
            <tr><td>Contractor RA bills</td><td className="num">{inr(j.cost.contractor)}</td></tr>
            <tr><td>Site expenses</td><td className="num">{inr(j.cost.expenses)}</td></tr>
            <tr><td><b>Total cost</b></td><td className="num"><b>{inr(j.cost.total)}</b></td></tr>
            <tr><td>Work done (revenue)</td><td className="num">{inr(j.revenue.workDone)}</td></tr>
            <tr style={{ background: "var(--grey-50)" }}><td><b>Margin</b></td><td className="num"><b style={{ color: pos(j.margin) }}>{inr(j.margin)} · {j.marginPct.toFixed(1)}%</b></td></tr>
            <tr><td className="muted small">Monthly salaries of staff posted to this job</td><td className="num muted small">{inr(j.cost.labourMonthly)} / month</td></tr>
          </tbody></table></div>
        </div>

        <div className="card"><div className="ch"><h3>Work progress</h3></div>
          <div className="tw"><table className="t"><tbody>
            <tr><td>BOQ value (agreement)</td><td className="num">{inr(j.work.boqValue)}</td></tr>
            <tr><td>Executed &amp; approved</td><td className="num">{inr(j.work.executedValue)}</td></tr>
            <tr><td>Measured, awaiting approval</td><td className="num">{inr(j.work.pendingValue)}</td></tr>
            <tr><td><b>Balance still to do</b></td><td className="num"><b>{inr(j.work.balanceValue)}</b></td></tr>
            <tr><td>Billed to department</td><td className="num">{inr(j.revenue.billed)}</td></tr>
            <tr><td>Outstanding from department</td><td className="num"><b style={{ color: j.revenue.outstanding > 0 ? "var(--amber)" : undefined }}>{inr(j.revenue.outstanding)}</b></td></tr>
          </tbody></table></div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div className="ch"><h3>Material — consumed vs in hand</h3><div className="grow" /><span className="small muted">Rate from the purchase order wherever one exists</span></div>
        <div className="tw"><table className="t">
          <thead><tr><th>Material</th><th>Unit</th><th className="num">Rate</th><th className="num">Purchased</th><th className="num">Received</th><th className="num">Consumed</th><th className="num">In hand</th><th className="num">Consumed ₹</th><th className="num">In hand ₹</th></tr></thead>
          <tbody>
            {j.material.rows.map((m) => (
              <tr key={m.itemId} className={m.over ? "rr" : ""}>
                <td>{m.name}{m.over && <span className="small" style={{ color: "var(--red)" }}> · over-consumed</span>}</td>
                <td className="muted">{m.unit}</td>
                <td className="num">{inr(m.rate)}{m.rateFromPo && <span className="small muted"> PO</span>}</td>
                <td className="num">{qty(m.purchased, 0)}</td>
                <td className="num">{qty(m.received, 0)}</td>
                <td className="num">{qty(m.consumed, 0)}</td>
                <td className="num"><b>{qty(m.inHand, 0)}</b></td>
                <td className="num">{inr(m.consumedValue)}</td>
                <td className="num">{inr(m.inHandValue)}</td>
              </tr>
            ))}
            {!j.material.rows.length && <tr><td colSpan={9} className="muted">No material purchased or issued against this job yet.</td></tr>}
          </tbody>
          {!!j.material.rows.length && <tfoot><tr><th colSpan={7}>Total</th><th className="num">{inr(j.material.consumed)}</th><th className="num">{inr(j.material.inHand)}</th></tr></tfoot>}
        </table></div>
      </div>

      <p className="small muted" style={{ marginTop: 10 }}>Every figure here is read live from the books — BOQ, measurement, purchase orders, stock movements, RA bills, expenses and department bills. <Link href="/measurement/material">Store-wise material</Link>.</p>
    </>
  );
}
