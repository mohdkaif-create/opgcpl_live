import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes } from "@/lib/scope";
import { fmtDateTime } from "@/lib/money";
import { Badge, PageHead } from "@/components/ui";
import ImportWizard from "@/components/ImportWizard";
import { ConfirmButton } from "@/components/ConfirmButton";
import { IMPORT_COLUMNS } from "@/server/imports";
import { rollbackBatch } from "../actions";

export default async function MbUpload() {
  const u = await pagePerm("measurement", "import");
  const schemes = (await allowedSchemes(u)).filter((s) => s.status === "ACTIVE");
  const batches = await db.importBatch.findMany({ where: { kind: "MB" }, orderBy: { createdAt: "desc" }, take: 50 });
  const sn = new Map(schemes.map((s) => [s.id, s.name])); const users = new Map((await db.user.findMany({ select: { id: true, email: true } })).map((x) => [x.id, x.email]));
  return (
    <>
      <PageHead title="MB Upload" sub="Bulk measurement entries from Excel / CSV · validated against BOQ master · duplicates rejected · imported as Draft" crumbs={[["Admin Control Panel"]]} />
      <ImportWizard kind="MB" back="/admin/mb-upload" schemes={schemes.map((s) => ({ id: s.id, name: s.name }))} columns={IMPORT_COLUMNS.MB} />
      <div className="card" style={{ marginTop: 14 }}><div className="ch"><h3>Upload history</h3></div><div className="tw"><table className="t"><thead><tr><th>Batch</th><th>Time</th><th>Scheme</th><th>File</th><th className="num">Rows</th><th className="num">Imported</th><th className="num">Skipped</th><th>By</th><th>Status</th><th></th></tr></thead><tbody>
        {batches.map((b) => <tr key={b.id}><td className="mono">{b.batchNo}</td><td>{fmtDateTime(b.createdAt)}</td><td>{sn.get(b.schemeId ?? "")}</td><td>{b.fileName}</td><td className="num">{b.totalRows}</td><td className="num">{b.importedRows}</td><td className="num">{b.skippedRows}</td><td className="small">{users.get(b.createdById ?? "")}</td><td><Badge s={b.status} /></td><td>{b.status === "COMPLETED" && can(u, "measurement", "import") && <ConfirmButton action={rollbackBatch.bind(null, b.id)} label="Rollback" confirm={`Roll back ${b.batchNo}? Its draft / submitted MB rows will be removed (blocked if any are approved).`} />}</td></tr>)}
        {!batches.length && <tr><td colSpan={10} className="muted">No uploads yet.</td></tr>}
      </tbody></table></div></div>
    </>
  );
}
