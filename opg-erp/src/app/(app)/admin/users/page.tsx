import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/money";
import { Badge, Kpis, PageHead } from "@/components/ui";
import { DataTable, listParams, type SP } from "@/components/table";
import { ActionForm, Field, Submit } from "@/components/forms";
import { ConfirmButton } from "@/components/ConfirmButton";
import { createUser, resetPassword, setUserStatus } from "../actions";

export default async function Users({ searchParams }: { searchParams: Promise<SP & { new?: string }> }) {
  const u = await pagePerm("admin");
  const sp = await searchParams; const p = listParams(sp);
  const where = { ...(p.f("role") ? { roleId: p.f("role") } : {}), ...(p.f("status") ? { status: p.f("status") as never } : {}), ...(p.q ? { OR: [{ name: { contains: p.q, mode: "insensitive" as const } }, { email: { contains: p.q, mode: "insensitive" as const } }] } : {}) };
  const [rows, total, roles, schemes, active, sessions] = await Promise.all([db.user.findMany({ where, include: { role: true, schemes: { include: { scheme: true } } }, orderBy: { name: "asc" }, skip: (p.page - 1) * p.size, take: p.size }), db.user.count({ where }), db.role.findMany({ orderBy: { name: "asc" } }), db.scheme.findMany({ orderBy: { name: "asc" } }), db.user.count({ where: { status: "ACTIVE" } }), db.session.groupBy({ by: ["userId"], where: { expiresAt: { gt: new Date() } }, _count: true })]);
  const now = new Date();
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="Users Management" sub="Create users, reset passwords, activate / deactivate — access is set in Staff Access Control" crumbs={[["Admin Control Panel"]]}>{can(u, "admin", "create") && <Link className="btn p" href="/admin/users?new=1">+ Add user</Link>}</PageHead>
      {sp.new && can(u, "admin", "create") && <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>New user</h3><div className="grow" /><Link className="btn sm" href="/admin/users">Close</Link></div><div className="cb">
        <ActionForm action={createUser} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Create user</Submit></div>}>
          <Field name="name" label="Full name" required /><Field name="email" label="Email (login)" type="email" required /><Field name="phone" label="Mobile" type="tel" maxLength={10} />
          <Field name="roleId" label="Role" type="select" required options={roles.map((r) => [r.id, r.name])} /><Field name="password" label="Initial password" type="password" hint="Leave blank to generate a temporary password" />
          <div className="f"><label>Data access</label><label className="small"><input type="checkbox" name="allSchemes" /> All schemes</label><label className="small"><input type="checkbox" name="viewPersonal" /> Can view personal data (phone, ID, caste…)</label></div>
          <div className="f full"><label>Schemes</label><div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>{schemes.map((s) => <label key={s.id} className="small"><input type="checkbox" name="schemeIds" value={s.id} /> {s.name}</label>)}</div></div>
        </ActionForm></div></div>}
      <Kpis cols={3} items={[{ k: "Users", v: total }, { k: "Active", v: active, color: "var(--green)" }, { k: "Signed in now", v: sessions.length }]} />
      <DataTable<R> sp={sp} rows={rows} total={total} ph="Search name or email…" filters={[{ name: "role", label: "Role", options: roles.map((r) => [r.id, r.name] as [string, string]) }, { name: "status", label: "Status", options: ["ACTIVE", "INACTIVE"] }]}
        cols={[{ h: "Name", r: (r) => <b>{r.name}</b> }, { h: "Email", r: (r) => r.email }, { h: "Role", r: (r) => r.role.name }, { h: "Schemes", r: (r) => <span className="small">{r.allSchemes ? "All" : r.schemes.map((s) => s.scheme.code).join(", ") || "—"}</span> }, { h: "Last login", nw: true, r: (r) => fmtDateTime(r.lastLoginAt) },
          { h: "Status", r: (r) => <>{<Badge s={r.status} />} {r.lockedUntil && r.lockedUntil > now && <Badge s="LOCKED" />} {r.mustChangePwd && <span className="small muted">must change pwd</span>}</> },
          { h: "", r: (r) => can(u, "admin", "edit") ? <div style={{ display: "flex", gap: 4 }}><Link className="btn sm" href={`/admin/access?u=${r.id}`}>Access</Link><ConfirmButton className="btn sm" action={resetPassword.bind(null, r.id)} label="Reset password" confirm={`Reset password for ${r.email}? Their sessions will be signed out.`} />{r.id !== u.id && (r.status === "ACTIVE" ? <ConfirmButton action={setUserStatus.bind(null, r.id, "INACTIVE")} label="Deactivate" confirm={`Deactivate ${r.email}?`} /> : <ConfirmButton className="btn sm g" action={setUserStatus.bind(null, r.id, "ACTIVE")} label="Activate" confirm={`Activate ${r.email}?`} />)}</div> : null }]} />
    </>
  );
}
