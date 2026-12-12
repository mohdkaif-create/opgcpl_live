import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { D, inr, toNum } from "@/lib/money";
import { stockValue } from "@/server/acc-queries";
import { Kpis, PageHead } from "@/components/ui";
import { DataTable, listParams, type SP } from "@/components/table";
import { lookups } from "@/lib/masters";
import { ItemButton } from "@/components/mbb/DialogButtons";
import { itemInit } from "@/components/mbb/init";

export default async function Items({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await pagePerm("inventory");
  const sp = await searchParams; const p = listParams(sp);
  const services = await db.item.findMany({ where: { kind: "SERVICE", deletedAt: null } });
  const all = [...(await stockValue()), ...services.map((s) => ({ ...s, stock: D(0), value: D(0) }))];
  const low = (r: (typeof all)[number]) => r.kind === "PRODUCT" && toNum(r.lowStockAlert) > 0 && r.stock.lessThanOrEqualTo(r.lowStockAlert);
  const filt = all.filter((r) => (!p.q || `${r.name} ${r.code} ${r.hsn ?? ""}`.toLowerCase().includes(p.q.toLowerCase())) && (!p.f("category") || r.category === p.f("category")) && (!p.f("kind") || r.kind === p.f("kind")) && (p.f("stock") !== "Low stock" || low(r))).sort((a, b) => a.name.localeCompare(b.name));
  const rows = filt.slice((p.page - 1) * p.size, p.page * p.size);
  const lk = await lookups("ITEM_CATEGORY", "UNIT");
  const godowns = (await db.godown.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }));
  const dlg = { categories: [...new Set([...lk.ITEM_CATEGORY, ...(all.map((r) => r.category).filter(Boolean) as string[])])], units: [...new Set([...lk.UNIT, ...(all.map((r) => r.unit))])], godowns };
  const canEdit = can(u, "inventory", "edit");
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="Items / Inventory" sub="Products and services · stock is the sum of all movements across godowns" crumbs={[["Accounts"]]}>{can(u, "inventory", "import") && <Link className="btn" href="/admin/upload?kind=ITEMS">Import</Link>}{can(u, "inventory", "create") && <ItemButton label="+ Create Item" {...dlg} />}</PageHead>
      <Kpis cols={3} items={[{ k: "Items", v: all.length }, { k: "Stock value (purchase price)", v: inr(all.reduce((t, r) => t.plus(r.value), D(0))) }, { k: "Low stock", v: all.filter(low).length, color: "var(--red)", href: "/accounts/items?stock=Low+stock" }]} />
      <DataTable<R> sp={sp} rows={rows} total={filt.length} exportKey="stock-summary" ph="Search item, code, HSN…" rowClass={(r) => (low(r) ? "rr" : "")} filters={[{ name: "kind", label: "Type", options: ["PRODUCT", "SERVICE"] }, { name: "category", label: "Category", options: [...new Set(all.map((r) => r.category).filter(Boolean))] as string[] }, { name: "stock", label: "Stock", options: ["Low stock"] }]}
        cols={[{ h: "Item", r: (r) => <Link href={`/accounts/items/${r.id}`}><b>{r.name}</b></Link> }, { h: "Code", r: (r) => <span className="mono small">{r.code}</span> }, { h: "Category", r: (r) => r.category }, { h: "HSN", r: (r) => r.hsn }, { h: "GST", num: true, r: (r) => `${toNum(r.gstRate)}%` },
          { h: "Sales price", num: true, r: (r) => inr(r.salePrice) }, { h: "Purchase price", num: true, r: (r) => inr(r.purchasePrice) }, { h: "Stock", num: true, r: (r) => (r.kind === "SERVICE" ? "—" : <b>{toNum(r.stock)} {r.unit}</b>) }, { h: "Value", num: true, r: (r) => (r.kind === "SERVICE" ? "" : inr(r.value)) }, { h: "", r: (r) => (canEdit ? <ItemButton label="Edit" className="btn sm" {...dlg} id={r.id} init={itemInit(r)} /> : null) }]} />
    </>
  );
}
