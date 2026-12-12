import Link from "next/link";
import { can, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { PageHead } from "@/components/ui";

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const u = await requireUser(); const q = ((await searchParams).q ?? "").trim(); const sw = await schemeWhere(u);
  const c = { contains: q, mode: "insensitive" as const };
  const res: { t: string; items: [string, string][] }[] = [];
  if (q.length >= 2) {
    const [cons, mb, hsc, parties, docs, cmp] = await Promise.all([
      can(u, "dhandera", "view") ? db.consumer.findMany({ where: { ...sw, OR: [{ name: c }, { code: c }, { phone: c }] }, take: 8, select: { id: true, name: true, code: true } }) : [],
      can(u, "measurement", "view") ? db.measurementEntry.findMany({ where: { ...sw, deletedAt: null, OR: [{ pipeId: c }, { contractor: c }] }, take: 8, select: { id: true, mbNo: true, pipeId: true } }) : [],
      can(u, "hsc", "view") ? db.hscApplication.findMany({ where: { ...sw, OR: [{ appNo: c }, { applicantName: c }, { phone: c }] }, take: 8, select: { id: true, appNo: true, applicantName: true } }) : [],
      can(u, "accounts", "view") ? db.party.findMany({ where: { OR: [{ name: c }, { phone: c }] }, take: 8, select: { id: true, name: true } }) : [],
      can(u, "accounts", "view") ? db.document.findMany({ where: { number: c }, take: 8, select: { id: true, number: true, type: true } }) : [],
      can(u, "dhandera", "view") ? db.complaint.findMany({ where: { ...sw, complaintNo: c }, take: 8, select: { id: true, complaintNo: true } }) : [],
    ]);
    res.push({ t: "Consumers", items: cons.map((x) => [`${x.code} · ${x.name}`, `/dhandera/view?q=${encodeURIComponent(x.code)}`]) },
      { t: "MB entries", items: mb.map((x) => [`MB #${x.mbNo} · ${x.pipeId}`, `/measurement/mb/${x.id}`]) },
      { t: "HSC applications", items: hsc.map((x) => [`${x.appNo} · ${x.applicantName}`, `/hsc/applications?q=${encodeURIComponent(x.appNo)}`]) },
      { t: "Parties", items: parties.map((x) => [x.name, `/accounts/parties/${x.id}`]) },
      { t: "Documents", items: docs.map((x) => [`${x.number} · ${x.type}`, `/accounts/docs/view/${x.id}`]) },
      { t: "Complaints", items: cmp.map((x) => [x.complaintNo, `/dhandera/complaints/${x.id}`]) });
  }
  return (
    <>
      <PageHead title="Search" sub={q ? `Results for “${q}” (only modules you can view)` : "Type at least 2 characters in the top search box"} />
      {res.filter((g) => g.items.length).map((g) => <div className="card" key={g.t} style={{ marginBottom: 12 }}><div className="ch"><h3>{g.t}</h3></div><div className="cb">{g.items.map(([l, h]) => <div key={h} style={{ padding: "3px 0" }}><Link href={h}>{l}</Link></div>)}</div></div>)}
      {q.length >= 2 && !res.some((g) => g.items.length) && <div className="card"><div className="cb muted">No matches.</div></div>}
    </>
  );
}
