import Link from "next/link";
import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { PageHead } from "@/components/ui";

export default async function FormsDashboard() {
  const u = await pagePerm("admin");
  const sw = await schemeWhere(u);
  const day = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) + "T00:00:00+05:30"); const week = new Date(day.getTime() - 6 * 864e5);
  const c = async (fn: (w: { gte: Date } | undefined) => Promise<number>) => Promise.all([fn({ gte: day }), fn({ gte: week }), fn(undefined)]);
  const forms = [
    { name: "MB Entry", href: "/measurement/add", list: "/measurement/mb", n: await c((d) => db.measurementEntry.count({ where: { ...sw, deletedAt: null, ...(d ? { createdAt: d } : {}) } })) },
    { name: "Apply for HSC", href: "/hsc/apply", list: "/hsc/applications", n: await c((d) => db.hscApplication.count({ where: { ...sw, ...(d ? { createdAt: d } : {}) } })) },
    { name: "HSC Installation", href: "/hsc/install", list: "/hsc/installed", n: await c((d) => db.hscInstallation.count({ where: { ...sw, ...(d ? { createdAt: d } : {}) } })) },
    { name: "Fittings Entry", href: "/measurement/fittings/new", list: "/measurement/fittings", n: await c((d) => db.fitting.count({ where: { ...sw, ...(d ? { createdAt: d } : {}) } })) },
    { name: "Meter Survey", href: "/survey/meter", list: "/survey/records?type=METER", n: await c((d) => db.surveyRecord.count({ where: { ...sw, type: "METER", ...(d ? { createdAt: d } : {}) } })) },
    { name: "Area Survey", href: "/survey/area", list: "/survey/records?type=AREA", n: await c((d) => db.surveyRecord.count({ where: { ...sw, type: "AREA", ...(d ? { createdAt: d } : {}) } })) },
    { name: "Complaint Register", href: "/dhandera/complaints?new=1", list: "/dhandera/complaints", n: await c((d) => db.complaint.count({ where: { ...sw, ...(d ? { createdAt: d } : {}) } })) },
    { name: "Meter Reading", href: "/dhandera/reading", list: "/dhandera/view?tab=read", n: await c((d) => db.meterReading.count({ where: d ? { createdAt: d } : {} })) },
    { name: "Daily Progress (DPR)", href: "/r/dpr/new", list: "/r/dpr", n: await c((d) => db.dprReport.count({ where: d ? { createdAt: d } : {} })) },
  ];
  return (
    <>
      <PageHead title="Forms Dashboard" sub="Every data-entry form with today / last 7 days / total submissions (within your scheme scope)" crumbs={[["Admin Control Panel"]]} />
      <div className="card"><table className="t"><thead><tr><th>Form</th><th className="num">Today</th><th className="num">7 days</th><th className="num">Total</th><th></th></tr></thead><tbody>
        {forms.map((f) => <tr key={f.name}><td><b>{f.name}</b></td><td className="num">{f.n[0]}</td><td className="num">{f.n[1]}</td><td className="num">{f.n[2]}</td><td><div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}><Link className="btn sm" href={f.href}>Open form</Link><Link className="btn sm" href={f.list}>Records</Link></div></td></tr>)}
      </tbody></table></div>
    </>
  );
}
