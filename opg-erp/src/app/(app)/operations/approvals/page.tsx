import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { fmtDate } from "@/lib/money";
import { Empty, Kpis, PageHead } from "@/components/ui";

export default async function Approvals() {
  const u = await pagePerm("operations"); const sw = await schemeWhere(u);
  const [mb, hsc, cmp, ra, docs] = await Promise.all([
    can(u, "measurement", "approve") ? db.measurementEntry.findMany({ where: { ...sw, status: "SUBMITTED", deletedAt: null }, orderBy: { mbDate: "asc" }, take: 30, select: { id: true, mbNo: true, pipeId: true, mbDate: true } }) : [],
    can(u, "hsc", "approve") ? db.hscApplication.findMany({ where: { ...sw, status: { in: ["SUBMITTED", "DOC_CHECK", "SITE_VERIFICATION"] } }, orderBy: { createdAt: "asc" }, take: 30, select: { id: true, appNo: true, applicantName: true, status: true } }) : [],
    can(u, "dhandera", "approve") ? db.complaint.findMany({ where: { ...sw, status: "ESCALATED" }, take: 30, select: { id: true, complaintNo: true, type: true } }) : [],
    can(u, "measurement", "approve") ? db.raBill.findMany({ where: { ...sw, status: "DRAFT" }, take: 30, select: { id: true, billNo: true, contractorId: true } }) : [],
    can(u, "accounts", "approve") ? db.document.findMany({ where: { status: "DRAFT" }, take: 30, select: { id: true, number: true, type: true } }).catch(() => []) : [],
  ]);
  const groups: { t: string; items: { id: string; label: string; href: string }[] }[] = [
    { t: "MB entries awaiting approval", items: mb.map((x) => ({ id: x.id, label: `MB #${x.mbNo} · ${x.pipeId} · ${fmtDate(x.mbDate)}`, href: `/measurement/mb/${x.id}` })) },
    { t: "HSC applications in process", items: hsc.map((x) => ({ id: x.id, label: `${x.appNo} · ${x.applicantName} · ${x.status}`, href: `/hsc/applications?q=${encodeURIComponent(x.appNo)}` })) },
    { t: "Escalated complaints", items: cmp.map((x) => ({ id: x.id, label: `${x.complaintNo} · ${x.type}`, href: `/dhandera/complaints/${x.id}` })) },
    { t: "RA bills pending posting", items: ra.map((x) => ({ id: x.id, label: `${x.billNo} · ${x.contractorId}`, href: `/utilities/contractor-billing/${x.id}` })) },
    { t: "Draft accounting documents", items: (docs as { id: string; number: string; type: string }[]).map((x) => ({ id: x.id, label: `${x.number} · ${x.type}`, href: `/accounts/docs/view/${x.id}` })) },
  ];
  return (
    <>
      <PageHead title="Approvals Inbox" sub="Everything waiting for your decision, across modules you can approve" crumbs={[["Operations"]]} />
      <Kpis cols={5} items={groups.map((g) => ({ k: g.t.split(" ").slice(0, 2).join(" "), v: g.items.length }))} />
      {groups.every((g) => !g.items.length) ? <div className="card"><div className="cb"><Empty>Nothing is waiting for you.</Empty></div></div> :
        groups.filter((g) => g.items.length).map((g) => <div className="card" key={g.t} style={{ marginBottom: 12 }}><div className="ch"><h3>{g.t}</h3></div><div className="cb">{g.items.map((i) => <div key={i.id} style={{ padding: "4px 0" }}><Link href={i.href}>{i.label}</Link></div>)}</div></div>)}
    </>
  );
}
