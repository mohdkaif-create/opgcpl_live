import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { D, inr } from "@/lib/money";
import { maskPhone } from "@/lib/constants";
import { receivablePayable } from "@/server/acc-queries";
import { Kpis, PageHead } from "@/components/ui";
import { DataTable, listParams, type SP } from "@/components/table";
import { lookup } from "@/lib/masters";
import { PartyButton } from "@/components/mbb/DialogButtons";
import { partyInit } from "@/components/mbb/init";

export default async function Parties({ searchParams }: { searchParams: Promise<SP & { bal?: string }> }) {
  const u = await pagePerm("accounts");
  const sp = await searchParams; const p = listParams(sp);
  const rp = await receivablePayable();
  const all = await db.party.findMany({ where: { deletedAt: null, ...(p.f("type") ? { type: p.f("type") as never } : {}), ...(p.f("category") ? { category: p.f("category") } : {}), ...(p.q ? { OR: [{ name: { contains: p.q, mode: "insensitive" } }, { phone: { contains: p.q } }, { gstin: { contains: p.q, mode: "insensitive" } }] } : {}) }, orderBy: { name: "asc" } });
  const bal = (id: string) => rp.map.get(id) ?? D(0);
  const filt = all.filter((x) => (sp.bal === "collect" ? bal(x.id).greaterThan(0) : sp.bal === "pay" ? bal(x.id).lessThan(0) : true));
  const rows = filt.slice((p.page - 1) * p.size, p.page * p.size);
  const cats = [...new Set(all.map((x) => x.category).filter(Boolean))] as string[];
  const catOpts = [...new Set([...(await lookup("PARTY_CATEGORY")), ...cats])];
  const canEdit = can(u, "accounts", "edit");
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="Parties" sub="Customers and suppliers · balance = opening + all posted entries" crumbs={[["Accounts"]]}>{can(u, "accounts", "import") && <Link className="btn" href="/admin/upload?kind=PARTIES">Import</Link>}{can(u, "accounts", "create") && <PartyButton label="+ Create Party" categories={catOpts} type={p.f("type") || "CUSTOMER"} />}</PageHead>
      <Kpis cols={3} items={[{ k: "All parties", v: all.length, href: "/accounts/parties" }, { k: "To collect", v: inr(rp.recv), color: "var(--green)", href: "/accounts/parties?bal=collect" }, { k: "To pay", v: inr(rp.pay), color: "var(--red)", href: "/accounts/parties?bal=pay" }]} />
      <DataTable<R> sp={sp} rows={rows} total={filt.length} exportKey="r-parties" ph="Search name, mobile, GSTIN…" filters={[{ name: "type", label: "Type", options: ["CUSTOMER", "SUPPLIER"] }, { name: "category", label: "Category", options: cats }]}
        cols={[{ h: "Party name", r: (r) => <Link href={`/accounts/parties/${r.id}`}><b>{r.name}</b></Link> }, { h: "Type", r: (r) => r.type.toLowerCase() }, { h: "Category", r: (r) => r.category }, { h: "Mobile", r: (r) => maskPhone(r.phone, u.viewPersonal) }, { h: "GSTIN", r: (r) => <span className="mono small">{r.gstin}</span> }, { h: "State", r: (r) => r.state },
          { h: "Balance", num: true, r: (r) => { const b = bal(r.id); return b.isZero() ? <span className="muted">₹0</span> : <b style={{ color: b.greaterThan(0) ? "var(--green)" : "var(--red)" }}>{inr(b.abs())} <span className="small">{b.greaterThan(0) ? "to collect" : "to pay"}</span></b>; } },
          { h: "", r: (r) => (canEdit ? <PartyButton label="Edit" className="btn sm" categories={catOpts} id={r.id} init={partyInit(r)} /> : null) }]} />
    </>
  );
}
