import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { fmtDate } from "@/lib/money";
import { Badge, Kpis, PageHead } from "@/components/ui";
import { DataTable, dateRange, listParams, type SP } from "@/components/table";
import { ConfirmButton } from "@/components/ConfirmButton";
import { advanceApplication, rejectApplication } from "../actions";

export default async function HscApplications({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await pagePerm("hsc");
  const sp = await searchParams; const p = listParams(sp); const sw = await schemeWhere(u);
  const where = { ...sw, ...(p.f("status") ? { status: p.f("status") } : {}), ...(p.f("type") ? { connectionType: p.f("type") } : {}), ...(dateRange(p) ? { createdAt: dateRange(p) } : {}), ...(p.q ? { OR: [{ appNo: { contains: p.q, mode: "insensitive" as const } }, { applicantName: { contains: p.q, mode: "insensitive" as const } }, { phone: { contains: p.q } }] } : {}) };
  const [rows, total, counts] = await Promise.all([db.hscApplication.findMany({ where, orderBy: { createdAt: "desc" }, skip: (p.page - 1) * p.size, take: p.size }), db.hscApplication.count({ where }), db.hscApplication.groupBy({ by: ["status"], where: sw, _count: true })]);
  const c = (s: string) => counts.find((x) => x.status === s)?._count ?? 0;
  const schemes = new Map((await db.scheme.findMany()).map((s) => [s.id, s.name]));
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="HSC Applications" sub="Applications received through Apply for HSC — document check → site verification → approval → installation" crumbs={[["Measurement"]]}>{can(u, "hsc", "create") && <Link className="btn p" href="/hsc/apply">+ New application</Link>}</PageHead>
      <Kpis cols={5} items={[{ k: "Submitted", v: c("SUBMITTED") }, { k: "Document check", v: c("DOC_CHECK") }, { k: "Site verification", v: c("SITE_VERIFICATION") }, { k: "Approved", v: c("APPROVED"), color: "var(--green)" }, { k: "Installed", v: c("INSTALLED") }]} />
      <DataTable<R> sp={sp} rows={rows} total={total} dates ph="Search application no., applicant, mobile…" filters={[{ name: "status", label: "Status", options: ["SUBMITTED", "DOC_CHECK", "SITE_VERIFICATION", "APPROVED", "INSTALLED", "REJECTED"] }, { name: "type", label: "Type", options: ["New HSC", "Existing HSC (regularisation)", "Existing HSC"] }]}
        cols={[{ h: "Application", r: (r) => <b>{r.appNo}</b> }, { h: "Date", nw: true, r: (r) => fmtDate(r.createdAt) }, { h: "Scheme", r: (r) => schemes.get(r.schemeId) }, { h: "Applicant", r: (r) => r.applicantName }, { h: "Father / husband", r: (r) => r.fatherName },
          { h: "Mobile", r: (r) => (u.viewPersonal ? r.phone : r.phone.slice(0, 2) + "XXXXXX" + r.phone.slice(-2)) }, { h: "Address", r: (r) => <div style={{ minWidth: 170 }}>{r.address}</div> }, { h: "Type", r: (r) => r.connectionType }, { h: "M / F", r: (r) => `${r.maleCount} / ${r.femaleCount}` }, { h: "ID proof", r: (r) => r.idProofType },
          { h: "Docs", r: (r) => ((r.documentIds as string[] | null) ?? []).map((d, i) => <a key={d} href={`/api/files/${d}`} target="_blank">📎{i + 1} </a>) }, { h: "Status", r: (r) => <Badge s={r.status} /> },
          { h: "Action", r: (r) => r.status === "APPROVED" ? <Link className="btn sm" href={`/hsc/install?app=${r.id}`}>Install</Link> : ["SUBMITTED", "DOC_CHECK", "SITE_VERIFICATION"].includes(r.status) && can(u, "hsc", "approve") ? <div style={{ display: "flex", gap: 4 }}><ConfirmButton className="btn sm g" action={advanceApplication.bind(null, r.id)} label="Next stage" confirm={`Move ${r.appNo} to the next stage?`} /><ConfirmButton action={rejectApplication.bind(null, r.id)} label="Reject" confirm={`Reject ${r.appNo}`} reason /></div> : r.rejectReason ? <span className="small muted">{r.rejectReason}</span> : null }]} />
    </>
  );
}
