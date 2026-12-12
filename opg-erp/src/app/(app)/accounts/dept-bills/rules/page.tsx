import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { lookups } from "@/lib/masters";
import { Note, PageHead } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { deleteRule, saveRule } from "../actions";

export default async function Rules() {
  const u = await pagePerm("accounts");
  const [rules, L] = await Promise.all([
    db.deductionRule.findMany({ orderBy: [{ state: "asc" }, { head: "asc" }] }),
    lookups("DEDUCTION_HEAD", "STATE"),
  ]);
  const edit = can(u, "accounts", "edit");
  return (
    <>
      <PageHead title="Deduction Rules" sub="What each department withholds, and whether it is worked out on the work value or on the gross bill" crumbs={[["Accounts", "/accounts"], ["Department Bills", "/accounts/dept-bills"]]} />
      <Note kind="i">A rule without a state applies everywhere. Add a rule for a state and it overrides the general one — that is how Uttar Pradesh can deduct on work value while Punjab deducts on the gross bill.</Note>
      <div className="card" style={{ marginTop: 12 }}>
        <div className="tw"><table className="t"><thead><tr><th>State</th><th>Head</th><th className="num">Percent</th><th>Worked out on</th><th /></tr></thead><tbody>
          {rules.map((r) => (
            <tr key={r.id}>
              <td>{r.state ?? <span className="muted">All states</span>}</td><td><b>{r.head}</b></td>
              <td className="num">{Number(r.percent)}%</td>
              <td>{r.base === "WORK" ? "Work value (before GST)" : "Gross bill (incl. GST)"}</td>
              <td style={{ textAlign: "right" }}>{edit && <form action={deleteRule}><input type="hidden" name="id" value={r.id} /><button className="btn sm">Remove</button></form>}</td>
            </tr>
          ))}
          {!rules.length && <tr><td colSpan={5} className="muted">No rules yet — add the client&rsquo;s standard deductions below.</td></tr>}
        </tbody></table></div>
      </div>
      {edit && <div className="card" style={{ marginTop: 14 }}><div className="ch"><h3>Add or update a rule</h3></div><div className="cb">
        <ActionForm action={saveRule} className="form c4" footer={<div style={{ marginTop: 10 }}><Submit>Save rule</Submit></div>}>
          <Field name="state" label="State" type="select" options={L.STATE} blank="— all states —" />
          <Field name="head" label="Deduction head" type="select" required options={L.DEDUCTION_HEAD} />
          <Field name="percent" label="Percent" type="number" required step="0.001" min={0} />
          <Field name="base" label="Worked out on" type="select" required options={[["GROSS", "Gross bill (incl. GST)"], ["WORK", "Work value (before GST)"]]} />
        </ActionForm>
      </div></div>}
    </>
  );
}
