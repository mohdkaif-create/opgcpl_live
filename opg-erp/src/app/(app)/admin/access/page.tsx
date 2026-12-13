import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, PageHead } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { saveAccess } from "../actions";
import { ACTIONS, MODULES, MODULE_LABEL } from "@/lib/rbac";
import { effectivePerms } from "@/lib/auth";

export default async function Access({ searchParams }: { searchParams: Promise<{ u?: string }> }) {
  const me = await pagePerm("admin");
  const sp = await searchParams;
  const [users, roles, schemes] = await Promise.all([db.user.findMany({ include: { role: { include: { permissions: { include: { permission: true } } } }, schemes: true, permOverrides: true }, orderBy: { name: "asc" } }), db.role.findMany({ orderBy: { name: "asc" } }), db.scheme.findMany({ orderBy: { name: "asc" } })]);
  const sel = users.find((x) => x.id === sp.u);
  const roleSet = new Set(sel?.role.permissions.map((rp) => `${rp.permission.module}:${rp.permission.action}`) ?? []);
  const eff = sel ? effectivePerms([...roleSet], sel.permOverrides) : new Set<string>();
  return (
    <>
      <PageHead title="Staff Access Control" sub="Role, person-wise rights, scheme scope and personal-data visibility per user — enforced on the server for every request" crumbs={[["Admin Control Panel"]]} />
      {sel && can(me, "admin", "edit") && <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Access · {sel.name} ({sel.email})</h3><div className="grow" /><Link className="btn sm" href="/admin/access">Close</Link></div><div className="cb">
        <ActionForm action={saveAccess} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Save access</Submit></div>}>
          <input type="hidden" name="id" value={sel.id} />
          <Field name="roleId" label="Role" type="select" required options={roles.map((r) => [r.id, r.name])} defaultValue={sel.roleId} />
          <div className="f"><label>Scope</label><label className="small"><input type="checkbox" name="allSchemes" defaultChecked={sel.allSchemes} /> All schemes (current and future)</label></div>
          <div className="f"><label>Personal data</label><label className="small"><input type="checkbox" name="viewPersonal" defaultChecked={sel.viewPersonal} /> Can view phone, ID proof, caste, religion</label></div>
          <div className="f full">
            <label>Rights for this person — starts from the role <b>{sel.role.name}</b>; tick or untick to give or take away for this person only</label>
            <input type="hidden" name="matrix" value="1" />
            <div className="tw"><table className="t"><thead><tr><th>Module</th>{ACTIONS.map((a) => <th key={a} className="num">{a}</th>)}</tr></thead><tbody>
              {MODULES.map((m) => <tr key={m}><td><b>{MODULE_LABEL[m]}</b></td>{ACTIONS.map((a) => { const k = `${m}:${a}`; const changed = eff.has(k) !== roleSet.has(k); return (
                <td key={a} className="num" style={changed ? { background: eff.has(k) ? "rgba(22,163,74,.12)" : "rgba(220,38,38,.10)" } : undefined} title={changed ? (eff.has(k) ? "Given to this person (not in role)" : "Taken away from this person (role has it)") : roleSet.has(k) ? "From role" : ""}>
                  <input type="checkbox" name="perm" value={k} defaultChecked={eff.has(k)} /></td>); })}</tr>)}
            </tbody></table></div>
            <div className="small muted" style={{ marginTop: 6 }}>Green = given only to this person · Red = taken away only from this person · Unticking <b>view</b> hides that module&apos;s menu and pages. If you change the role above, the person starts fresh with the new role&apos;s rights.</div>
            {sel.permOverrides.length > 0 && <label className="small" style={{ display: "block", marginTop: 6 }}><input type="checkbox" name="resetPerms" /> Reset to the role&apos;s rights (remove {sel.permOverrides.length} personal change{sel.permOverrides.length > 1 ? "s" : ""})</label>}
          </div>
          <div className="f full"><label>Schemes</label><div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>{schemes.map((s) => <label key={s.id} className="small"><input type="checkbox" name="schemeIds" value={s.id} defaultChecked={sel.schemes.some((x) => x.schemeId === s.id)} /> {s.name} {s.status === "CLOSED" && "(closed)"}</label>)}</div></div>
        </ActionForm></div></div>}
      <div className="card"><div className="tw"><table className="t"><thead><tr><th>User</th><th>Role</th>{schemes.map((s) => <th key={s.id} className="num" title={s.name}>{s.code}</th>)}<th>Personal data</th><th>Status</th><th></th></tr></thead><tbody>
        {users.map((x) => <tr key={x.id}><td><b>{x.name}</b><div className="small muted">{x.email}</div></td><td>{x.role.name}{x.permOverrides.length > 0 && <div><span className="pill" style={{ fontSize: 11 }} title={x.permOverrides.map((o) => `${o.allow ? "+" : "−"} ${o.key}`).join("\n")}>{x.permOverrides.length} personal change{x.permOverrides.length > 1 ? "s" : ""}</span></div>}</td>{schemes.map((s) => <td key={s.id} className="num">{x.allSchemes || x.schemes.some((y) => y.schemeId === s.id) ? "✓" : <span className="muted">—</span>}</td>)}<td>{x.viewPersonal ? "Visible" : <span className="muted">Masked</span>}</td><td><Badge s={x.status} /></td><td>{can(me, "admin", "edit") && <Link className="btn sm" href={`/admin/access?u=${x.id}`}>Edit</Link>}</td></tr>)}
      </tbody></table></div></div>
    </>
  );
}
