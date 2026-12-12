import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { D, fmtDate, inr, toNum } from "@/lib/money";
import { bankBalances } from "@/server/acc-queries";
import { Badge, Kpis, PageHead } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { ConfirmButton } from "@/components/ConfirmButton";
import { addBankAccount, cashAdjust, chequeStatus, saveCheque } from "../actions";

export default async function CashBank({ searchParams }: { searchParams: Promise<{ a?: string; tab?: string; form?: string }> }) {
  const u = await pagePerm("accounts");
  const sp = await searchParams; const banks = await bankBalances();
  const sel = banks.find((b) => b.id === sp.a) ?? banks[0];
  const tab = sp.tab ?? "book";
  const [lines, cheques] = await Promise.all([sel ? db.journalLine.findMany({ where: { accountId: sel.ledgerAccountId }, include: { entry: true }, orderBy: [{ entry: { date: "desc" } }, { entry: { createdAt: "desc" } }], take: 200 }) : [], db.cheque.findMany({ orderBy: { date: "desc" } })]);
  let run = sel?.balance ?? D(0);
  const withBal = lines.map((l) => { const b = run; run = run.minus(l.debit).plus(l.credit); return { ...l, bal: b }; });
  const total = banks.reduce((t, b) => t.plus(b.balance), D(0));
  const cash = banks.filter((b) => b.type === "CASH").reduce((t, b) => t.plus(b.balance), D(0));
  const create = can(u, "accounts", "create");
  const opts = banks.map((b) => [b.id, b.name] as [string, string]);
  return (
    <>
      <PageHead title="Cash & Bank" sub="Cash in hand, bank and UPI accounts · every entry comes from a posted voucher" crumbs={[["Accounts"]]}>
        {create && <><Link className="btn" href="/accounts/cash-bank?form=adjust">Add / reduce money</Link><Link className="btn" href="/accounts/cash-bank?form=transfer">Transfer</Link></>}
        {can(u, "accounts", "approve") && <Link className="btn p" href="/accounts/cash-bank?form=account">+ Add account</Link>}
      </PageHead>
      {sp.form && create && <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>{sp.form === "account" ? "Add bank / cash account" : sp.form === "transfer" ? "Transfer between accounts" : sp.form === "cheque" ? "Record cheque" : "Add / reduce money"}</h3><div className="grow" /><Link className="btn sm" href="/accounts/cash-bank">Close</Link></div><div className="cb">
        {sp.form === "account" ? <ActionForm action={addBankAccount} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Add account</Submit></div>}>
          <Field name="name" label="Account name" required placeholder="e.g. HDFC Current A/c" /><Field name="type" label="Type" type="select" required options={["BANK", "CASH", "UPI"]} defaultValue="BANK" />
          <Field name="accountNo" label="Account no. / UPI ID" /><Field name="ifsc" label="IFSC" /><Field name="opening" label="Opening balance (₹)" type="number" min={0} defaultValue={0} /><Field name="date" label="As of" type="date" required defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })} />
        </ActionForm> : sp.form === "cheque" ? <ActionForm action={saveCheque} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Save cheque</Submit></div>}>
          <Field name="type" label="Type" type="select" required options={["RECEIVED", "ISSUED"]} /><Field name="number" label="Cheque no." required /><Field name="date" label="Cheque date" type="date" required />
          <Field name="partyName" label="Party" required /><Field name="amount" label="Amount (₹)" type="number" required min={0} /><Field name="bank" label="Bank" />
        </ActionForm> : <ActionForm action={cashAdjust} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Save</Submit></div>}>
          {sp.form === "transfer" ? <><input type="hidden" name="kind" value="TRANSFER" /><Field name="bankAccountId" label="From account" type="select" required options={opts} /><Field name="toAccountId" label="To account" type="select" required options={opts} /></>
            : <><Field name="kind" label="Add / reduce" type="select" required options={[["ADD", "Add money (capital introduced)"], ["REDUCE", "Reduce money (drawings / withdrawal)"]]} /><Field name="bankAccountId" label="Account" type="select" required options={opts} /></>}
          <Field name="amount" label="Amount (₹)" type="number" required min={0} /><Field name="date" label="Date" type="date" required defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })} /><Field name="notes" label="Remarks" required full />
        </ActionForm>}
      </div></div>}
      <Kpis cols={3} items={[{ k: "Total balance", v: inr(total) }, { k: "Cash in hand", v: inr(cash) }, { k: "Bank + UPI", v: inr(total.minus(cash)) }]} />
      <div className="tabs"><Link href="/accounts/cash-bank" className={tab === "book" ? "on" : ""}>Accounts &amp; book</Link><Link href="/accounts/cash-bank?tab=cheques" className={tab === "cheques" ? "on" : ""}>Cheques ({cheques.filter((c) => c.status === "OPEN").length} open)</Link></div>
      {tab === "book" ? <div className="grid" style={{ gridTemplateColumns: "280px 1fr", gap: 14 }}>
        <div className="card"><ul className="list">{banks.map((b) => <li key={b.id} style={b.id === sel?.id ? { background: "var(--blue-50)" } : undefined}><Link className="grow" href={`/accounts/cash-bank?a=${b.id}`} style={{ color: "inherit" }}><b>{b.name}</b><div className="small muted">{b.type}{b.accountNo ? ` · ${b.accountNo}` : ""}</div></Link><b className="num">{inr(b.balance)}</b></li>)}</ul></div>
        <div className="card"><div className="ch"><h3>{sel?.name} — book</h3><div className="grow" /><span className="small muted">latest 200 entries</span></div><div className="tw"><table className="t"><thead><tr><th>Date</th><th>Voucher</th><th>Particulars</th><th className="num">In</th><th className="num">Out</th><th className="num">Balance</th></tr></thead><tbody>
          {withBal.map((l) => <tr key={l.id}><td className="nw">{fmtDate(l.entry.date)}</td><td className="mono small">{l.entry.voucherNo}</td><td>{l.entry.voucherType}<div className="small muted">{l.entry.narration}</div></td><td className="num" style={{ color: "var(--green)" }}>{toNum(l.debit) ? inr(l.debit) : ""}</td><td className="num" style={{ color: "var(--red)" }}>{toNum(l.credit) ? inr(l.credit) : ""}</td><td className="num">{inr(l.bal)}</td></tr>)}
        </tbody></table></div></div>
      </div> : <div className="card"><div className="ch"><h3>Cheques</h3><div className="grow" />{create && <Link className="btn sm" href="/accounts/cash-bank?tab=cheques&form=cheque">+ Record cheque</Link>}</div><table className="t"><thead><tr><th>Date</th><th>No.</th><th>Type</th><th>Party</th><th>Bank</th><th className="num">Amount</th><th>Status</th><th></th></tr></thead><tbody>
        {cheques.map((c) => <tr key={c.id}><td>{fmtDate(c.date)}</td><td className="mono">{c.number}</td><td>{c.type.toLowerCase()}</td><td>{c.partyName}</td><td>{c.bank}</td><td className="num">{inr(c.amount)}</td><td><Badge s={c.status} /></td><td>{can(u, "accounts", "edit") && ["OPEN", "DEPOSITED"].includes(c.status) && <div style={{ display: "flex", gap: 4 }}>{c.status === "OPEN" && c.type === "RECEIVED" && <ConfirmButton className="btn sm" action={chequeStatus.bind(null, c.id, "DEPOSITED")} label="Deposited" confirm={`Mark cheque ${c.number} deposited?`} />}<ConfirmButton className="btn sm g" action={chequeStatus.bind(null, c.id, "CLEARED")} label="Cleared" confirm={`Mark cheque ${c.number} cleared?`} /><ConfirmButton action={chequeStatus.bind(null, c.id, "BOUNCED")} label="Bounced" confirm={`Mark cheque ${c.number} bounced?`} /></div>}</td></tr>)}
      </tbody></table></div>}
    </>
  );
}
