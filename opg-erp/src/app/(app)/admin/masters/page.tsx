import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { LISTS, LIST_KEYS, type ListKey } from "@/lib/masters";
import { Badge, Note, PageHead } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { addValue, moveValue, toggleValue } from "../actions";

export default async function Masters({ searchParams }: { searchParams: Promise<{ list?: string }> }) {
  const u = await pagePerm("admin");
  const sp = await searchParams;
  const list = (LIST_KEYS.includes(sp.list as ListKey) ? sp.list : LIST_KEYS[0]) as ListKey;
  const rows = await db.lookup.findMany({ where: { list }, orderBy: [{ sortOrder: "asc" }, { value: "asc" }] });
  const counts = await db.lookup.groupBy({ by: ["list"], _count: true, where: { active: true } });
  const countOf = (k: string) => counts.find((c) => c.list === k)?._count ?? 0;
  const edit = can(u, "admin", "edit");

  return (
    <>
      <PageHead title="Drop-down Masters" sub="Every list the forms offer — add your own values, rename them or switch off the ones you do not use" crumbs={[["Admin Control Panel"]]} />
      <Note kind="i">Nothing here is fixed in the software. A value switched off stays on old records but is no longer offered on new entries. Contractors have their own master at <Link href="/r/contractors">Admin → Contractors</Link>.</Note>
      <div className="grid" style={{ gridTemplateColumns: "260px 1fr", gap: 14, marginTop: 12, alignItems: "start" }}>
        <div className="card"><div className="ch"><h3>Lists</h3></div><div className="cb" style={{ padding: 6 }}>
          {LIST_KEYS.map((k) => (
            <Link key={k} href={`/admin/masters?list=${k}`} className="mrow" style={{ background: k === list ? "var(--blue-50, #eff6ff)" : undefined }}>
              <span><b>{LISTS[k].label}</b><small>{LISTS[k].where}</small></span>
              <span className="small muted">{countOf(k)}</span>
            </Link>
          ))}
        </div></div>

        <div>
          <div className="card"><div className="ch"><h3>{LISTS[list].label}</h3><div className="grow" /><span className="small muted">Used in: {LISTS[list].where}</span></div>
            <div className="tw"><table className="t"><thead><tr><th>Value</th><th className="num">Order</th><th>Status</th><th>Source</th><th /></tr></thead><tbody>
              {rows.map((r, i) => (
                <tr key={r.id} style={{ opacity: r.active ? 1 : 0.55 }}>
                  <td><b>{r.value}</b></td>
                  <td className="num">{r.sortOrder}</td>
                  <td>{r.active ? <Badge s="ACTIVE" /> : <Badge s="INACTIVE" />}</td>
                  <td className="small muted">{r.isSystem ? "Shipped default" : "Added by you"}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{edit && <>
                    <form action={moveValue} style={{ display: "inline" }}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="dir" value="-1" /><button className="btn sm" disabled={i === 0}>↑</button></form>{" "}
                    <form action={moveValue} style={{ display: "inline" }}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="dir" value="1" /><button className="btn sm" disabled={i === rows.length - 1}>↓</button></form>{" "}
                    <form action={toggleValue} style={{ display: "inline" }}><input type="hidden" name="id" value={r.id} /><button className="btn sm">{r.active ? "Switch off" : "Switch on"}</button></form>
                  </>}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={5} className="muted">This list is empty, so the forms fall back to the shipped defaults. Add your own values below.</td></tr>}
            </tbody></table></div>
          </div>

          {edit && <div className="card" style={{ marginTop: 14 }}><div className="ch"><h3>Add a value</h3></div><div className="cb">
            <ActionForm action={addValue} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Add to {LISTS[list].label.toLowerCase()}</Submit></div>}>
              <input type="hidden" name="list" value={list} />
              <Field name="value" label="Value" required placeholder="As it should appear in the drop-down" />
              <Field name="sortOrder" label="Order" type="number" defaultValue={rows.length} hint="Lower numbers appear first" />
            </ActionForm>
          </div></div>}
        </div>
      </div>
    </>
  );
}
