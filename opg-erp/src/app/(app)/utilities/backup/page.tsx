import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/money";
import { Badge, Note, PageHead } from "@/components/ui";
import { runBackup } from "../actions";

export default async function BackupPage() {
  const u = await pagePerm("utilities");
  const rows = await db.backup.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
  return (
    <>
      <PageHead title="Backup Utility" sub="Full PostgreSQL dump (pg_dump custom format) stored on the server" crumbs={[["Utilities"]]}>
        {can(u, "utilities", "create") && <form action={runBackup}><button className="btn p">Create backup now</button></form>}
      </PageHead>
      <Note kind="i">Also schedule automatic dumps on the server (cron) and copy them off-site. Restore with <code>pg_restore --clean --dbname=… file.dump</code>.</Note>
      <div className="card" style={{ marginTop: 12 }}><div className="tw"><table className="t"><thead><tr><th>When</th><th>File</th><th className="num">Size</th><th>By</th><th>Status</th><th></th></tr></thead><tbody>
        {rows.map((b) => <tr key={b.id}><td>{fmtDate(b.createdAt)} {b.createdAt.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}</td><td>{b.fileName}</td><td className="num">{(b.sizeBytes / 1048576).toFixed(2)} MB</td><td>{b.byEmail}</td><td><Badge s={b.status} /></td><td>{b.status === "OK" && <a href={`/api/backup/${b.id}`}>Download</a>}</td></tr>)}
        {!rows.length && <tr><td colSpan={6} className="muted">No backups yet.</td></tr>}</tbody></table></div></div>
    </>
  );
}
