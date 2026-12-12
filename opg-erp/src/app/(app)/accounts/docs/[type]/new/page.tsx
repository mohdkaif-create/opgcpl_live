import { notFound } from "next/navigation";
import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { toNum } from "@/lib/money";
import { partyBalances } from "@/lib/posting";
import { stockByGodown, stockMap } from "@/lib/stock";
import { allowedSchemes } from "@/lib/scope";
import { DOC_META, DOC_SLUG, poBilling } from "@/server/documents";
import { PageHead } from "@/components/ui";
import DocEditor from "../../DocEditor";
import { lookups } from "@/lib/masters";

export default async function NewDoc({ params, searchParams }: { params: Promise<{ type: string }>; searchParams: Promise<{ party?: string; from?: string }> }) {
  const u = await pagePerm("accounts", "create");
  const type = DOC_SLUG[(await params).type]; if (!type) notFound();
  const meta = DOC_META[type]; const sp = await searchParams;
  const [parties, items, godowns, schemes, banks, biz, stock, bal, byG, from] = await Promise.all([
    db.party.findMany({ where: { type: meta.partyType, deletedAt: null }, orderBy: { name: "asc" } }), db.item.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
    db.godown.findMany({ orderBy: { name: "asc" } }), allowedSchemes(u), db.bankAccount.findMany({ orderBy: { name: "asc" } }), db.setting.findUnique({ where: { key: "business" } }), stockMap(db), partyBalances(db), stockByGodown(db),
    sp.from ? db.document.findUnique({ where: { id: sp.from }, include: { lines: { orderBy: { position: "asc" } } } }) : null,
  ]);
  const bz = (biz?.value ?? {}) as { state?: string; terms?: string };
  // A purchase order is billed delivery by delivery: pre-fill only what is still unbilled and number the bill RA 1, RA 2 …
  const po = from && from.type === "PURCHASE_ORDER" && type === "PURCHASE" ? await poBilling(db, from.id) : null;
  if (po && !po.open) return (<><PageHead title="Nothing left to bill" sub={`Every line on ${from!.number} has been billed in full.`} crumbs={[["Accounts"], [meta.plural, `/accounts/docs/${(await params).type}`]]} /></>);
  const raNo = po ? po.bills.length + 1 : 0;
  const lk = await lookups("PARTY_CATEGORY", "ITEM_CATEGORY", "UNIT");
  const init = from ? { partyId: from.partyId, schemeId: from.schemeId, godownId: from.godownId, notes: from.notes, reference: po ? `${from.number} · RA ${raNo}` : from.number, convertedFromId: DOC_META[from.type].convertTo === type && !['CONVERTED', 'CANCELLED'].includes(from.status) ? from.id : undefined, charges: toNum(from.charges), discount: toNum(from.discountTotal), lines: from.lines.filter((l) => !po || po.lines.find((x) => x.itemId === l.itemId)!.balance.greaterThan(0)).map((l) => ({ itemId: l.itemId, qty: po ? toNum(po.lines.find((x) => x.itemId === l.itemId)!.balance) : toNum(l.qty), rate: toNum(l.rate), discountPct: toNum(l.discountPct), taxRate: toNum(l.taxRate), details: l.details })) } : { partyId: sp.party };
  return (
    <>
      {from && <PageHead title={`Create ${meta.title}`} sub={po ? `RA ${raNo} against purchase order ${from!.number} — the unbilled balance is filled in; change each quantity to what this delivery brought` : from ? `Converted from ${DOC_META[from.type].title} ${from.number}` : meta.pays ? "Saving posts the entry to the ledger, updates stock and the party balance" : "Draft-type document — no ledger posting"} crumbs={[["Accounts"], [meta.plural, `/accounts/docs/${(await params).type}`]]}  />}
      <DocEditor type={type} title={meta.title.split(" (")[0]} sale={meta.partyType === "CUSTOMER"} pays={meta.pays} stockOut={meta.stock < 0}
        parties={parties.map((x) => ({ id: x.id, name: x.name, state: x.state, gstin: x.gstin, creditDays: x.creditDays, balance: toNum(bal.get(x.id) ?? 0), phone: x.phone, billingAddress: x.billingAddress }))}
        partyCats={lk.PARTY_CATEGORY} itemCats={lk.ITEM_CATEGORY} units={[...new Set([...lk.UNIT, ...items.map((i) => i.unit)])]}
        items={items.map((i) => ({ id: i.id, name: i.name, unit: i.unit, hsn: i.hsn, gst: toNum(i.gstRate), sale: toNum(i.salePrice), purchase: toNum(i.purchasePrice), stock: toNum(stock.get(i.id) ?? 0), stockBy: Object.fromEntries(byG.filter((s) => s.itemId === i.id).map((s) => [s.godownId, toNum(s._sum.qty)])), kind: i.kind }))}
        godowns={godowns.map((g) => ({ id: g.id, name: g.name }))} schemes={schemes.map((s) => ({ id: s.id, name: s.name }))} banks={banks.map((b) => ({ id: b.id, name: b.name, type: b.type }))} bizState={bz.state ?? "Uttar Pradesh"} terms={meta.partyType === "CUSTOMER" ? bz.terms ?? "" : ""} init={init} />
    </>
  );
}
