import Link from "next/link";
import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { D, fmtDateTime, inr, toNum } from "@/lib/money";
import { KV, PageHead } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { stockAdjust } from "../../actions";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await pagePerm("inventory");
  const it = await db.item.findUnique({ where: { id: (await params).id } });
  if (!it) notFound();
  const [moves, godowns, byG] = await Promise.all([db.stockMovement.findMany({ where: { itemId: it.id }, orderBy: { createdAt: "desc" }, take: 100 }), db.godown.findMany({ orderBy: { name: "asc" } }), db.stockMovement.groupBy({ by: ["godownId"], where: { itemId: it.id }, _sum: { qty: true } })]);
  const gn = new Map(godowns.map((g) => [g.id, g.name]));
  const total = byG.reduce((t, g) => t.plus(D(g._sum.qty)), D(0));
  return (
    <>
      <PageHead title={it.name} sub={`${it.code} · ${it.kind.toLowerCase()} · ${it.category ?? ""}`} crumbs={[["Accounts"], ["Items / Inventory", "/accounts/items"]]}><Link className="btn" href={`/r/items/${it.id}`}>Edit item</Link></PageHead>
      <div className="grid g21">
        <div className="card"><div className="ch"><h3>Stock movements</h3></div><div className="tw"><table className="t"><thead><tr><th>Time</th><th>Type</th><th>Godown</th><th className="num">Qty</th><th className="num">Rate</th><th>Note</th></tr></thead><tbody>
          {moves.map((m) => <tr key={m.id}><td className="nw">{fmtDateTime(m.createdAt)}</td><td>{m.type.replace(/_/g, " ").toLowerCase()}</td><td>{gn.get(m.godownId)}</td><td className="num" style={{ color: toNum(m.qty) < 0 ? "var(--red)" : "var(--green)" }}>{toNum(m.qty) > 0 ? "+" : ""}{toNum(m.qty)}</td><td className="num">{inr(m.rate)}</td><td className="small">{m.note ?? (m.sourceType === "Document" ? <Link href={`/accounts/docs/view/${m.sourceId}`}>document</Link> : m.sourceType)}</td></tr>)}
          {!moves.length && <tr><td colSpan={6} className="muted">No movements yet.</td></tr>}
        </tbody></table></div></div>
        <div>
          <div className="card cb"><KV items={[["In stock", <b key="s">{toNum(total)} {it.unit}</b>], ["Value", inr(total.times(it.purchasePrice))], ["Sales price", inr(it.salePrice)], ["Purchase price", inr(it.purchasePrice)], ["GST", `${toNum(it.gstRate)}%`], ["HSN", it.hsn], ["Low stock alert", toNum(it.lowStockAlert)]]} />
            <table className="t" style={{ marginTop: 10 }}><tbody>{byG.map((g) => <tr key={g.godownId}><td>{gn.get(g.godownId)}</td><td className="num">{toNum(g._sum.qty)}</td></tr>)}</tbody></table></div>
          {can(u, "inventory", "edit") && it.kind === "PRODUCT" && <div className="card" style={{ marginTop: 14 }}><div className="ch"><h3>Adjust stock</h3></div><div className="cb">
            <ActionForm action={stockAdjust} className="form c2" footer={<div style={{ marginTop: 10 }}><Submit>Save adjustment</Submit></div>}>
              <input type="hidden" name="itemId" value={it.id} />
              <Field name="kind" label="Add / reduce" type="select" required options={[["ADD", "Add stock"], ["REDUCE", "Reduce stock"]]} defaultValue="ADD" />
              <Field name="godownId" label="Godown" type="select" required options={godowns.map((g) => [g.id, g.name])} defaultValue={it.defaultGodownId} />
              <Field name="qty" label={`Quantity (${it.unit})`} type="number" required min={0} /><Field name="note" label="Reason" required placeholder="e.g. physical count, damaged" />
            </ActionForm></div></div>}
        </div>
      </div>
    </>
  );
}
