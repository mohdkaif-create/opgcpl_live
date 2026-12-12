import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHead } from "@/components/ui";
import { ActionForm, Field, Sec, Submit } from "@/components/forms";
import { DOC_META } from "@/server/documents";
import { saveBusiness } from "../actions";

const STATES = ["Andhra Pradesh", "Bihar", "Chhattisgarh", "Delhi", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Odisha", "Punjab", "Rajasthan", "Tamil Nadu", "Telangana", "Uttar Pradesh", "Uttarakhand", "West Bengal"];
export default async function Settings() {
  const u = await pagePerm("accounts");
  const s = ((await db.setting.findUnique({ where: { key: "business" } }))?.value ?? {}) as Record<string, string>;
  const series = await db.numberSeries.findMany({ orderBy: { key: "asc" } });
  return (
    <>
      <PageHead title="Accounts Settings" sub="Business profile printed on invoices · numbering series" crumbs={[["Accounts"]]} />
      <div className="grid g21">
        <div className="card"><div className="ch"><h3>Business profile</h3></div><div className="cb">
          <ActionForm action={saveBusiness} className="form c2" footer={can(u, "accounts", "approve") ? <div style={{ marginTop: 12 }}><Submit>Save profile</Submit></div> : <div className="note i" style={{ marginTop: 12 }}>Read only</div>}>
            <Field name="name" label="Business name" required full defaultValue={s.name} /><Field name="address" label="Address" full defaultValue={s.address} />
            <Field name="gstin" label="GSTIN" defaultValue={s.gstin} /><Field name="pan" label="PAN" defaultValue={s.pan} />
            <Field name="state" label="State (decides CGST+SGST vs IGST)" type="select" options={STATES} defaultValue={s.state} /><Field name="phone" label="Phone" defaultValue={s.phone} />
            <Field name="email" label="Email" type="email" defaultValue={s.email} /><Field name="upi" label="UPI ID (printed on bills)" defaultValue={s.upi} />
            <Field name="bank" label="Bank details (printed on invoices)" full defaultValue={s.bank} />
            <Sec>Invoice</Sec>
            <Field name="theme" label="Invoice theme" type="select" options={["Classic", "Modern", "Compact"]} defaultValue={s.theme ?? "Classic"} />
            <Field name="terms" label="Default terms & conditions" type="textarea" full defaultValue={s.terms} />
          </ActionForm></div></div>
        <div className="card"><div className="ch"><h3>Numbering</h3></div><div className="cb small">
          <table className="t"><thead><tr><th>Document</th><th>Prefix</th></tr></thead><tbody>{Object.values(DOC_META).map((m) => <tr key={m.prefix}><td>{m.title}</td><td className="mono">{m.prefix}/YYYY-YY/0001</td></tr>)}</tbody></table>
          <div style={{ marginTop: 10 }} className="muted">Numbers reset each financial year and are allocated inside the saving transaction (no gaps or duplicates under concurrent use). A custom number can be typed on the invoice; duplicates are rejected.</div>
          <h4 style={{ margin: "14px 0 6px" }}>Current counters</h4><table className="t"><tbody>{series.slice(0, 30).map((x) => <tr key={x.key}><td className="mono">{x.key}</td><td className="num">next {x.next}</td></tr>)}</tbody></table>
        </div></div>
      </div>
    </>
  );
}
