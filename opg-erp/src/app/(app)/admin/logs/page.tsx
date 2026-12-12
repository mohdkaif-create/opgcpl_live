import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/money";
import { Kpis, PageHead } from "@/components/ui";
import { DataTable, dateRange, listParams, type SP } from "@/components/table";

export default async function Logs({ searchParams }: { searchParams: Promise<SP> }) {
  await pagePerm("admin");
  const sp = await searchParams; const p = listParams(sp);
  const dr = dateRange(p);
  const where = { ...(p.f("user") ? { actorEmail: p.f("user") } : {}), ...(p.f("action") ? { action: p.f("action") } : {}), ...(p.f("entity") ? { entityType: p.f("entity") } : {}), ...(dr ? { createdAt: dr } : {}), ...(p.q ? { OR: [{ summary: { contains: p.q, mode: "insensitive" as const } }, { entityId: { contains: p.q } }, { reason: { contains: p.q, mode: "insensitive" as const } }] } : {}) };
  const dayStart = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) + "T00:00:00+05:30");
  const [rows, total, users, actions, entities, today, logins, failed] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (p.page - 1) * p.size, take: p.size }), db.auditLog.count({ where }),
    db.auditLog.findMany({ distinct: ["actorEmail"], select: { actorEmail: true } }), db.auditLog.findMany({ distinct: ["action"], select: { action: true } }), db.auditLog.findMany({ distinct: ["entityType"], select: { entityType: true } }),
    db.auditLog.count({ where: { createdAt: { gte: dayStart } } }), db.auditLog.count({ where: { action: "LOGIN", createdAt: { gte: dayStart } } }), db.auditLog.count({ where: { action: { in: ["LOGIN_FAILED", "LOCKED"] }, createdAt: { gte: dayStart } } }),
  ]);
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="Users Logs & Activity" sub="Append-only audit trail — entries cannot be edited or deleted (enforced in the database)" crumbs={[["Admin Control Panel"]]} />
      <Kpis cols={3} items={[{ k: "Events today", v: today }, { k: "Logins today", v: logins, color: "var(--green)" }, { k: "Failed logins today", v: failed, color: "var(--red)" }]} />
      <DataTable<R> sp={sp} rows={rows} total={total} dates exportKey="audit" ph="Search summary, record id, reason…"
        filters={[{ name: "user", label: "User", options: users.map((x) => x.actorEmail).filter(Boolean) as string[] }, { name: "action", label: "Action", options: actions.map((x) => x.action) }, { name: "entity", label: "Entity", options: entities.map((x) => x.entityType) }]}
        cols={[{ h: "Time", nw: true, r: (r) => fmtDateTime(r.createdAt) }, { h: "User", r: (r) => r.actorEmail ?? "system" }, { h: "Action", r: (r) => <span className="mono small">{r.action}</span> }, { h: "Entity", r: (r) => r.entityType }, { h: "Summary", r: (r) => <div style={{ minWidth: 200 }}>{r.summary}</div> }, { h: "Reason", r: (r) => r.reason }, { h: "IP", r: (r) => <span className="small muted">{r.ip}</span> },
          { h: "Change", r: (r) => (r.before || r.after ? <details><summary className="small">view</summary><pre className="small" style={{ maxWidth: 420, whiteSpace: "pre-wrap" }}>{JSON.stringify({ before: r.before, after: r.after }, null, 1).slice(0, 1500)}</pre></details> : null) }]} />
    </>
  );
}
