import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { D, inr, toNum } from "@/lib/money";
import { stockByGodown } from "@/lib/stock";
import { PageHead } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { godownTransfer } from "../actions";

export default async function Godowns({ searchParams }: { searchParams: Promise<{ g?: string }> }) {
  const u = await pagePerm("inventory");
  const sp = await searchParams;
  const [godowns, items, stock] = await Promise.all([db.godown.findMany({ orderBy: { name: "asc" } }), db.item.findMany({ where: { kind: "PRODUCT", deletedAt: null }, orderBy: { name: "asc" } }), stockByGodown(db)]);
  const sel = godowns.find((g) => g.id === sp.g) ?? godowns[0];
  const im = new Map(items.map((i) => [i.id, i]));
  const of = (gid: string) => stock.filter((s) => s.godownId === gid && toNum(s._sum.qty) !== 0);
  const val = (gid: string) => of(gid).reduce((t, s) => t.plus(D(s._sum.qty).times(im.get(s.itemId)?.purchasePrice ?? 0)), D(0));
  return (
    <>
      <PageHead title="Godown Management" sub="Stock per godown / site store · transfer between godowns" crumbs={[["Accounts"]]}>{can(u, "inventory", "create") && <Link className="btn p" href="/r/godowns/new">+ Add godown</Link>}</PageHead>
      <div className="grid g3" style={{ marginBottom: 14 }}>{godowns.map((g) => <Link key={g.id} href={`/accounts/godowns?g=${g.id}`} className="card cb" style={{ color: "inherit", outline: g.id === sel?.id ? "2px solid var(--blue)" : undefined }}><b>{g.name}</b><div className="small muted">{g.address} {g.inCharge ? `· ${g.inCharge}` : ""}</div><div style={{ marginTop: 8 }}>{of(g.id).length} items · <b>{inr(val(g.id))}</b></div></Link>)}</div>
      <div className="grid g21">
        <div className="card"><div className="ch"><h3>Stock in {sel?.name}</h3><div className="grow" />{sel && <Link className="btn sm" href={`/r/godowns/${sel.id}`}>Edit godown</Link>}</div><table className="t"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Value</th></tr></thead><tbody>
          {sel && of(sel.id).map((s) => { const i = im.get(s.itemId); return i ? <tr key={s.itemId}><td><Link href={`/accounts/items/${i.id}`}>{i.name}</Link></td><td className="num">{toNum(s._sum.qty)} {i.unit}</td><td className="num">{inr(D(s._sum.qty).times(i.purchasePrice))}</td></tr> : null; })}
        </tbody></table></div>
        {can(u, "inventory", "edit") && <div className="card"><div className="ch"><h3>Transfer stock</h3></div><div className="cb">
          <ActionForm action={godownTransfer} className="form" footer={<div style={{ marginTop: 10 }}><Submit>Transfer</Submit></div>}>
            <Field name="itemId" label="Item" type="select" required options={items.map((i) => [i.id, i.name])} />
            <Field name="fromId" label="From godown" type="select" required options={godowns.map((g) => [g.id, g.name])} defaultValue={sel?.id} />
            <Field name="toId" label="To godown" type="select" required options={godowns.map((g) => [g.id, g.name])} />
            <Field name="qty" label="Quantity" type="number" required min={0} /><Field name="note" label="Note / challan ref" />
          </ActionForm></div></div>}
      </div>
    </>
  );
}
