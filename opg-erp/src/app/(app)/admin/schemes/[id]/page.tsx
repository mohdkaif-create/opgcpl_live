import Link from "next/link";
import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, PageHead } from "@/components/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
import SchemeForm from "../SchemeForm";
import { setSchemeStatus } from "../../actions";

export default async function SchemePage({ params }: { params: Promise<{ id: string }> }) {
  const u = await pagePerm("admin");
  const s = await db.scheme.findUnique({ where: { id: (await params).id }, include: { zones: { orderBy: { name: "asc" } }, users: { include: { user: true } } } });
  if (!s) notFound();
  return (
    <>
      <PageHead title={s.name.replace(/_/g, " ")} sub={`${s.code} · ${s.department ?? ""}`} crumbs={[["Admin Control Panel"], ["Scheme Data Management", "/admin/schemes"]]}>
        <Badge s={s.status} />
        <Link className="btn" href={`/admin/upload?kind=BOQ&scheme=${s.id}`}>Upload BOQ</Link><Link className="btn" href={`/admin/upload?kind=DESIGN&scheme=${s.id}`}>Upload design</Link>
        {can(u, "admin", "approve") && (s.status === "ACTIVE" ? <ConfirmButton action={setSchemeStatus.bind(null, s.id, "CLOSED")} label="Close scheme" confirm={`Close ${s.name}? Field forms will stop offering it; data stays for reports.`} reason /> : <ConfirmButton className="btn g" action={setSchemeStatus.bind(null, s.id, "ACTIVE")} label="Reopen" confirm={`Reopen ${s.name}?`} />)}
      </PageHead>
      <div className="grid g21">
        <div className="card cb">{can(u, "admin", "edit") ? <SchemeForm s={s} /> : <div className="muted">Read only</div>}</div>
        <div className="card"><div className="ch"><h3>Users with access</h3><div className="grow" /><Link className="small" href="/admin/access">Manage →</Link></div><ul className="list">{s.users.map((x) => <li key={x.userId}>{x.user.name} <span className="small muted">{x.user.email}</span></li>)}{!s.users.length && <li className="muted">Only all-scheme users</li>}</ul></div>
      </div>
    </>
  );
}
