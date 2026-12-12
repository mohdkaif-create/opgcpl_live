import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, PageHead } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { saveAccess } from "../actions";

export default async function Access({ searchParams }: { searchParams: Promise<{ u?: string }> }) {
  const me = await pagePerm("admin");
  const sp = await searchParams;
  const [users, roles, schemes] = await Promise.all([db.user.findMany({ include: { role: true, schemes: true }, orderBy: { name: "asc" } }), db.role.findMany({ orderBy: { name: "asc" } }), db.scheme.findMany({ orderBy: { name: "asc" } })]);
  const sel = users.find((x) => x.id === sp.u);
  return (
    <>
      <PageHead title="Staff Access Control" sub="Role, scheme scope and personal-data visibility per user — enforced on the server for every request" crumbs={[["Admin Control Panel"]]} />
      {sel && can(me, "admin", "edit") && <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Access · {sel.name} ({sel.email})</h3><div className="grow" /><Link className="btn sm" href="/admin/access">Close</Link></div><div className="cb">
        <ActionForm action={saveAccess} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Save access</Submit></div>}>
          <input type="hidden" name="id" value={sel.id} />
          <Field name="roleId" label="Role" type="select" required options={roles.map((r) => [r.id, r.name])} defaultValue={sel.roleId} />
          <div className="f"><label>Scope</label><label className="small"><input type="checkbox" name="allSchemes" defaultChecked={sel.allSchemes} /> All schemes (current and future)</label></div>
          <div className="f"><label>Personal data</label><label className="small"><input type="checkbox" name="viewPersonal" defaultChecked={sel.viewPersonal} /> Can view phone, ID proof, caste, religion</label></div>
          <div className="f full"><label>Schemes</label><div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>{schemes.map((s) => <label key={s.id} className="small"><input type="checkbox" name="schemeIds" value={s.id} defaultChecked={sel.schemes.some((x) => x.schemeId === s.id)} /> {s.name} {s.status === "CLOSED" && "(closed)"}</label>)}</div></div>
        </ActionForm></div></div>}
      <div className="card"><div className="tw"><table className="t"><thead><tr><th>User</th><th>Role</th>{schemes.map((s) => <th key={s.id} className="num" title={s.name}>{s.code}</th>)}<th>Personal data</th><th>Status</th><th></th></tr></thead><tbody>
        {users.map((x) => <tr key={x.id}><td><b>{x.name}</b><div className="small muted">{x.email}</div></td><td>{x.role.name}</td>{schemes.map((s) => <td key={s.id} className="num">{x.allSchemes || x.schemes.some((y) => y.schemeId === s.id) ? "✓" : <span className="muted">—</span>}</td>)}<td>{x.viewPersonal ? "Visible" : <span className="muted">Masked</span>}</td><td><Badge s={x.status} /></td><td>{can(me, "admin", "edit") && <Link className="btn sm" href={`/admin/access?u=${x.id}`}>Edit</Link>}</td></tr>)}
      </tbody></table></div></div>
    </>
  );
}
