import Link from "next/link";
import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { D, fmtDate, inr, toNum } from "@/lib/money";
import { maskPhone } from "@/lib/constants";
import { DOC_META } from "@/server/documents";
import { Badge, KV, PageHead } from "@/components/ui";

export default async function PartyLedger({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const u = await pagePerm("accounts");
  const p = await db.party.findUnique({ where: { id: (await params).id } });
  if (!p) notFound();
  const sp = await searchParams;
  const from = sp.from ? new Date(sp.from) : null, to = sp.to ? new Date(sp.to) : null;
  const [lines, docs, pays] = await Promise.all([
    db.journalLine.findMany({ where: { partyId: p.id }, include: { entry: true }, orderBy: [{ entry: { date: "asc" } }, { entry: { createdAt: "asc" } }] }),
    db.document.findMany({ where: { partyId: p.id }, orderBy: { date: "desc" }, take: 50 }), db.payment.findMany({ where: { partyId: p.id }, orderBy: { date: "desc" }, take: 50 }),
  ]);
  let run = D(p.openingBalance);
  const before = lines.filter((l) => from && l.entry.date < from); for (const l of before) run = run.plus(l.debit).minus(l.credit);
  const opening = run;
  const shown = lines.filter((l) => (!from || l.entry.date >= from) && (!to || l.entry.date <= to)).map((l) => { run = run.plus(l.debit).minus(l.credit); return { ...l, bal: run }; });
  const sideTxt = (b: ReturnType<typeof D>) => (b.isZero() ? "" : b.greaterThan(0) ? " Dr" : " Cr");
  const isCust = p.type === "CUSTOMER";
  return (
    <>
      <PageHead title={p.name} sub={`${p.type.toLowerCase()} · ${p.category ?? ""} ${p.gstin ? "· GSTIN " + p.gstin : ""}`} crumbs={[["Accounts"], ["Parties", "/accounts/parties"]]}>
        {can(u, "accounts", "create") && <><Link className="btn" href={`/accounts/payments/${isCust ? "in" : "out"}?new=1&party=${p.id}`}>{isCust ? "Receive payment" : "Make payment"}</Link><Link className="btn p" href={`/accounts/docs/${isCust ? "sale" : "pur"}/new?party=${p.id}`}>+ {isCust ? "Sales invoice" : "Purchase"}</Link></>}
        <button className="btn" data-print>🖨 Statement</button><Link className="btn" href={`/r/parties/${p.id}`}>Edit</Link>
      </PageHead>
      <div className="grid g21">
        <div className="card"><div className="ch"><h3>Ledger statement</h3><div className="grow" /><form className="no-print" style={{ display: "flex", gap: 6 }}><input className="input" type="date" name="from" defaultValue={sp.from} /><input className="input" type="date" name="to" defaultValue={sp.to} /><button className="btn sm">Apply</button></form></div>
          <div className="tw"><table className="t"><thead><tr><th>Date</th><th>Voucher</th><th>Particulars</th><th className="num">Debit</th><th className="num">Credit</th><th className="num">Balance</th></tr></thead><tbody>
            <tr><td colSpan={5}><b>Opening balance</b></td><td className="num"><b>{inr(opening.abs())}{sideTxt(opening)}</b></td></tr>
            {shown.map((l) => <tr key={l.id} className={l.entry.status === "REVERSED" ? "muted" : ""}><td className="nw">{fmtDate(l.entry.date)}</td><td className="mono small">{l.entry.voucherNo}</td><td>{l.entry.voucherType}<div className="small muted">{l.entry.narration}</div></td><td className="num">{toNum(l.debit) ? inr(l.debit) : ""}</td><td className="num">{toNum(l.credit) ? inr(l.credit) : ""}</td><td className="num">{inr(l.bal.abs())}{sideTxt(l.bal)}</td></tr>)}
            <tr><td colSpan={5}><b>Closing balance</b></td><td className="num"><b>{inr(run.abs())}{sideTxt(run)}</b></td></tr>
          </tbody></table></div></div>
        <div>
          <div className="card cb"><KV items={[["Balance", <b key="b" style={{ color: run.greaterThan(0) ? "var(--green)" : run.lessThan(0) ? "var(--red)" : undefined }}>{inr(run.abs())} {run.greaterThan(0) ? "to collect" : run.lessThan(0) ? "to pay" : ""}</b>], ["Mobile", maskPhone(p.phone, u.viewPersonal)], ["Email", p.email], ["State", p.state], ["Credit days", p.creditDays], ["Billing address", p.billingAddress]]} /></div>
          <div className="card no-print" style={{ marginTop: 14 }}><div className="ch"><h3>Documents</h3></div><ul className="list" style={{ maxHeight: 260, overflow: "auto" }}>{docs.map((d) => <li key={d.id}><Link className="grow" href={`/accounts/docs/view/${d.id}`}>{d.number}<div className="small muted">{DOC_META[d.type].title} · {fmtDate(d.date)}</div></Link><span className="num">{inr(d.total)}</span> <Badge s={d.status} /></li>)}{!docs.length && <li className="muted">None</li>}</ul></div>
          <div className="card no-print" style={{ marginTop: 14 }}><div className="ch"><h3>Payments</h3></div><ul className="list">{pays.map((x) => <li key={x.id}><span className="grow">{x.number}<div className="small muted">{fmtDate(x.date)} · {x.mode}</div></span>{inr(x.amount)}</li>)}{!pays.length && <li className="muted">None</li>}</ul></div>
        </div>
      </div>
    </>
  );
}
