import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/money";
import { KV, PageHead } from "@/components/ui";
import ChangePassword from "@/components/ChangePassword";

export default async function Profile() {
  const u = await requireUser();
  const [user, sessions] = await Promise.all([db.user.findUniqueOrThrow({ where: { id: u.id }, include: { schemes: { include: { scheme: true } } } }), db.session.findMany({ where: { userId: u.id, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } })]);
  return (
    <>
      <PageHead title="My profile" sub={u.email} />
      <div className="grid g2">
        <div className="card cb"><KV items={[["Name", user.name], ["Role", u.role], ["Schemes", u.allSchemes ? "All schemes" : user.schemes.map((s) => s.scheme.name).join(", ") || "—"], ["Personal data", u.viewPersonal ? "Visible" : "Masked"], ["Last login", fmtDateTime(user.lastLoginAt)], ["Active sessions", sessions.length]]} /></div>
        <ChangePassword />
      </div>
    </>
  );
}
