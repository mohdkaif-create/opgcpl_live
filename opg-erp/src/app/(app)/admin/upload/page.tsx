import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes } from "@/lib/scope";
import { fmtDateTime } from "@/lib/money";
import type { Module } from "@/lib/rbac";
import { Badge, PageHead } from "@/components/ui";
import ImportWizard from "@/components/ImportWizard";
import { ConfirmButton } from "@/components/ConfirmButton";
import { loadSample } from "../actions";
import { IMPORT_COLUMNS, type ImportKind } from "@/server/imports";

const CARDS: { kind: ImportKind; title: string; desc: string; module: Module; view: string; scheme: boolean }[] = [
  { kind: "BOQ", title: "BOQ Master", desc: "Tender BOQ as the department issued it, or the plain template", module: "boq", view: "/r/boq", scheme: true },
  { kind: "DESIGN", title: "Distribution Design", desc: "Pipe ID, start/stop node, design length", module: "boq", view: "/r/design", scheme: true },
  { kind: "SURVEY", title: "Upload Survey (master)", desc: "Meter list for a survey campaign", module: "survey", view: "/survey/records", scheme: false },
  { kind: "CONSUMERS", title: "Consumer Master", desc: "Consumers with meter, opening reading, arrears", module: "dhandera", view: "/r/consumers", scheme: true },
  { kind: "PARTIES", title: "Parties", desc: "Customers and suppliers with GSTIN, opening balance", module: "accounts", view: "/accounts/parties", scheme: false },
  { kind: "ITEMS", title: "Items", desc: "Item master with HSN, GST, prices", module: "inventory", view: "/accounts/items", scheme: false },
];
export default async function MasterUpload({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const u = await pagePerm("boq");
  const sp = await searchParams; const sel = CARDS.find((c) => c.kind === sp.kind);
  const [schemes, camps, batches] = await Promise.all([allowedSchemes(u), sel?.kind === "SURVEY" ? db.surveyCampaign.findMany({ orderBy: { startAt: "desc" } }) : [], db.importBatch.findMany({ where: { kind: { not: "MB" } }, orderBy: { createdAt: "desc" }, take: 30 })]);
  return (
    <>
      <PageHead title="Master / Upload Control Panel" sub="Upload masters from Excel / CSV · preview and validation before anything is saved" crumbs={[["Admin Control Panel"]]}>
        {can(u, "admin", "edit") && <ConfirmButton action={loadSample} label="Load sample data" className="btn" confirm={"Add sample data to every master?\n\nAdds godowns, parties, items, a contractor, a complete sample scheme (BOQ, design pipes, consumers, survey campaign, staff), and sample BOQ + pipes to any of your schemes that have none yet.\n\nNothing existing is changed or deleted, and running it again adds nothing twice."} />}
      </PageHead>
      <div className="note" style={{ marginBottom: 12 }}>Empty dropdowns (for example <b>Category</b> in Add Measurement) mean that master has no data yet — Category comes from the scheme&apos;s <b>BOQ</b>, Pipe ID from its <b>Design</b> master. Upload them below, or press <b>Load sample data</b> to try things out.</div>
      <div className="grid g3" style={{ marginBottom: 14 }}>{CARDS.map((c) => <div key={c.kind} className="card cb" style={{ outline: sel?.kind === c.kind ? "2px solid var(--blue)" : undefined }}><b>{c.title}</b><div className="small muted" style={{ margin: "4px 0 10px" }}>{c.desc}</div><div style={{ display: "flex", gap: 6 }}>{can(u, c.module, "import") && <Link className="btn sm p" href={c.kind === "BOQ" ? "/r/boq/upload" : `/admin/upload?kind=${c.kind}`}>Upload</Link>}<a className="btn sm" href={`/api/template/${c.kind.toLowerCase()}`}>Template</a><Link className="btn sm" href={c.view}>View data</Link></div></div>)}</div>
      {sel && (can(u, sel.module, "import") ? <><h4 style={{ margin: "0 0 8px" }}>Upload · {sel.title}</h4><ImportWizard kind={sel.kind} back="/admin/upload" schemes={sel.scheme ? schemes.filter((s) => s.status === "ACTIVE").map((s) => ({ id: s.id, name: s.name })) : undefined} campaigns={sel.kind === "SURVEY" ? camps.map((c) => ({ id: c.id, name: `${c.code} · ${c.name}` })) : undefined} columns={IMPORT_COLUMNS[sel.kind]} /></> : <div className="note er">You do not have import permission for {sel.title}.</div>)}
      <div className="card" style={{ marginTop: 14 }}><div className="ch"><h3>Import history</h3></div><table className="t"><thead><tr><th>Batch</th><th>Time</th><th>Type</th><th>File</th><th className="num">Rows</th><th className="num">Imported</th><th className="num">Skipped</th><th>Status</th></tr></thead><tbody>
        {batches.map((b) => <tr key={b.id}><td className="mono">{b.batchNo}</td><td>{fmtDateTime(b.createdAt)}</td><td>{b.kind}</td><td>{b.fileName}</td><td className="num">{b.totalRows}</td><td className="num">{b.importedRows}</td><td className="num">{b.skippedRows}</td><td><Badge s={b.status} /></td></tr>)}
        {!batches.length && <tr><td colSpan={8} className="muted">No imports yet.</td></tr>}
      </tbody></table></div>
    </>
  );
}
