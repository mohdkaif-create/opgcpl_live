import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes } from "@/lib/scope";
import { lookups } from "@/lib/masters";
import { Note, PageHead } from "@/components/ui";
import BillForm from "./BillForm";

export default async function NewDeptBill() {
  const u = await pagePerm("accounts", "create");
  const [parties, schemes, rules, L] = await Promise.all([
    db.party.findMany({ where: { type: "CUSTOMER", deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true, state: true } }),
    allowedSchemes(u),
    db.deductionRule.findMany({ where: { active: true } }),
    lookups("STATE", "BILL_CATEGORY", "DEDUCTION_HEAD"),
  ]);
  return (
    <>
      <PageHead title="New Department Bill" sub="Enter the work value — GST, the gross bill and every deduction are worked out for you" crumbs={[["Accounts", "/accounts"], ["Department Bills", "/accounts/dept-bills"]]} />
      {!rules.length && <Note>No deduction rules are set yet, so nothing is filled in automatically. Set them once under <b>Deduction rules</b> and every bill will carry them.</Note>}
      <BillForm
        parties={parties.map((p) => ({ id: p.id, name: p.name, state: p.state ?? "" }))}
        schemes={schemes.map((s) => ({ id: s.id, name: s.name }))}
        states={L.STATE} categories={L.BILL_CATEGORY} heads={L.DEDUCTION_HEAD}
        rules={rules.map((r) => ({ state: r.state, head: r.head, percent: Number(r.percent), base: r.base }))}
      />
    </>
  );
}
