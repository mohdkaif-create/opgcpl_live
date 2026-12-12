import Link from "next/link";
import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { inr, fmtDate } from "@/lib/money";
import { RESOURCES, resolveOptions, type FieldDef } from "@/server/resources";
import { Badge, PageHead } from "@/components/ui";
import { DataTable, listParams, type SP } from "@/components/table";
import { bulkDeleteResource, deleteResource } from "../actions";
import BulkBar from "./BulkBar";
import { ConfirmButton } from "@/components/ConfirmButton";

export default async function ResourceList({ params, searchParams }: { params: Promise<{ res: string }>; searchParams: Promise<SP> }) {
  const { res } = await params; const sp = await searchParams;
  const r = RESOURCES[res]; if (!r) notFound();
  const u = await pagePerm(r.module);
  const p = listParams(sp);
  const where: Record<string, unknown> = {};
  if (r.softDelete) where.deletedAt = null;
  if (r.scheme) Object.assign(where, await schemeWhere(u));
  const search = r.fields.filter((f) => f.search && !f.computed);
  if (p.q && search.length) where.OR = search.map((f) => ({ [f.name]: { contains: p.q, mode: "insensitive" } }));
  for (const f of r.fields.filter((f) => f.filter && !f.computed)) { const v = p.f(f.name); if (v) where[f.name] = v; }
  const dl = r.delegate();
  const [rows, total] = await Promise.all([dl.findMany({ where, orderBy: r.orderBy, skip: (p.page - 1) * p.size, take: p.size }), dl.count({ where })]);
  const listFields = r.fields.filter((f) => f.list);
  const opts = new Map<string, Map<string, string>>();
  for (const f of r.fields) if (f.options || f.optionsFrom) opts.set(f.name, new Map((await resolveOptions(f, u)).map((o) => (Array.isArray(o) ? o : [o, o]))));
  const schemes = new Map((await db.scheme.findMany()).map((s) => [s.id, s.name]));
  const show = (f: FieldDef, v: unknown) => {
    if (v == null || v === "") return "—";
    if (f.fmt === "inr") return inr(String(v));
    if (f.type === "date" || v instanceof Date) return fmtDate(v as Date);
    if (f.name === "status") return <Badge s={String(v)} />;
    if (typeof v === "boolean") return v ? "Yes" : "No";
    const o = opts.get(f.name)?.get(String(v)); if (o) return o;
    const s = String(v); return s.length > 90 ? s.slice(0, 90) + "…" : s;
  };
  const mayDelete = can(u, r.module, "delete");
  const FORM = "bulk-del";
  const cols = [
    ...(mayDelete ? [{ h: "", r: (row: Record<string, unknown>) => <input type="checkbox" name="ids" value={String(row.id)} form={FORM} aria-label="Select row" /> }] : []),
    ...listFields.map((f) => ({ h: f.label, num: f.type === "number" || !!f.computed, r: (row: Record<string, unknown>) => show(f, f.computed ? f.computed(row) : row[f.name]) })),
    ...(r.scheme ? [{ h: "Scheme", r: (row: Record<string, unknown>) => schemes.get(String(row.schemeId)) ?? "—" }] : []),
    { h: "", r: (row: Record<string, unknown>) => (
      <div style={{ display: "flex", gap: 4 }}>
        {can(u, r.module, "edit") && <Link className="btn sm" href={`/r/${res}/${row.id}`}>Edit</Link>}
        {can(u, r.module, "delete") && <ConfirmButton action={deleteResource.bind(null, res, String(row.id))} label="Delete" confirm={`Delete this ${r.singular.toLowerCase()}?`} />}
      </div>) },
  ];
  const filters = await Promise.all(r.fields.filter((f) => f.filter && !f.computed).map(async (f) => ({ name: f.name, label: f.label, options: f.options ?? (await resolveOptions(f, u)) })));
  return (
    <>
      <PageHead title={r.title} sub={r.sub} crumbs={[[r.group, r.groupHref]]}>
        <a className="btn" href={`/api/master-template/${res}`}>Sample CSV</a>
        {can(u, r.module, "create") && <Link className="btn" href={`/r/${res}/upload`}>Upload</Link>}
        {can(u, r.module, "create") && <Link className="btn p" href={`/r/${res}/new`}>+ New {r.singular.toLowerCase()}</Link>}
      </PageHead>
      {mayDelete && <><form id={FORM} action={bulkDeleteResource.bind(null, res)} /><BulkBar formId={FORM} singular={r.singular} /></>}
      <DataTable sp={sp} cols={cols} rows={rows} total={total} filters={filters} exportKey={`r-${res}`} ph={`Search ${search.map((f) => f.label.toLowerCase()).join(", ")}…`} />
    </>
  );
}
