import Link from "next/link";
import RecordPeek from "./RecordPeek";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes, schemeWhere } from "@/lib/scope";
import { fmtDateTime, toNum } from "@/lib/money";
import { Badge, Kpis, PageHead } from "@/components/ui";
import { DataTable, dateRange, listParams, type SP } from "@/components/table";
import ImportWizard from "@/components/ImportWizard";
import { IMPORT_COLUMNS } from "@/server/imports";

export default async function SurveyRecords({ searchParams }: { searchParams: Promise<SP & { view?: string }> }) {
  const u = await pagePerm("survey");
  const sp = await searchParams; const p = listParams(sp); const sw = await schemeWhere(u);
  const where = { ...sw, ...(p.f("campaign") ? { campaignId: p.f("campaign") } : {}), ...(p.f("type") ? { type: p.f("type") } : {}), ...(p.f("surveyor") ? { surveyorEmail: p.f("surveyor") } : {}), ...(p.f("condition") ? { condition: p.f("condition") } : {}),
    ...(p.f("dup") === "Duplicates" ? { isDuplicate: true } : p.f("dup") === "Unique" ? { isDuplicate: false } : {}), ...(dateRange(p) ? { createdAt: dateRange(p) } : {}),
    ...(p.q ? { OR: [{ meterNo: { contains: p.q, mode: "insensitive" as const } }, { consumerName: { contains: p.q, mode: "insensitive" as const } }, { phone: { contains: p.q } }, { address: { contains: p.q, mode: "insensitive" as const } }] } : {}) };
  const [rows, total, camps, surveyors, dupCount, verified, bySurveyor] = await Promise.all([
    db.surveyRecord.findMany({ where, orderBy: { srn: "desc" }, skip: (p.page - 1) * p.size, take: p.size, include: { campaign: { select: { code: true } } } }), db.surveyRecord.count({ where }),
    db.surveyCampaign.findMany({ where: sw, orderBy: { startAt: "desc" } }), db.surveyRecord.findMany({ where: sw, distinct: ["surveyorEmail"], select: { surveyorEmail: true } }),
    db.surveyRecord.count({ where: { ...where, isDuplicate: true } }), db.surveyRecord.count({ where: { ...where, verified: true } }),
    sp.view === "inspectors" ? db.surveyRecord.groupBy({ by: ["surveyorEmail"], where, _count: true, _min: { createdAt: true }, _max: { createdAt: true } }) : null,
  ]);
  const dupBy = sp.view === "inspectors" ? await db.surveyRecord.groupBy({ by: ["surveyorEmail"], where: { ...where, isDuplicate: true }, _count: true }) : [];
  const schemes = (await allowedSchemes(u)).filter((s) => s.status === "ACTIVE");
  const canImport = can(u, "survey", "import");
  const qs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => typeof v === "string" && k !== "view") as [string, string][]).toString();
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="DDRA Survey Records" sub="Survey records · uploaded from master and captured in the field" crumbs={[["Survey"]]}>
        <Link className="btn" href={`/survey/records?${qs}&view=inspectors`}>Inspector summary</Link>
        {canImport && <Link className="btn" href={`/survey/records?${qs}&view=upload`}>Upload survey (master)</Link>}
        {can(u, "survey", "create") && <Link className="btn p" href="/survey/meter">+ New survey</Link>}
      </PageHead>
      {sp.view === "upload" && canImport && <div style={{ marginBottom: 14 }}><ImportWizard kind="SURVEY" back="/survey/records" campaigns={camps.map((c) => ({ id: c.id, name: `${c.code} · ${c.name}` }))} columns={IMPORT_COLUMNS.SURVEY} /></div>}
      {bySurveyor && (
        <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Inspector summary · current filtered records</h3><div className="grow" /><Link className="btn sm" href={`/survey/records?${qs}`}>Close</Link></div>
          <div className="tw"><table className="t"><thead><tr><th>#</th><th>Inspector</th><th className="num">Surveys</th><th className="num">Duplicates</th><th className="num">Avg / day</th><th>First</th><th>Last</th></tr></thead><tbody>
            {bySurveyor.sort((a, b) => b._count - a._count).map((s, i) => { const days = Math.max(1, Math.ceil(((s._max.createdAt?.getTime() ?? 0) - (s._min.createdAt?.getTime() ?? 0)) / 86400000) + 1); return <tr key={s.surveyorEmail ?? "upload"}><td>{i + 1}</td><td>{s.surveyorEmail ?? <span className="muted">Uploaded (master)</span>}</td><td className="num"><b>{s._count}</b></td><td className="num">{dupBy.find((d) => d.surveyorEmail === s.surveyorEmail)?._count ?? 0}</td><td className="num">{Math.round(s._count / days)}</td><td>{fmtDateTime(s._min.createdAt)}</td><td>{fmtDateTime(s._max.createdAt)}</td></tr>; })}
          </tbody></table></div></div>
      )}
      <Kpis items={[{ k: "Records", v: total }, { k: "Duplicates", v: dupCount, color: "var(--amber)", href: "/survey/records?dup=Duplicates" }, { k: "Verified", v: verified, color: "var(--green)" }, { k: "Campaigns", v: camps.length, href: "/survey/campaigns" }]} />
      <DataTable<R> sp={sp} rows={rows} total={total} dates exportKey="survey-records" ph="Search meter, name, phone, address…" rowClass={(r) => (r.isDuplicate ? "rr" : "")}
        filters={[{ name: "campaign", label: "Campaign", options: camps.map((c) => [c.id, c.code] as [string, string]) }, { name: "type", label: "Type", options: ["METER", "AREA"] }, { name: "surveyor", label: "Surveyor", options: surveyors.map((s) => s.surveyorEmail).filter(Boolean) as string[] }, { name: "condition", label: "Condition", options: ["OK", "Broken", "Glass broken", "Leaking", "Meter missing", "House closed", "Stuck / not moving"] }, { name: "dup", label: "Duplicates", options: ["Duplicates", "Unique"] }]}
        cols={[{ h: "SRN", r: (r) => <RecordPeek id={r.id} srn={r.srn} /> }, { h: "Timestamp", nw: true, r: (r) => fmtDateTime(r.createdAt) }, { h: "Campaign", r: (r) => r.campaign.code }, { h: "Scheme", r: (r) => schemes.find((s) => s.id === r.schemeId)?.code ?? "" }, { h: "Type", r: (r) => r.type },
          { h: "Surveyor", r: (r) => r.surveyorEmail ?? <span className="muted">upload</span> }, { h: "Meter", r: (r) => <span className="mono">{r.meterNo}</span> }, { h: "Name", r: (r) => r.consumerName }, { h: "Phone", r: (r) => (r.phone ? (u.viewPersonal ? r.phone : r.phone.slice(0, 2) + "XXXXXX" + r.phone.slice(-2)) : "") },
          { h: "Status", r: (r) => <Badge s={r.isDuplicate ? "DUPLICATE" : r.status} /> }, { h: "Condition", r: (r) => r.condition }, { h: "Reading", num: true, r: (r) => (r.reading != null ? toNum(r.reading) : "") }, { h: "New / old", r: (r) => r.newOld }, { h: "Area", r: (r) => r.area },
          { h: "Photo", r: (r) => (r.photoId ? <a href={`/api/files/${r.photoId}`} target="_blank">📷</a> : "") }, { h: "GPS", r: (r) => (r.gps ? <a className="small" target="_blank" href={`https://maps.google.com/?q=${encodeURIComponent(r.gps)}`}>{r.gps}</a> : "") }]} />
    </>
  );
}
