import Link from "next/link";
import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertScheme } from "@/lib/scope";
import { fmtDate, inr, toNum } from "@/lib/money";
import { Badge, KV, PageHead } from "@/components/ui";
import { cancelRaBill, postRaBill, uploadRaBillImage } from "../../actions";

export default async function RaBillView({ params }: { params: Promise<{ id: string }> }) {
  const u = await pagePerm("accounts"); const { id } = await params;
  const b = await db.raBill.findUnique({ where: { id }, include: { lines: { include: { measurementEntry: { include: { boqItem: true } } } } } }); if (!b) notFound();
  assertScheme(u, b.schemeId);
  const rates = (b.deductionRates ?? {}) as Record<string, number>;
  const ap = can(u, "billing", "create") || can(u, "measurement", "approve");
  return (
    <>
      <PageHead title={`RA Bill ${b.billNo}`} sub={<Badge s={b.status} />} crumbs={[["Utilities"], ["Contractor Billing", "/utilities/contractor-billing"]]}>
        {ap && b.status === "DRAFT" && <form action={postRaBill}><input type="hidden" name="id" value={b.id} /><button className="btn p">Approve & post to ledger</button></form>}
        <button className="btn" data-print>Print</button>
      </PageHead>
      <div className="card" style={{ marginBottom: 14 }}><div className="cb"><KV cols={3} items={[["Contractor", b.contractorId], ["Measurements up to", fmtDate(b.periodTo)], ["Gross", inr(b.gross)], [`Security deposit (${rates.securityPct ?? 0}%)`, inr(b.securityDeposit)], [`Retention (${rates.retentionPct ?? 0}%)`, inr(b.retention)], [`TDS (${rates.tdsPct ?? 0}%)`, inr(b.tds)], ["Material recovery", inr(b.materialRecovery)], ["Net payable", <b key="n">{inr(b.net)}</b>]]} /></div></div>
      <div className="card"><div className="ch"><h3>Measurement lines ({b.lines.length})</h3></div><div className="tw"><table className="t"><thead><tr><th>MB #</th><th>Pipe</th><th>BOQ item</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Amount</th></tr></thead><tbody>
        {b.lines.map((l) => <tr key={l.id}><td><Link href={`/measurement/mb/${l.measurementEntryId}`}>{l.measurementEntry.mbNo}</Link></td><td>{l.measurementEntry.pipeId}</td><td>{l.measurementEntry.boqItem.description}</td><td className="num">{toNum(l.qty)}</td><td className="num">{inr(l.rate)}</td><td className="num">{inr(l.amount)}</td></tr>)}</tbody></table></div></div>
      <div className="card" style={{ marginTop: 14 }}>
        <div className="ch"><h3>RA bill image</h3><span className="small muted">Scan of the signed bill — also shown on every MB record billed here</span></div>
        <div className="cb">
          {b.imageId && <a href={`/api/files/${b.imageId}`} target="_blank" rel="noreferrer"><img src={`/api/files/${b.imageId}`} alt={`RA bill ${b.billNo}`} style={{ maxWidth: "100%", maxHeight: 320, borderRadius: 8, border: "1px solid var(--line)", marginBottom: 10 }} /></a>}
          {can(u, "measurement", "edit") && <form action={uploadRaBillImage} style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="hidden" name="id" value={b.id} /><input className="input" type="file" name="image" accept="image/*,.pdf" required style={{ flex: 1 }} /><button className="btn">{b.imageId ? "Replace image" : "Upload image"}</button></form>}
          {!b.imageId && !can(u, "measurement", "edit") && <p className="muted small">No image attached.</p>}
        </div>
      </div>
      {ap && b.status !== "CANCELLED" && <form action={cancelRaBill} className="card" style={{ marginTop: 14 }}><div className="cb" style={{ display: "flex", gap: 8 }}><input type="hidden" name="id" value={b.id} /><input name="reason" placeholder="Reason to cancel (reverses ledger, frees MB lines)" style={{ flex: 1 }} required minLength={3} /><button className="btn">Cancel bill</button></div></form>}
    </>
  );
}
