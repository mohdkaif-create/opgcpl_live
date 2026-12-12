import Link from "next/link";
import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { D, fmtDate, inWords, inr, toNum } from "@/lib/money";
import { DOC_META, poBilling, slugOf } from "@/server/documents";
import { Badge, PageHead } from "@/components/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
import { cancelDocAction } from "../../../actions";
import RfpPanel from "./RfpPanel";

const n2 = (v: unknown) => toNum(v as never).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export default async function DocView({ params }: { params: Promise<{ id: string }> }) {
  const u = await pagePerm("accounts");
  const d = await db.document.findUnique({ where: { id: (await params).id }, include: { lines: { orderBy: { position: "asc" } } } });
  if (!d) notFound();
  const meta = DOC_META[d.type];
  const [party, biz, allocs, scheme, conv, child] = await Promise.all([
    db.party.findUniqueOrThrow({ where: { id: d.partyId } }), db.setting.findUnique({ where: { key: "business" } }), db.paymentAllocation.findMany({ where: { documentId: d.id }, include: { payment: true } }),
    d.schemeId ? db.scheme.findUnique({ where: { id: d.schemeId } }) : null, d.convertedFromId ? db.document.findUnique({ where: { id: d.convertedFromId } }) : null, db.document.findFirst({ where: { convertedFromId: d.id } }),
  ]);
  const bz = (biz?.value ?? {}) as Record<string, string>;
  // Only a rate demand carries invited parties; everything else skips both queries.
  const [rfpInvites, suppliers] = d.type === "RFP"
    ? await Promise.all([
        db.rfpInvite.findMany({ where: { documentId: d.id }, include: { responses: { orderBy: { revision: "desc" }, take: 1 } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
        db.party.findMany({ where: { type: "SUPPLIER", deletedAt: null }, select: { id: true, name: true, phone: true }, orderBy: { name: "asc" } }),
      ])
    : [[], []];
  const pob = d.type === "PURCHASE_ORDER" ? await poBilling(db, d.id) : null;
  const balance = D(d.total).minus(d.tds).minus(d.paidAmount);
  const taxGroups = Object.values(d.lines.reduce((m, l) => { const k = `${l.hsn ?? "-"}|${toNum(l.taxRate)}`; m[k] = m[k] ?? { hsn: l.hsn ?? "-", rate: toNum(l.taxRate), taxable: 0, tax: 0 }; m[k].taxable += toNum(l.taxable); m[k].tax += toNum(l.taxAmount); return m; }, {} as Record<string, { hsn: string; rate: number; taxable: number; tax: number }>));
  const isIn = meta.partyType === "CUSTOMER";
  return (
    <>
      <div className="no-print">
        <PageHead title={`${meta.title} ${d.number}`} sub={`${party.name} · ${fmtDate(d.date)}`} crumbs={[["Accounts"], [meta.plural, `/accounts/docs/${slugOf(d.type)}`]]}>
          {can(u, "accounts", "create") && meta.convertTo && !["CONVERTED", "CANCELLED"].includes(d.status) && <Link className="btn" href={`/accounts/docs/${slugOf(meta.convertTo)}/new?from=${d.id}`}>{pob ? `Book delivery bill (RA ${pob.bills.length + 1})` : `Convert to ${DOC_META[meta.convertTo].title.toLowerCase()}`}</Link>}
          {can(u, "accounts", "create") && meta.pays && balance.greaterThan(0) && d.status !== "CANCELLED" && <Link className="btn" href={`/accounts/payments/${(d.type === "SALE" || d.type === "PURCHASE_RETURN") ? "in" : "out"}?new=1&party=${d.partyId}&doc=${d.id}`}>Record payment</Link>}
          {can(u, "accounts", "create") && d.type === "SALE" && d.status !== "CANCELLED" && <Link className="btn" href={`/accounts/docs/sret/new?from=${d.id}`}>Sales return</Link>}
          {can(u, "accounts", "delete") && d.status !== "CANCELLED" && <ConfirmButton action={cancelDocAction.bind(null, d.id)} label="Cancel" confirm={`Cancel ${d.number}? Stock and ledger entries are reversed; the document stays in the register as Cancelled.`} reason />}
          <button className="btn p" data-print>🖨 Print / PDF</button>
        </PageHead>
        <div style={{ marginBottom: 10, display: "flex", gap: 10, alignItems: "center" }}><Badge s={d.status} />{conv && <span className="small">Converted from <Link href={`/accounts/docs/view/${conv.id}`}>{conv.number}</Link></span>}{child && !pob && <span className="small">Converted to <Link href={`/accounts/docs/view/${child.id}`}>{child.number}</Link></span>}</div>
        {pob && (
          <div className="card" style={{ marginBottom: 12 }}>
            <b>Billing against this purchase order</b> <span className="small muted">— one purchase invoice per delivery</span>
            <table className="t" style={{ marginTop: 8 }}><thead><tr><th>Item</th><th className="num">Ordered</th><th className="num">Billed</th><th className="num">Balance</th></tr></thead><tbody>
              {pob.lines.map((l, i) => <tr key={i}><td>{l.description}</td><td className="num">{toNum(l.ordered)} {l.unit}</td><td className="num">{toNum(l.billed)}</td><td className="num"><b>{toNum(l.balance)}</b></td></tr>)}
            </tbody></table>
            {pob.bills.length > 0 && <div className="small" style={{ marginTop: 8 }}>{pob.bills.map((b, i) => <span key={b.id}>{i ? " · " : ""}RA {i + 1}: <Link href={`/accounts/docs/view/${b.id}`}>{b.number}</Link> ({inr(b.total)})</span>)}</div>}
          </div>
        )}
      </div>
      <div className="a4">
        {d.status === "CANCELLED" && <div className="stamp">CANCELLED</div>}
        <div className="a4h"><div><h2 style={{ margin: 0 }}>{bz.name}</h2><div className="small">{bz.address}</div><div className="small">GSTIN {bz.gstin} · PAN {bz.pan} · {bz.phone} · {bz.email}</div></div><div style={{ textAlign: "right" }}><div style={{ fontSize: 18, fontWeight: 700, color: "var(--blue)" }}>{meta.title.toUpperCase()}</div><div className="small">No. <b>{d.number}</b></div><div className="small">Date {fmtDate(d.date)}{d.dueDate ? ` · Due ${fmtDate(d.dueDate)}` : ""}</div>{d.reference && <div className="small">Ref {d.reference}</div>}</div></div>
        <div className="a4p"><div><div className="small muted">{isIn ? "BILL TO" : "BILL FROM"}</div><b>{party.name}</b><div className="small">{party.billingAddress}</div><div className="small">{party.gstin ? `GSTIN ${party.gstin}` : "Unregistered"} · {party.state} · {party.phone}</div></div>
          <div className="small">Place of supply: <b>{d.placeOfSupply ?? "—"}</b>{scheme && <><br />Project: <b>{scheme.name}</b></>}{d.ewayBillNo && <><br />E-way bill: {d.ewayBillNo}</>}{d.vehicleNo && <><br />Vehicle: {d.vehicleNo}</>}</div></div>
        <table className="t a4t"><thead><tr><th>#</th><th>Item</th><th>HSN</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Disc</th><th className="num">Taxable</th><th className="num">GST</th><th className="num">Amount</th></tr></thead><tbody>
          {d.lines.map((l, i) => <tr key={l.id}><td>{i + 1}</td><td>{l.description}{l.details ? <div className="small muted" style={{ whiteSpace: "pre-wrap" }}>{l.details}</div> : null}</td><td>{l.hsn}</td><td className="num">{toNum(l.qty)} {l.unit}</td><td className="num">{n2(l.rate)}</td><td className="num">{toNum(l.discountPct) ? `${toNum(l.discountPct)}%` : ""}</td><td className="num">{n2(l.taxable)}</td><td className="num">{n2(l.taxAmount)}<div className="small muted">{toNum(l.taxRate)}%</div></td><td className="num">{n2(l.amount)}</td></tr>)}
        </tbody></table>
        <div className="a4f">
          <div>
            <table className="t" style={{ fontSize: 11 }}><thead><tr><th>HSN</th><th className="num">Taxable</th>{d.interState ? <th className="num">IGST</th> : <><th className="num">CGST</th><th className="num">SGST</th></>}</tr></thead><tbody>{taxGroups.map((g) => <tr key={g.hsn + g.rate}><td>{g.hsn} @{g.rate}%</td><td className="num">{n2(g.taxable)}</td>{d.interState ? <td className="num">{n2(g.tax)}</td> : <><td className="num">{n2(g.tax / 2)}</td><td className="num">{n2(g.tax / 2)}</td></>}</tr>)}</tbody></table>
            <div className="small" style={{ marginTop: 8 }}><b>Amount in words:</b> {inWords(toNum(d.total))}</div>
            {d.notes && <div className="small" style={{ marginTop: 8, whiteSpace: "pre-wrap" }}><b>Notes:</b> {d.notes}</div>}
            {d.terms && <div className="small" style={{ marginTop: 8, whiteSpace: "pre-wrap" }}><b>Terms:</b><br />{d.terms}</div>}
            {isIn && bz.bank && <div className="small" style={{ marginTop: 8 }}><b>Bank:</b> {bz.bank}{bz.upi ? ` · UPI ${bz.upi}` : ""}</div>}
          </div>
          <div>
            <table className="t"><tbody>
              <tr><td>Taxable amount</td><td className="num">{n2(d.subtotal)}</td></tr>
              {toNum(d.charges) > 0 && <tr><td>{d.chargesLabel ?? "Charges"}</td><td className="num">{n2(d.charges)}</td></tr>}
              {toNum(d.discountTotal) > 0 && <tr><td>Discount</td><td className="num">− {n2(d.discountTotal)}</td></tr>}
              {d.interState ? <tr><td>IGST</td><td className="num">{n2(d.igst)}</td></tr> : <><tr><td>CGST</td><td className="num">{n2(d.cgst)}</td></tr><tr><td>SGST</td><td className="num">{n2(d.sgst)}</td></tr></>}
              {toNum(d.tcs) > 0 && <tr><td>TCS</td><td className="num">{n2(d.tcs)}</td></tr>}
              {toNum(d.roundOff) !== 0 && <tr><td>Round off</td><td className="num">{n2(d.roundOff)}</td></tr>}
              <tr><td><b>Total</b></td><td className="num"><b>₹{n2(d.total)}</b></td></tr>
              {toNum(d.tds) > 0 && <tr><td>TDS</td><td className="num">− {n2(d.tds)}</td></tr>}
              {meta.pays && <><tr><td>{isIn ? "Received" : "Paid"}</td><td className="num">{n2(d.paidAmount)}</td></tr><tr><td><b>Balance</b></td><td className="num"><b>₹{n2(balance)}</b></td></tr></>}
            </tbody></table>
            <div style={{ textAlign: "right", marginTop: 40 }} className="small">For {bz.name}<br /><br /><br />Authorised Signatory</div>
          </div>
        </div>
      </div>
      {d.type === "RFP" && can(u, "accounts", "create") && (
        <div className="no-print">
          <RfpPanel
            documentId={d.id}
            rfpNo={d.number}
            company={bz.name ?? "O.P. Gupta Constructions Pvt. Ltd."}
            parties={suppliers}
            invites={rfpInvites.map((i) => ({
              id: i.id, name: i.name, mobile: i.mobile, token: i.token, status: i.status,
              revisions: i.responses.length ? i.responses[0].revision : 0,
              latestTotal: i.responses.length ? toNum(i.responses[0].total) : null,
              submittedAt: i.responses.length ? i.responses[0].submittedAt.toISOString() : null,
            }))}
          />
          {rfpInvites.some((i) => i.responses.length > 0) && (
            <div style={{ marginTop: 10 }}><Link className="btn p" href={`/accounts/rfp/${d.id}/compare`}>See rate comparison →</Link></div>
          )}
        </div>
      )}
      {allocs.length > 0 && <div className="card no-print" style={{ marginTop: 14, maxWidth: 820 }}><div className="ch"><h3>Payments</h3></div><table className="t"><tbody>{allocs.map((a) => <tr key={a.id}><td>{a.payment.number}</td><td>{fmtDate(a.payment.date)}</td><td>{a.payment.mode}</td><td className="num">{inr(a.amount)}</td></tr>)}</tbody></table></div>}
    </>
  );
}
