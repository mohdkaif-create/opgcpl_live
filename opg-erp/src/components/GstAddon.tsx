import Link from "next/link";
import { db } from "@/lib/db";
import { fmtDate, inr, toNum } from "@/lib/money";
import { PageHead } from "@/components/ui";

/** E-way bill / e-invoice registers. API generation needs a GSP account (add-on, not in current scope) — stated plainly. */
export default async function GstAddon({ kind }: { kind: "eway" | "einvoice" }) {
  const docs = await db.document.findMany({ where: { type: "SALE", status: { not: "CANCELLED" } }, orderBy: { date: "desc" }, take: 200 });
  const parties = new Map((await db.party.findMany({ where: { id: { in: docs.map((d) => d.partyId) } } })).map((p) => [p.id, p]));
  const need = kind === "eway" ? docs.filter((d) => toNum(d.total) >= 50000) : docs.filter((d) => parties.get(d.partyId)?.gstin);
  const eway = kind === "eway";
  return (
    <>
      <PageHead title={eway ? "E-way Bills" : "E-Invoicing"} sub={eway ? "Invoices of ₹50,000 or more that need an e-way bill for goods movement" : "B2B invoices to GST-registered parties that need an IRN"} crumbs={[["Accounts"]]} />
      <div className="note i">{eway ? "Direct e-way bill generation needs a GSP / NIC API account — an add-on outside the current scope. Generate the e-way bill on the portal and enter its number on the invoice (E-way bill no. field); it prints on the invoice." : "IRN / QR generation needs a GSP / IRP API account — an add-on outside the current scope. This register shows which invoices will need e-invoicing once the add-on is enabled."}</div>
      <div className="card"><table className="t"><thead><tr><th>Date</th><th>Invoice</th><th>Party</th><th>GSTIN</th><th className="num">Amount</th><th>{eway ? "E-way bill no." : "IRN"}</th></tr></thead><tbody>
        {need.map((d) => <tr key={d.id}><td>{fmtDate(d.date)}</td><td><Link href={`/accounts/docs/view/${d.id}`}>{d.number}</Link></td><td>{parties.get(d.partyId)?.name}</td><td className="mono small">{parties.get(d.partyId)?.gstin}</td><td className="num">{inr(d.total)}</td><td>{eway ? d.ewayBillNo ?? <span className="muted">not entered</span> : <span className="muted">add-on not enabled</span>}</td></tr>)}
        {!need.length && <tr><td colSpan={6} className="muted">No invoices.</td></tr>}
      </tbody></table></div>
    </>
  );
}
