import Link from "next/link";
import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, toNum } from "@/lib/money";
import { Badge, PageHead } from "@/components/ui";
import { setWorkOrderStatusAction } from "../../actions";

export const dynamic = "force-dynamic";

export default async function WorkOrderView({ params }: { params: Promise<{ id: string }> }) {
  const u = await pagePerm("accounts");
  const w = await db.workOrder.findUnique({
    where: { id: (await params).id },
    include: { party: true, scheme: true, document: { include: { lines: { orderBy: { position: "asc" } } } } },
  });
  if (!w) notFound();
  const bizRow = await db.setting.findUnique({ where: { key: "business" } });
  const bz = (bizRow?.value ?? {}) as Record<string, string>;
  const n2 = (v: unknown) => toNum(v as never).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <>
      <div className="no-print">
        <PageHead title={`Work Order ${w.woNo}`} sub={`${w.party.name} · ${fmtDate(w.date)}`} crumbs={[["Accounts"], ["Work Orders", "/accounts/work-orders"]]}>
          {can(u, "accounts", "create") && w.status !== "CANCELLED" && (
            <>
              {["IN_PROGRESS", "COMPLETED", "CANCELLED"].filter((s) => s !== w.status).map((s) => (
                <form key={s} action={setWorkOrderStatusAction} style={{ display: "inline" }}>
                  <input type="hidden" name="id" value={w.id} /><input type="hidden" name="status" value={s} />
                  <button className={`btn${s === "CANCELLED" ? " d" : ""}`}>{s === "IN_PROGRESS" ? "Mark in progress" : s === "COMPLETED" ? "Mark complete" : "Cancel"}</button>
                </form>
              ))}
            </>
          )}
          <button className="btn p" data-print>🖨 Print / PDF</button>
        </PageHead>
      </div>

      <div className="a4">
        <div className="a4h">
          <div>
            <h2 style={{ margin: 0 }}>{bz.name ?? "O.P. Gupta Constructions Pvt. Ltd."}</h2>
            <div className="small">{bz.address}</div>
            <div className="small">GSTIN {bz.gstin} · PAN {bz.pan} · {bz.phone}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: "var(--blue)" }}>WORK ORDER</div>
            <div className="small">No. <b>{w.woNo}</b></div>
            <div className="small">Date {fmtDate(w.date)}</div>
            {w.document && <div className="small">PO {w.document.number}</div>}
          </div>
        </div>

        <div className="grid g2" style={{ gap: 16, marginTop: 14 }}>
          <div>
            <div className="small muted">TO</div>
            <b>{w.party.name}</b>
            <div className="small">{w.party.billingAddress}</div>
            <div className="small">{w.party.phone}{w.party.gstin ? ` · GSTIN ${w.party.gstin}` : ""}</div>
          </div>
          <div>
            <div className="small muted">WORK</div>
            <div className="small">Scheme: {w.scheme?.name?.replace(/_/g, " ") ?? "—"}</div>
            <div className="small">Start: {w.startDate ? fmtDate(w.startDate) : "—"} · Finish by: {w.endDate ? fmtDate(w.endDate) : "—"}</div>
            <div className="small">Status: <Badge s={w.status} /></div>
          </div>
        </div>

        {w.document && w.document.lines.length > 0 && (
          <div className="tw" style={{ marginTop: 14 }}>
            <table className="t">
              <thead><tr><th>#</th><th>Item</th><th className="num">Qty</th><th>Unit</th><th className="num">Rate</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {w.document.lines.map((l, i) => (
                  <tr key={l.id}><td>{i + 1}</td><td>{l.description}{l.details ? <div className="small muted" style={{ whiteSpace: "pre-wrap" }}>{l.details}</div> : null}</td><td className="num">{n2(l.qty)}</td><td className="small">{l.unit}</td><td className="num">{n2(l.rate)}</td><td className="num">{n2(l.amount)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {w.scope && <div style={{ marginTop: 14 }}><div className="small muted">SCOPE OF WORK</div><div style={{ whiteSpace: "pre-wrap" }}>{w.scope}</div></div>}
        {w.terms && <div style={{ marginTop: 12 }}><div className="small muted">TERMS</div><div className="small" style={{ whiteSpace: "pre-wrap" }}>{w.terms}</div></div>}

        <div className="small" style={{ display: "flex", justifyContent: "space-between", marginTop: 48 }}>
          <span>Contractor&apos;s signature</span><span>For {bz.name ?? "O.P. Gupta Constructions"}<br /><br />Authorised Signatory</span>
        </div>
      </div>

      <div className="no-print" style={{ marginTop: 12 }}>
        <Link className="btn" href="/accounts/work-orders">← All work orders</Link>
        {w.schemeId && w.status !== "CANCELLED" && <> <Link className="btn p" href={`/measurement/add?scheme=${w.schemeId}${w.documentId ? `&po=${w.documentId}` : ""}&contractor=${encodeURIComponent(w.party.name)}`}>Start measurement</Link></>}
        {w.document && <> <Link className="btn" href={`/accounts/docs/view/${w.document.id}`}>View purchase order</Link></>}
      </div>
    </>
  );
}
