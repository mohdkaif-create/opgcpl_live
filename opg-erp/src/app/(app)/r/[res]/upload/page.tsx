import { notFound } from "next/navigation";
import Link from "next/link";
import { pagePerm } from "@/lib/auth";
import { allowedSchemes } from "@/lib/scope";
import { RESOURCES } from "@/server/resources";
import { PageHead } from "@/components/ui";
import UploadForm from "./UploadForm";

export default async function MasterUpload({ params }: { params: Promise<{ res: string }> }) {
  const { res } = await params;
  const r = RESOURCES[res]; if (!r) notFound();
  const u = await pagePerm(r.module, "create");
  const schemes = r.scheme ? (await allowedSchemes(u)).map((s) => ({ id: s.id, name: s.name })) : [];
  const cols = r.fields.filter((f) => !f.computed && f.name !== "schemeId").map((f) => ({ label: f.label, required: !!f.required, hint: f.options?.length ? f.options.map((o) => (Array.isArray(o) ? o[1] : o)).slice(0, 6).join(" / ") : f.type === "number" ? "number" : f.type === "date" ? "YYYY-MM-DD" : f.type === "checkbox" ? "Yes / No" : "" }));
  return (
    <>
      <PageHead title={`Upload — ${r.title}`} sub={res === "boq" ? "Upload the department’s own tender BOQ exactly as it came (.xls or .xlsx), or the plain template. Heading rows become the section name; rows already in this scheme are left untouched." : "Download the sample, fill it in, upload it back. Existing rows are never touched."} crumbs={[[r.group, r.groupHref], [r.title, `/r/${res}`]]}>
        <a className="btn" href={`/api/master-template/${res}`}>Download sample {res === "boq" ? "BOQ (Excel)" : "CSV"}</a>
        <Link className="btn" href={`/r/${res}`}>Back to list</Link>
      </PageHead>
      <div className="grid g21">
        <UploadForm res={res} schemes={schemes} needsScheme={!!r.scheme} />
        <div className="card">
          <div className="ch"><h3>Columns in the file</h3><span className="small muted">* = must be filled</span></div>
          <div className="tw"><table className="t"><thead><tr><th>Column</th><th>Value</th></tr></thead><tbody>
            {cols.map((c) => <tr key={c.label}><td>{c.label}{c.required && <span className="req"> *</span>}</td><td className="small muted">{c.hint || "text"}</td></tr>)}
          </tbody></table></div>
        </div>
      </div>
    </>
  );
}
