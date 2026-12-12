import Link from "next/link";
import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { D, fmtDate, inr } from "@/lib/money";
import { partyBalances } from "@/lib/posting";
import { PAYMENT_MODES } from "@/lib/constants";
import { Kpis, PageHead } from "@/components/ui";
import { DataTable, dateRange, listParams, type SP } from "@/components/table";
import { ActionForm, Field, Submit } from "@/components/forms";
import { savePayment } from "../../actions";

export default async function Payments({ params, searchParams }: { params: Promise<{ dir: string }>; searchParams: Promise<SP & { new?: string; party?: string; doc?: string }> }) {
  const u = await pagePerm("accounts");
  const dirS = (await params).dir; if (!["in", "out"].includes(dirS)) notFound();
  const dir = dirS === "in" ? "IN" : "OUT"; const sp = await searchParams; const p = listParams(sp);
  const where = { direction: dir, partyId: { not: null }, ...(dateRange(p) ? { date: dateRange(p) } : {}), ...(p.f("mode") ? { mode: p.f("mode") } : {}), ...(p.q ? { OR: [{ number: { contains: p.q, mode: "insensitive" as const } }, { reference: { contains: p.q, mode: "insensitive" as const } }] } : {}) };
  const [rows, total, sum, parties, banks] = await Promise.all([db.payment.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip: (p.page - 1) * p.size, take: p.size, include: { allocations: true } }), db.payment.count({ where }), db.payment.aggregate({ where, _sum: { amount: true } }), db.party.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }), db.bankAccount.findMany({ orderBy: { name: "asc" } })]);
  const pn = new Map(parties.map((x) => [x.id, x.name])); const bn = new Map(banks.map((b) => [b.id, b.name]));
  const showNew = sp.new && can(u, "accounts", "create");
  const party = showNew && sp.party ? parties.find((x) => x.id === sp.party) : null;
  const openDocs = party ? await db.document.findMany({ where: { partyId: party.id, type: { in: dir === "IN" ? ["SALE", "PURCHASE_RETURN"] : ["PURCHASE", "SALE_RETURN"] }, status: { in: ["UNPAID", "PARTIALLY_PAID"] } }, orderBy: { date: "asc" } }) : [];
  const bal = party ? (await partyBalances(db, [party.id])).get(party.id) ?? D(0) : D(0);
  const pref = sp.doc ? openDocs.find((d) => d.id === sp.doc) : null;
  const due = (d: (typeof openDocs)[number]) => D(d.total).minus(d.tds).minus(d.paidAmount);
  const title = dir === "IN" ? "Payment In" : "Payment Out";
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title={title} sub={dir === "IN" ? "Money received from customers · settles invoices oldest first unless allocated" : "Money paid to suppliers / contractors"} crumbs={[["Accounts"]]}>{can(u, "accounts", "create") && <Link className="btn p" href={`/accounts/payments/${dirS}?new=1`}>+ {title}</Link>}</PageHead>
      {showNew && (
        <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Record {title.toLowerCase()}</h3><div className="grow" /><Link className="btn sm" href={`/accounts/payments/${dirS}`}>Close</Link></div><div className="cb">
          <form method="get" className="form c3" style={{ marginBottom: 12 }}><input type="hidden" name="new" value="1" />
            <div className="f"><label>Party <span className="req">*</span></label><select className="select" name="party" defaultValue={party?.id ?? ""}><option value="">Select party…</option>{parties.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.type.toLowerCase()})</option>)}</select></div>
            <div className="f" style={{ alignSelf: "end" }}><button className="btn">Load open invoices</button></div></form>
          {party && <>
            <div className="small" style={{ marginBottom: 10 }}>Balance: <b style={{ color: bal.greaterThan(0) ? "var(--green)" : "var(--red)" }}>{inr(bal.abs())} {bal.greaterThan(0) ? "to collect" : bal.lessThan(0) ? "to pay" : ""}</b></div>
            <ActionForm action={savePayment.bind(null, dir)} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Save {title.toLowerCase()}</Submit></div>}>
              <input type="hidden" name="partyId" value={party.id} />
              <Field name="amount" label="Amount (₹)" type="number" required min={0} defaultValue={pref ? due(pref).toNumber() : undefined} />
              <Field name="date" label="Date" type="date" required defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })} />
              <Field name="mode" label="Payment mode" type="select" required options={PAYMENT_MODES} defaultValue="Bank transfer" />
              <Field name="bankAccountId" label={dir === "IN" ? "Deposit to" : "Paid from"} type="select" required options={banks.map((b) => [b.id, b.name])} />
              <Field name="reference" label="Reference / UTR / cheque no." /><Field name="notes" label="Notes" />
              {openDocs.length > 0 && <div className="full"><div className="small muted" style={{ marginBottom: 4 }}>Allocate against invoices (leave blank to settle oldest first automatically)</div>
                <table className="t"><thead><tr><th>Invoice</th><th>Date</th><th className="num">Total</th><th className="num">Balance</th><th className="num">Allocate</th></tr></thead><tbody>{openDocs.map((d) => <tr key={d.id}><td>{d.number}</td><td>{fmtDate(d.date)}</td><td className="num">{inr(d.total)}</td><td className="num">{inr(due(d))}</td><td className="num"><input className="input num" style={{ width: 110 }} type="number" min={0} step="any" name={`alloc_${d.id}`} defaultValue={pref?.id === d.id ? due(d).toNumber() : undefined} /></td></tr>)}</tbody></table></div>}
            </ActionForm>
          </>}
        </div></div>
      )}
      <Kpis cols={3} items={[{ k: "Total", v: inr(sum._sum.amount ?? 0), s: `${total} payments` }, { k: "This month", v: inr(rows.filter((r) => r.date >= new Date(new Date().toISOString().slice(0, 7) + "-01")).reduce((t, r) => t.plus(r.amount), D(0))) }, { k: dir === "IN" ? "Customers" : "Suppliers", v: new Set(rows.map((r) => r.partyId)).size }]} />
      <DataTable<R> sp={sp} rows={rows} total={total} dates exportKey={`payments-${dirS}`} ph="Search number, reference…" filters={[{ name: "mode", label: "Mode", options: PAYMENT_MODES }]}
        cols={[{ h: "Date", nw: true, r: (r) => fmtDate(r.date) }, { h: "Number", r: (r) => <b>{r.number}</b> }, { h: "Party", r: (r) => <Link href={`/accounts/parties/${r.partyId}`}>{pn.get(r.partyId!)}</Link> }, { h: "Mode", r: (r) => r.mode }, { h: "Account", r: (r) => bn.get(r.bankAccountId) }, { h: "Reference", r: (r) => r.reference }, { h: "Settled", r: (r) => <span className="small">{r.allocations.length ? `${r.allocations.length} invoice(s)` : "advance"}</span> }, { h: "Amount", num: true, r: (r) => <b>{inr(r.amount)}</b> }]} />
    </>
  );
}
