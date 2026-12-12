import Link from "next/link";
import { pagePerm, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { poWithoutWorkOrder } from "@/server/work-orders";
import { PageHead, Badge } from "@/components/ui";
import { fmtDate, toNum } from "@/lib/money";
import WorkOrderForm from "./WorkOrderForm";

export const dynamic = "force-dynamic";

export default async function WorkOrders() {
  const u = await pagePerm("accounts");
  const [list, pos, parties, schemes] = await Promise.all([
    db.workOrder.findMany({ include: { party: { select: { name: true } }, scheme: { select: { name: true } }, document: { select: { number: true } } }, orderBy: { createdAt: "desc" }, take: 200 }),
    poWithoutWorkOrder(),
    db.party.findMany({ where: { type: "SUPPLIER" }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.scheme.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const partyName = new Map(parties.map((p) => [p.id, p.name]));

  return (
    <>
      <PageHead title="Work Orders" sub="Issued to the contractor once a purchase order is accepted · posts nothing to the ledger" crumbs={[["Accounts"]]} />

      {can(u, "accounts", "create") && (
        <WorkOrderForm
          pos={pos.map((p) => ({ id: p.id, label: `${p.number} · ${partyName.get(p.partyId) ?? "party"} · ₹${toNum(p.total).toLocaleString("en-IN")}`, schemeId: p.schemeId, partyId: p.partyId }))}
          parties={parties}
          schemes={schemes}
        />
      )}

      <div className="card" style={{ marginTop: 14 }}>
        <div className="tw">
          <table className="t">
            <thead><tr><th>WO No.</th><th>Date</th><th>Party</th><th>Scheme</th><th>From PO</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan={7} className="muted">No work orders yet.</td></tr>}
              {list.map((w) => (
                <tr key={w.id}>
                  <td><Link href={`/accounts/work-orders/${w.id}`}><b>{w.woNo}</b></Link></td>
                  <td>{fmtDate(w.date)}</td>
                  <td>{w.party.name}</td>
                  <td className="small">{w.scheme?.name?.replace(/_/g, " ") ?? "—"}</td>
                  <td className="small">{w.document?.number ?? "—"}</td>
                  <td><Badge s={w.status} /></td>
                  <td><Link className="btn sm" href={`/accounts/work-orders/${w.id}`}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
