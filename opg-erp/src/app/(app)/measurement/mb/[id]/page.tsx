import Link from "next/link";
import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import PhotoMeta from "@/components/PhotoMeta";
import { db } from "@/lib/db";
import { qty, fmtDate, fmtDateTime, toNum } from "@/lib/money";
import { Badge, Card, KV, PageHead } from "@/components/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
import Comments from "./Comments";
import { approveMb, rejectMb } from "../../actions";

export default async function MbDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await pagePerm("measurement");
  const { id } = await params;
  const m = await db.measurementEntry.findUnique({ where: { id }, include: { boqItem: true, scheme: true, raBillLine: { include: { raBill: true } } } });
  if (!m) notFound();
  const [logs, comments, author] = await Promise.all([
    db.auditLog.findMany({ where: { entityType: "MeasurementEntry", entityId: id }, orderBy: { createdAt: "asc" } }),
    db.comment.findMany({ where: { entityType: "MeasurementEntry", entityId: id }, orderBy: { createdAt: "asc" } }),
    m.createdById ? db.user.findUnique({ where: { id: m.createdById }, select: { name: true, email: true } }) : null,
  ]);
  const bill = m.raBillLine?.raBill ?? null;
  return (
    <>
      <PageHead title={`MB #${m.mbNo}`} sub={<><Badge s={m.status} /> Revision {m.revision}{m.raBillLine ? ` · billed in ${m.raBillLine.raBill.billNo}` : ""}</>} crumbs={[["Measurement"], ["MB Records", "/measurement/mb"]]}>
        <button className="btn" data-print="1">Print MB</button>
        {can(u, "measurement", "edit") && !m.raBillLine && <Link className="btn" href={`/measurement/mb/${id}/edit`}>Edit</Link>}
        {m.status === "SUBMITTED" && can(u, "measurement", "approve") && <><ConfirmButton action={rejectMb.bind(null, id)} label="Return" confirm="Return to creator" reason className="btn d" /><ConfirmButton action={approveMb.bind(null, id)} label="Approve" confirm="Approve this entry?" className="btn g" /></>}
      </PageHead>
      <div className="grid g21">
        <Card title="Measurement" pad>
          <KV cols={3} items={[["Scheme", m.scheme.name], ["Zone", m.zone], ["Category", m.boqItem.category], ["BOQ item", `${m.boqItem.srNo} · ${m.boqItem.description}`], ["Pipe ID", m.pipeId], ["Start → stop node", `${m.startNode ?? "—"} → ${m.stopNode ?? "—"}`],
            ["L × W × D × N", [m.length, m.width, m.depth, m.nos].map((x) => toNum(x) || "—").join(" × ")], ["Quantity", <b key="q">{qty(m.quantity, 3)} {m.unit}</b>], ["Manual override", m.manualQty ? `${qty(m.manualQty)} — ${m.manualReason}` : "—"],
            ["Contractor", m.contractor], ["MB date", fmtDate(m.mbDate)], ["Entered", fmtDateTime(m.createdAt)], ["Entered by", author ? `${author.name} · ${author.email}` : "—"], ["GPS", m.gps], ["Remarks", m.remarks], ["Return reason", m.rejectReason]]} />
          {m.photoId && <div style={{ marginTop: 14 }}><small className="muted">SITE IMAGE</small><br /><img src={`/api/files/${m.photoId}`} alt="Site" style={{ maxWidth: "100%", maxHeight: 320, borderRadius: 8, border: "1px solid var(--line)" }} /><PhotoMeta fileId={m.photoId} /></div>}
          <div className="small muted" style={{ marginTop: 30, display: "flex", justifyContent: "space-between" }}><span>Measured by</span><span>Checked by (JE)</span><span>Approved by (AE / EE)</span></div>
        </Card>
        <div style={{ display: "grid", gap: 14 }}>
        {bill && (
          <Card title="RA bill" pad>
            <KV cols={2} items={[["Bill no.", <Link key="b" href={`/utilities/contractor-billing/${bill.id}`}>{bill.billNo}</Link>], ["Status", <Badge key="s" s={bill.status} />], ["Period to", fmtDate(bill.periodTo)], ["Net", `₹${qty(bill.net, 2)}`]]} />
            {bill.imageId
              ? <div style={{ marginTop: 12 }}><small className="muted">RA BILL IMAGE</small><br /><a href={`/api/files/${bill.imageId}`} target="_blank" rel="noreferrer"><img src={`/api/files/${bill.imageId}`} alt={`RA bill ${bill.billNo}`} style={{ maxWidth: "100%", maxHeight: 280, borderRadius: 8, border: "1px solid var(--line)" }} /></a></div>
              : <p className="muted small" style={{ marginTop: 10 }}>No scan attached to this RA bill yet.</p>}
          </Card>
        )}
        <Card title="Comments" pad><Comments entityId={id} rows={comments.map((c) => ({ id: c.id, body: c.body, authorEmail: c.authorEmail, when: fmtDateTime(c.createdAt) }))} /></Card>
        <Card title="History (audit trail)"><ul className="list">{logs.map((l) => <li key={l.id}><div className="grow"><b>{l.action}</b> · {l.actorEmail}<div className="small muted">{fmtDateTime(l.createdAt)}{l.reason ? ` — “${l.reason}”` : ""}{l.summary ? ` · ${l.summary}` : ""}</div></div></li>)}{!logs.length && <li className="muted">No history (seeded record)</li>}</ul></Card>
        </div>
      </div>
    </>
  );
}
