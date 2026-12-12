import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requirePerm } from "@/lib/auth";
import { toNum } from "@/lib/money";

/** Feeds the record popup on the survey list, so a row opens without leaving the page. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requirePerm("survey", "view");
  const r = await db.surveyRecord.findUnique({ where: { id: (await params).id }, include: { campaign: { select: { code: true, name: true } } } });
  if (!r) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const [consumer, photo, superseded, supersedes] = await Promise.all([
    r.consumerId ? db.consumer.findUnique({ where: { id: r.consumerId }, select: { code: true, name: true, address: true, lastReading: true, status: true } }) : null,
    r.photoId ? db.fileObject.findUnique({ where: { id: r.photoId }, select: { source: true, lat: true, lng: true, accuracyM: true, capturedAt: true } }) : null,
    r.supersededById ? db.surveyRecord.findUnique({ where: { id: r.supersededById }, select: { srn: true } }) : null,
    db.surveyRecord.findMany({ where: { supersededById: r.id }, select: { srn: true, reading: true, overrideReason: true, overriddenBy: true, createdAt: true } }),
  ]);

  return NextResponse.json({
    srn: r.srn, type: r.type, createdAt: r.createdAt, surveyorEmail: r.surveyorEmail,
    campaign: `${r.campaign.code} · ${r.campaign.name}`,
    meterNo: r.meterNo, consumerName: r.consumerName, phone: r.phone, address: r.address, area: r.area,
    status: r.status, condition: r.condition, reading: r.reading == null ? null : toNum(r.reading),
    newOld: r.newOld, gps: r.gps, photoId: r.photoId, isDuplicate: r.isDuplicate, verified: r.verified,
    consumer: consumer ? { ...consumer, lastReading: toNum(consumer.lastReading) } : null,
    photo: photo ? { source: photo.source, lat: photo.lat == null ? null : Number(photo.lat), lng: photo.lng == null ? null : Number(photo.lng), accuracyM: photo.accuracyM, capturedAt: photo.capturedAt } : null,
    supersededBy: superseded?.srn ?? null,
    replaced: supersedes.map((x) => ({ srn: x.srn, reading: x.reading == null ? null : toNum(x.reading), reason: x.overrideReason, by: x.overriddenBy, at: x.createdAt })),
  });
}
