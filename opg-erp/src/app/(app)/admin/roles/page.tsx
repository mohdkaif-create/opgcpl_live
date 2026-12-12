import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACTIONS, MODULES, MODULE_LABEL } from "@/lib/rbac";
import { PageHead } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { createRole, saveRolePerms } from "../actions";

export default async function Roles({ searchParams }: { searchParams: Promise<{ role?: string; new?: string }> }) {
  const u = await pagePerm("admin");
  const sp = await searchParams;
  const roles = await db.role.findMany({ include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } }, orderBy: { name: "asc" } });
  const sel = roles.find((r) => r.id === sp.role) ?? roles[0];
  const has = new Set(sel?.permissions.map((p) => `${p.permission.module}:${p.permission.action}`));
  const edit = can(u, "admin", "approve");
  return (
    <>
      <PageHead title="Roles & Permissions" sub="Module × action matrix · menus, pages, buttons and server actions all follow it" crumbs={[["Admin Control Panel"]]}>{edit && <Link className="btn p" href={`/admin/roles?role=${sel?.id}&new=1`}>+ New role</Link>}</PageHead>
      {sp.new && edit && <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>New role</h3></div><div className="cb"><ActionForm action={createRole} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Create role</Submit></div>}>
        <Field name="name" label="Role name" required /><Field name="description" label="Description" /><Field name="copyFrom" label="Copy permissions from" type="select" options={roles.map((r) => [r.id, r.name])} blank="— start empty —" />
      </ActionForm></div></div>}
      <div className="grid" style={{ gridTemplateColumns: "240px 1fr", gap: 14 }}>
        <div className="card"><ul className="list">{roles.map((r) => <li key={r.id} style={r.id === sel?.id ? { background: "var(--blue-50)" } : undefined}><Link className="grow" href={`/admin/roles?role=${r.id}`} style={{ color: "inherit" }}><b>{r.name}</b><div className="small muted">{r._count.users} user(s) · {r.permissions.length} permissions</div></Link></li>)}</ul></div>
        {sel && <div className="card"><div className="ch"><h3>{sel.name}</h3><div className="grow" /><span className="small muted">{sel.description}</span></div>
          <ActionForm action={saveRolePerms} className="" footer={edit ? <div className="mf"><Submit>Save permissions</Submit></div> : null}>
            <input type="hidden" name="roleId" value={sel.id} />
            <div className="tw"><table className="t"><thead><tr><th>Module</th>{ACTIONS.map((a) => <th key={a} className="num">{a}</th>)}</tr></thead><tbody>
              {MODULES.map((m) => <tr key={m}><td><b>{MODULE_LABEL[m]}</b><div className="small muted mono">{m}</div></td>{ACTIONS.map((a) => <td key={a} className="num"><input type="checkbox" name="perm" value={`${m}:${a}`} defaultChecked={has.has(`${m}:${a}`)} disabled={!edit} /></td>)}</tr>)}
            </tbody></table></div>
          </ActionForm></div>}
      </div>
    </>
  );
}
