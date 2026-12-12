import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/money";
import { Badge, Kpis, PageHead } from "@/components/ui";
import { DataTable, listParams, type SP } from "@/components/table";

export default async function SmsOutbox({ searchParams }: { searchParams: Promise<SP> }) {
  await pagePerm("utilities");
  const sp = await searchParams; const p = listParams(sp);
  const where = {
    ...(p.f("status") ? { status: p.f("status") } : {}),
    ...(p.f("purpose") ? { purpose: p.f("purpose") } : {}),
    ...(p.q ? { OR: [{ phone: { contains: p.q } }, { body: { contains: p.q, mode: "insensitive" as const } }] } : {}),
  };
  const [rows, total, counts] = await Promise.all([
    db.smsMessage.findMany({ where, orderBy: { createdAt: "desc" }, skip: (p.page - 1) * p.size, take: p.size }),
    db.smsMessage.count({ where }),
    db.smsMessage.groupBy({ by: ["status"], _count: true }),
  ]);
  const c = (s: string) => counts.find((x) => x.status === s)?._count ?? 0;
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="SMS Outbox" sub="Every message the system wants to send. Messages stay queued until an SMS gateway is configured." crumbs={[["Utilities / Control"]]} />
      <div className="note" style={{ marginBottom: 12 }}>No SMS gateway is connected yet. Give the provider’s sender ID, API key and template IDs and these queued messages will start going out automatically.</div>
      <Kpis cols={3} items={[{ k: "Queued", v: c("QUEUED"), color: "var(--amber)", href: "?status=QUEUED" }, { k: "Sent", v: c("SENT"), color: "var(--green)", href: "?status=SENT" }, { k: "Failed", v: c("FAILED"), color: "var(--red)", href: "?status=FAILED" }]} />
      <DataTable<R> sp={sp} rows={rows} total={total} exportKey="" ph="Search number or message…"
        filters={[{ name: "status", label: "Status", options: ["QUEUED", "SENT", "FAILED"] }, { name: "purpose", label: "Purpose", options: ["COMPLAINT_REGISTERED"] }]}
        cols={[
          { h: "When", nw: true, r: (r) => fmtDateTime(r.createdAt) },
          { h: "To", r: (r) => <span className="mono">{r.phone}</span> },
          { h: "Purpose", r: (r) => <span className="small">{r.purpose.replace(/_/g, " ").toLowerCase()}</span> },
          { h: "Message", r: (r) => <div style={{ minWidth: 320 }}>{r.body}</div> },
          { h: "Status", r: (r) => <Badge s={r.status} /> },
          { h: "Sent at", nw: true, r: (r) => (r.sentAt ? fmtDateTime(r.sentAt) : "—") },
        ]} />
    </>
  );
}
