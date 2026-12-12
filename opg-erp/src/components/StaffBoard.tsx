import Link from "next/link";
import { can, type CurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { D, inr, toNum } from "@/lib/money";
import { PAYMENT_MODES } from "@/lib/constants";
import { Kpis } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { payStaff, saveAttendance } from "@/app/(app)/accounts/actions";

const ST = [["P", "Present"], ["A", "Absent"], ["HD", "Half day"], ["L", "Leave"], ["H", "Holiday"]];
const W: Record<string, number> = { P: 1, HD: 0.5, H: 1, L: 0, A: 0 };
/** Attendance grid + payroll for STAFF (Accounts) or LABOUR (Site Operations). Payable = salary × paid days / days in month (monthly) or rate × paid days (daily). */
export default async function StaffBoard({ u, kind, base, sp }: { u: CurrentUser; kind: "STAFF" | "LABOUR"; base: string; sp: { tab?: string; date?: string; month?: string; pay?: string } }) {
  const tab = sp.tab ?? "att"; const date = sp.date ?? new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const month = sp.month ?? date.slice(0, 7); const ms = new Date(month + "-01"); const me = new Date(ms); me.setMonth(me.getMonth() + 1);
  const dim = Math.round((me.getTime() - ms.getTime()) / 864e5);
  const staff = await db.staff.findMany({ where: { kind, status: "ACTIVE" }, orderBy: [{ gang: "asc" }, { name: "asc" }] });
  const ids = staff.map((s) => s.id);
  const [day, monthAtt, paid, banks] = await Promise.all([db.attendance.findMany({ where: { staffId: { in: ids }, date: new Date(date) } }), db.attendance.findMany({ where: { staffId: { in: ids }, date: { gte: ms, lt: me } } }), db.payment.groupBy({ by: ["staffId"], where: { staffId: { in: ids }, direction: "OUT", paymentHead: { startsWith: "Salary " + month } }, _sum: { amount: true } }), db.bankAccount.findMany({ orderBy: { name: "asc" } })]);
  const dayOf = (id: string) => day.find((a) => a.staffId === id);
  const roll = staff.map((s) => {
    const att = monthAtt.filter((a) => a.staffId === s.id); const days = att.reduce((t, a) => t + (W[a.status] ?? 0), 0); const ot = att.reduce((t, a) => t + toNum(a.overtimeHours), 0);
    const gross = s.salaryType === "MONTHLY" ? D(s.salary).times(days).div(dim) : s.salaryType === "HOURLY" ? D(s.salary).times(days * 8) : D(s.salary).times(days);
    const p = D(paid.find((x) => x.staffId === s.id)?._sum.amount ?? 0);
    return { s, days, ot, gross: gross.toDecimalPlaces(0), paid: p, att };
  });
  const present = day.filter((a) => a.status === "P").length;
  const sel = sp.pay ? staff.find((s) => s.id === sp.pay) : null; const selRoll = sel ? roll.find((r) => r.s.id === sel.id) : null;
  const q = (o: Record<string, string>) => `${base}?${new URLSearchParams({ tab, date, month, ...o })}`;
  return (
    <>
      <Kpis items={[{ k: kind === "LABOUR" ? "Labour on roll" : "Staff", v: staff.length }, { k: `Present ${date}`, v: present, color: "var(--green)" }, { k: `Payable ${month}`, v: inr(roll.reduce((t, r) => t.plus(r.gross), D(0))) }, { k: "Advances outstanding", v: inr(staff.reduce((t, s) => t.plus(s.advance), D(0))), color: "var(--amber)" }]} />
      <div className="tabs"><Link href={q({ tab: "att" })} className={tab === "att" ? "on" : ""}>Daily attendance</Link><Link href={q({ tab: "month" })} className={tab === "month" ? "on" : ""}>Monthly register</Link><Link href={q({ tab: "pay" })} className={tab === "pay" ? "on" : ""}>Payroll</Link></div>
      {sel && selRoll && can(u, "staff", "create") && <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Pay {sel.name}</h3><div className="grow" /><Link className="btn sm" href={q({ tab: "pay" })}>Close</Link></div><div className="cb">
        <div className="small" style={{ marginBottom: 10 }}>{month}: {selRoll.days} paid days · gross {inr(selRoll.gross)} · already paid {inr(selRoll.paid)} · advance outstanding {inr(sel.advance)}</div>
        <ActionForm action={payStaff} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Pay</Submit></div>}>
          <input type="hidden" name="staffId" value={sel.id} /><input type="hidden" name="back" value={base} /><input type="hidden" name="month" value={month} />
          <Field name="kind" label="Payment" type="select" required options={[["SALARY", `Salary ${month}`], ["ADVANCE", "Advance"]]} defaultValue="SALARY" />
          <Field name="amount" label="Amount paid (₹)" type="number" required min={0} defaultValue={Math.max(0, selRoll.gross.minus(selRoll.paid).toNumber())} />
          <Field name="recoverAdvance" label="Advance recovered (₹)" type="number" min={0} defaultValue={0} hint="Reduces outstanding advance" />
          <Field name="mode" label="Mode" type="select" required options={PAYMENT_MODES} defaultValue="Cash" /><Field name="bankAccountId" label="Paid from" type="select" required options={banks.map((b) => [b.id, b.name])} defaultValue={banks.find((b) => b.type === "CASH")?.id} />
          <Field name="date" label="Date" type="date" required defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })} />
        </ActionForm></div></div>}
      {tab === "att" && <div className="card"><div className="ch"><h3>Attendance · {date}</h3><div className="grow" /><form method="get" style={{ display: "flex", gap: 6 }}><input type="hidden" name="tab" value="att" /><input className="input" type="date" name="date" defaultValue={date} max={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })} /><button className="btn sm">Go</button></form></div>
        <ActionForm action={saveAttendance} className="" footer={can(u, "staff", "edit") ? <div className="mf"><Submit>Save attendance</Submit></div> : null}>
          <input type="hidden" name="date" value={date} /><input type="hidden" name="back" value={base} />
          <div className="tw"><table className="t"><thead><tr><th>Code</th><th>Name</th><th>{kind === "LABOUR" ? "Team" : "Role"}</th>{ST.map(([k, l]) => <th key={k} className="num" title={l}>{k}</th>)}<th className="num">OT hrs</th></tr></thead><tbody>
            {staff.map((s) => { const a = dayOf(s.id); return <tr key={s.id}><td className="mono small">{s.code}</td><td>{s.name}</td><td>{kind === "LABOUR" ? s.gang : s.role}</td>{ST.map(([k]) => <td key={k} className="num"><input type="radio" name={`st_${s.id}`} value={k} defaultChecked={a ? a.status === k : k === "P"} /></td>)}<td className="num"><input className="input num" style={{ width: 60 }} type="number" min={0} max={12} step="0.5" name={`ot_${s.id}`} defaultValue={a ? toNum(a.overtimeHours) : 0} /></td></tr>; })}
          </tbody></table></div>
        </ActionForm></div>}
      {tab === "month" && <div className="card"><div className="ch"><h3>Monthly register · {month}</h3><div className="grow" /><form method="get" style={{ display: "flex", gap: 6 }}><input type="hidden" name="tab" value="month" /><input className="input" type="month" name="month" defaultValue={month} /><button className="btn sm">Go</button></form></div>
        <div className="tw"><table className="t" style={{ fontSize: 11 }}><thead><tr><th>Name</th>{Array.from({ length: dim }, (_, i) => <th key={i}>{i + 1}</th>)}<th className="num">Days</th></tr></thead><tbody>
          {roll.map((r) => <tr key={r.s.id}><td className="nw">{r.s.name}</td>{Array.from({ length: dim }, (_, i) => { const a = r.att.find((x) => x.date.getUTCDate() === i + 1); return <td key={i} style={{ color: a?.status === "A" ? "var(--red)" : a?.status === "P" ? "var(--green)" : undefined }}>{a?.status ?? "·"}</td>; })}<td className="num"><b>{r.days}</b></td></tr>)}
        </tbody></table></div></div>}
      {tab === "pay" && <div className="card"><div className="ch"><h3>Payroll · {month}</h3><div className="grow" /><form method="get" style={{ display: "flex", gap: 6 }}><input type="hidden" name="tab" value="pay" /><input className="input" type="month" name="month" defaultValue={month} /><button className="btn sm">Go</button></form></div>
        <div className="tw"><table className="t"><thead><tr><th>Name</th><th>Type</th><th className="num">Rate</th><th className="num">Paid days</th><th className="num">OT hrs</th><th className="num">Gross</th><th className="num">Paid</th><th className="num">Balance</th><th className="num">Advance</th><th></th></tr></thead><tbody>
          {roll.map((r) => <tr key={r.s.id}><td>{r.s.name}<div className="small muted">{r.s.code}</div></td><td>{r.s.salaryType.toLowerCase()}</td><td className="num">{inr(r.s.salary)}</td><td className="num">{r.days}</td><td className="num">{r.ot || ""}</td><td className="num"><b>{inr(r.gross)}</b></td><td className="num">{inr(r.paid)}</td><td className="num">{inr(r.gross.minus(r.paid))}</td><td className="num">{toNum(r.s.advance) ? inr(r.s.advance) : ""}</td><td>{can(u, "staff", "create") && <Link className="btn sm" href={q({ tab: "pay", pay: r.s.id })}>Pay</Link>}</td></tr>)}
        </tbody></table></div><div className="cb small muted">Overtime is recorded for reference; OT pay rules are configurable once confirmed by the client.</div></div>}
    </>
  );
}
