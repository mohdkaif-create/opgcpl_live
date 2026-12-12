import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes } from "@/lib/scope";
import { fmtDateTime } from "@/lib/money";
import { Badge, PageHead } from "@/components/ui";
import MeterForm from "./MeterForm";

export default async function MeterSurvey() {
  const u = await pagePerm("survey", "create");
  const schemes = (await allowedSchemes(u)).filter((s) => s.status === "ACTIVE");
  const ids = schemes.map((s) => s.id); const now = new Date();
  const dayStart = new Date(now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) + "T00:00:00+05:30");
  const [camps, mine] = await Promise.all([
    db.surveyCampaign.findMany({ where: { schemeId: { in: ids }, type: "METER", status: { not: "COMPLETED" } }, orderBy: { startAt: "desc" }, include: { _count: { select: { records: true } } } }),
    db.surveyRecord.findMany({ where: { surveyorEmail: u.email, createdAt: { gte: dayStart } }, select: { isDuplicate: true, condition: true } }),
  ]);
  const open = (c: (typeof camps)[number]) => c.status === "RUNNING" && now >= c.startAt && now <= c.endAt;
  return (
    <>
      <PageHead title="Meter Survey" sub="Field form · campaign runs between its start and end time · photo + GPS stamped" crumbs={[["Survey"]]} />
      <div className="grid g21">
        <div className="card" style={{ maxWidth: 620, width: "100%", justifySelf: "center" }}>
          <div className="ch" style={{ background: "linear-gradient(90deg,#0f2a4a,#1d4ed8)", color: "#fff", borderRadius: "8px 8px 0 0" }}><h3>Meter Survey</h3><div className="grow" /><span className="small">{fmtDateTime(now)}</span></div>
          <div className="cb"><MeterForm schemes={schemes.map((s) => ({ id: s.id, name: s.name }))} camps={camps.map((c) => ({ id: c.id, code: c.code, name: c.name, schemeId: c.schemeId, start: fmtDateTime(c.startAt), end: fmtDateTime(c.endAt), open: open(c) }))} /></div>
        </div>
        <div>
          <div className="card"><div className="ch"><h3>Today · my survey</h3></div><div className="cb"><div className="kv">
            <div><small>Surveys today</small><b>{mine.length}</b></div><div><small>Duplicates flagged</small><b>{mine.filter((m) => m.isDuplicate).length}</b></div>
            <div><small>House closed</small><b>{mine.filter((m) => m.condition === "House closed").length}</b></div><div><small>Broken meters</small><b>{mine.filter((m) => /Broken/.test(m.condition ?? "")).length}</b></div>
          </div></div></div>
          <div className="card" style={{ marginTop: 14 }}><div className="ch"><h3>Meter campaigns</h3></div>
            <ul className="list">{camps.length ? camps.map((c) => <li key={c.id}><div className="grow"><b>{c.code}</b> {c.name}<div className="small muted">{fmtDateTime(c.startAt)} → {fmtDateTime(c.endAt)}</div><div className="prog" style={{ marginTop: 4 }}><span style={{ width: `${Math.min(100, (c._count.records / Math.max(1, c.target)) * 100)}%` }} /></div></div><Badge s={open(c) ? "RUNNING" : c.status === "RUNNING" ? "WINDOW_CLOSED" : c.status} /></li>) : <li className="muted">No meter campaigns — create one in Survey Campaigns.</li>}</ul>
          </div>
        </div>
      </div>
    </>
  );
}
