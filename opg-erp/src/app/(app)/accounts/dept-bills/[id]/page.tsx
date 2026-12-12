import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, inr, toNum } from "@/lib/money";
import { Badge, KV, Note, PageHead } from "@/components/ui";
import { recordReceipt } from "../actions";

export default async function DeptBillView({ params }: { params: Promise<{ id: string }> }) {
  const u = await pagePerm("accounts");
  const { id } = await params;
  const b = await db.deptBill.findUnique({ where: { id }, include: { deductions: { orderBy: { head: "asc" } } } });
  if (!b) notFound();
  const [party, banks] = await Promise.all([
    db.party.findUnique({ where: { id: b.partyId }, select: { name: true, gstin: true, state: true } }),
    db.bankAccount.findMany({ orderBy: { name: "asc" } }),
  ]);
  const pending = Math.round((toNum(b.billAmount) - toNum(b.receivedAmount) - toNum(b.totalDeduction)) * 100) / 100;

  return (
    <>
      <PageHead title={b.invoiceNo} sub={<Badge s={b.status} />} crumbs={[["Accounts", "/accounts"], ["Department Bills", "/accounts/dept-bills"]]}>
        <button className="btn" data-print="1">Print</button>
      </PageHead>

      <div className="card" style={{ marginBottom: 14 }}><div className="cb">
        <KV cols={3} items={[
          ["Department", party?.name ?? "—"], ["GSTIN", party?.gstin ?? "—"], ["State", b.state],
          ["Bill date", fmtDate(b.billDate)], ["Their RA bill no.", b.partyInvoiceNo ?? "—"], ["Work order", b.workOrderNo ?? "—"],
          ["Site", b.siteName ?? "—"], ["Category", b.billCategory ?? "—"], ["Remarks", b.remarks ?? "—"],
        ]} />
      </div></div>

      <div className="grid g2">
        <div className="card"><div className="ch"><h3>Amount</h3></div><div className="cb">
          <KV items={[
            ["Work done", inr(b.workDone)],
            ["Freight / other", inr(b.freightOther)], ["Discount", inr(b.discount)],
            [`GST ${toNum(b.gstRate)}%`, b.interState ? `IGST ${inr(b.igst)}` : `CGST ${inr(b.cgst)} + SGST ${inr(b.sgst)}`],
            ["TCS", inr(b.tcs)], ["Bill amount", <b key="b">{inr(b.billAmount)}</b>],
            ["Total deduction", inr(b.totalDeduction)], ["Received in bank", inr(b.receivedAmount)],
            ["Still pending", <b key="p" style={{ color: pending > 0 ? "#b91c1c" : "#15803d" }}>{inr(pending)}</b>],
          ]} />
        </div></div>

        <div className="card"><div className="ch"><h3>Deductions withheld</h3></div>
          <div className="tw"><table className="t"><thead><tr><th>Head</th><th className="num">Amount</th><th className="num">% of bill</th></tr></thead><tbody>
            {b.deductions.map((d) => (
              <tr key={d.id}><td>{d.head}</td><td className="num">{inr(d.amount)}</td>
                <td className="num">{(toNum(d.amount) / toNum(b.billAmount) * 100).toFixed(2)}%</td></tr>
            ))}
            {!b.deductions.length && <tr><td colSpan={3} className="muted">Nothing withheld.</td></tr>}
            <tr><td><b>Total</b></td><td className="num"><b>{inr(b.totalDeduction)}</b></td>
              <td className="num"><b>{(toNum(b.totalDeduction) / toNum(b.billAmount) * 100).toFixed(2)}%</b></td></tr>
          </tbody></table></div>
        </div>
      </div>

      {can(u, "accounts", "create") && b.status !== "RECEIVED" && b.status !== "CANCELLED" && (
        <div className="card no-print" style={{ marginTop: 14 }}><div className="ch"><h3>Record money received</h3></div><div className="cb">
          {!banks.length ? <Note kind="er">Add a cash or bank account first at Accounts → Cash &amp; Bank.</Note> : (
            <form action={recordReceipt} className="form c3">
              <input type="hidden" name="id" value={b.id} />
              <div className="f"><label>Amount received (₹)</label><input className="input" name="amount" type="number" step="0.01" min={0} defaultValue={pending > 0 ? pending : 0} required /></div>
              <div className="f"><label>Into account</label><select className="select" name="bankAccountId" required>{banks.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
              <div className="f"><label>Payment date</label><input className="input" name="date" type="date" defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })} required /></div>
              <div className="f" style={{ alignSelf: "end" }}><button className="btn p">Record receipt</button></div>
            </form>
          )}
          <p className="small muted" style={{ marginTop: 8 }}>On the first receipt every deduction above is booked too — TDS to TDS Receivable, security to Security Deposit with Department, cess and royalty to Statutory Levies, the rest to Amounts Withheld by Department.</p>
        </div></div>
      )}
    </>
  );
}
