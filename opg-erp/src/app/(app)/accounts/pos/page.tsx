import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { toNum } from "@/lib/money";
import { stockByGodown, stockMap } from "@/lib/stock";
import { PageHead } from "@/components/ui";
import Pos from "./Pos";

export default async function PosPage() {
  await pagePerm("accounts", "create");
  const [items, customers, banks, godowns, stock, byG, biz] = await Promise.all([db.item.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }), db.party.findMany({ where: { type: "CUSTOMER", deletedAt: null }, orderBy: { name: "asc" } }), db.bankAccount.findMany({ orderBy: { name: "asc" } }), db.godown.findMany({ orderBy: { name: "asc" } }), stockMap(db), stockByGodown(db), db.setting.findUnique({ where: { key: "business" } })]);
  const walk = customers.find((c) => /walk|cash/i.test(c.name));
  return (
    <>
      <PageHead title="POS Billing" sub="Counter sale · creates a paid sales invoice, reduces stock and posts to cash / bank" crumbs={[["Accounts"]]} />
      {!walk && <div className="note i small">Tip: add a customer named “Walk-in Customer” in Parties to use as the default for counter sales.</div>}
      <Pos items={items.map((i) => ({ id: i.id, name: i.name, unit: i.unit, price: toNum(i.salePrice), gst: toNum(i.gstRate), stock: toNum(stock.get(i.id) ?? 0), stockBy: Object.fromEntries(byG.filter((s) => s.itemId === i.id).map((s) => [s.godownId, toNum(s._sum.qty)])), kind: i.kind, category: i.category }))} customers={customers.map((c) => ({ id: c.id, name: c.name, state: c.state }))} banks={banks.map((b) => ({ id: b.id, name: b.name, type: b.type }))} godowns={godowns.map((g) => ({ id: g.id, name: g.name }))} bizState={((biz?.value ?? {}) as { state?: string }).state ?? "Uttar Pradesh"} defaultCustomer={walk?.id} />
    </>
  );
}
