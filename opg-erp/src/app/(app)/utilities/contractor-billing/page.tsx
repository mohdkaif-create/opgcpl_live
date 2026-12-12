import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes, schemeWhere } from "@/lib/scope";
import { fmtDate, inr } from "@/lib/money";
import { Badge, Note, PageHead } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { createRaBill } from "../actions";

export default async function Contractor() {
  const u = await pagePerm("accounts");
  const [bills, schemes, pend] = await Promise.all([db.raBill.findMany({ where: await schemeWhere(u), orderBy: { createdAt: "desc" }, take: 100 }), allowedSchemes(u),
    db.measurementEntry.groupBy({ by: ["schemeId", "contractor"], where: { ...(await schemeWhere(u)), status: "APPROVED", deletedAt: null, raBillLine: null, contractor: { not: null } }, _count: true, _sum: { quantity: true } })]);
  const sn = new Map(schemes.map((s) => [s.id, s.name]));
  return (
    <>
      <PageHead title="Contractor Billing (RA Bill)" sub="Bills approved, unbilled MB entries at BOQ rates — each MB line can be billed only once" crumbs={[["Utilities"]]} />
      {(can(u, "billing", "create") || can(u, "measurement", "approve")) && <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>New RA bill</h3></div><div className="cb">
        <Note kind="i">Deduction percentages are contract-specific — enter them as per the work order. Nothing is assumed.</Note>
        <ActionForm action={createRaBill} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Create draft bill</Submit></div>}>
          <Field name="schemeId" label="Scheme" type="select" required options={schemes.map((s) => [s.id, s.name])} />
          <Field name="contractor" label="Contractor (as on MB)" required /><Field name="periodTo" label="Measurements up to" type="date" required defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })} />
          <Field name="securityPct" label="Security deposit %" type="number" min={0} step="0.01" required defaultValue={0} /><Field name="retentionPct" label="Retention %" type="number" min={0} step="0.01" required defaultValue={0} />
          <Field name="tdsPct" label="TDS %" type="number" min={0} step="0.01" required defaultValue={0} /><Field name="materialRecovery" label="Material recovery (₹)" type="number" min={0} required defaultValue={0} />
        </ActionForm></div></div>}
      <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Unbilled approved MB</h3></div>{pend.length ? <div className="tw"><table className="t"><thead><tr><th>Scheme</th><th>Contractor</th><th className="num">Entries</th></tr></thead><tbody>{pend.map((p, i) => <tr key={i}><td>{sn.get(p.schemeId)}</td><td>{p.contractor}</td><td className="num">{p._count}</td></tr>)}</tbody></table></div> : <div className="cb muted small">Nothing pending.</div>}</div>
      <div className="card"><div className="ch"><h3>RA bills</h3></div><div className="tw"><table className="t"><thead><tr><th>Bill</th><th>Contractor</th><th>Scheme</th><th>Up to</th><th className="num">Gross</th><th className="num">Net</th><th>Status</th></tr></thead><tbody>
        {bills.map((b) => <tr key={b.id}><td><Link href={`/utilities/contractor-billing/${b.id}`}><b>{b.billNo}</b></Link></td><td>{b.contractorId}</td><td>{sn.get(b.schemeId)}</td><td>{fmtDate(b.periodTo)}</td><td className="num">{inr(b.gross)}</td><td className="num"><b>{inr(b.net)}</b></td><td><Badge s={b.status} /></td></tr>)}
        {!bills.length && <tr><td colSpan={7} className="muted">No RA bills yet.</td></tr>}</tbody></table></div></div>
    </>
  );
}
