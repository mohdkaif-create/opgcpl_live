import Link from "next/link";
import PhotoMeta from "@/components/PhotoMeta";
import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertScheme } from "@/lib/scope";
import { fmtDateTime, toNum } from "@/lib/money";
import { Badge, KV, PageHead } from "@/components/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
import { reviewRecord } from "../../actions";

export default async function SurveyRecordPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await pagePerm("survey");
  const r = await db.surveyRecord.findUnique({ where: { id: (await params).id }, include: { campaign: true } });
  if (!r) notFound();
  assertScheme(u, r.schemeId);
  const [dupOf, dups, consumer] = await Promise.all([
    r.duplicateOfId ? db.surveyRecord.findUnique({ where: { id: r.duplicateOfId } }) : null,
    db.surveyRecord.findMany({ where: { duplicateOfId: r.id } }),
    r.consumerId ? db.consumer.findUnique({ where: { id: r.consumerId } }) : null,
  ]);
  const extra = (r.extra ?? {}) as Record<string, unknown>;
  const approve = can(u, "survey", "approve");
  return (
    <>
      <PageHead title={`Survey SRN ${r.srn}`} sub={`${r.type === "METER" ? "Meter" : "Area"} survey · ${r.campaign.code} ${r.campaign.name}`} crumbs={[["Survey"], ["DDRA Survey Records", "/survey/records"]]}>
        {approve && r.isDuplicate && <ConfirmButton className="btn" action={reviewRecord.bind(null, r.id, "notDuplicate")} label="Not a duplicate" confirm={`Clear the duplicate flag on SRN ${r.srn}?`} />}
        {approve && !r.verified && <ConfirmButton className="btn p" action={reviewRecord.bind(null, r.id, "verify")} label="Mark verified" confirm={`Mark SRN ${r.srn} as verified?`} />}
      </PageHead>
      {r.isDuplicate && <div className="note er">Flagged duplicate{dupOf ? <> of <Link href={`/survey/records/${dupOf.id}`}>SRN {dupOf.srn}</Link> ({fmtDateTime(dupOf.createdAt)} by {dupOf.surveyorEmail ?? "upload"})</> : ""}. Review and clear if this is a genuine re-visit.</div>}
      {extra.readingException === true && <div className="note er">Reading is lower than the consumer&apos;s last billed reading — exception for supervisor review.</div>}
      <div className="grid g21">
        <div className="card cb">
          <KV cols={3} items={[["Timestamp", fmtDateTime(r.createdAt)], ["Surveyor", r.surveyorEmail ?? "Uploaded (master)"], ["Status", <Badge key="s" s={r.isDuplicate ? "DUPLICATE" : r.status} />], ["Meter no.", <span key="m" className="mono">{r.meterNo}</span>], ["Consumer", r.consumerName], ["Phone", r.phone && !u.viewPersonal ? r.phone.slice(0, 2) + "XXXXXX" + r.phone.slice(-2) : r.phone],
            ["Condition", r.condition], ["Reading", r.reading != null ? toNum(r.reading) : "—"], ["New / old", r.newOld], ["Area", r.area], ["Address", r.address], ["GPS", r.gps ? <a key="g" target="_blank" href={`https://maps.google.com/?q=${encodeURIComponent(r.gps)}`}>{r.gps}</a> : "—"], ["Verified", r.verified ? "Yes" : "No"],
            ...Object.entries(extra).filter(([k, v]) => k !== "readingException" && v != null && v !== "" && !(Array.isArray(v) && !v.length)).map(([k, v]) => [k.replace(/([A-Z])/g, " $1").replace(/^\w/, (c) => c.toUpperCase()), Array.isArray(v) ? v.join(", ") : String(v)] as [string, string])]} />
        </div>
        <div>
          <div className="card"><div className="ch"><h3>Photo</h3></div><div className="cb">{r.photoId ? <a href={`/api/files/${r.photoId}`} target="_blank"><img src={`/api/files/${r.photoId}`} alt="Survey photo" style={{ maxWidth: "100%", borderRadius: 8 }} /></a> : <span className="muted">No photo</span>}<PhotoMeta fileId={r.photoId} /></div></div>
          {consumer && <div className="card" style={{ marginTop: 14 }}><div className="ch"><h3>Linked consumer</h3></div><div className="cb"><b>{consumer.code}</b> · {consumer.name}<div className="small muted">Last reading {toNum(consumer.lastReading)} · status {consumer.status}</div></div></div>}
          {dups.length > 0 && <div className="card" style={{ marginTop: 14 }}><div className="ch"><h3>Later duplicates</h3></div><ul className="list">{dups.map((d) => <li key={d.id}><Link href={`/survey/records/${d.id}`}>SRN {d.srn}</Link> · {fmtDateTime(d.createdAt)} · {d.surveyorEmail}</li>)}</ul></div>}
        </div>
      </div>
    </>
  );
}
