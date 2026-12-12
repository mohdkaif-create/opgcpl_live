import Link from "next/link";
import { notFound } from "next/navigation";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertScheme } from "@/lib/scope";
import { fmtDateTime, inr } from "@/lib/money";
import { Badge, PageHead } from "@/components/ui";
import { ThermalBill } from "@/components/Thermal";

export default async function BillPrint({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const u = await pagePerm("billing");
  const b = await db.consumerBill.findUnique({ where: { id: (await params).id } });
  if (!b) notFound();
  assertScheme(u, b.schemeId);
  const [c, sch, rd, biz, receipts] = await Promise.all([
    db.consumer.findUniqueOrThrow({ where: { id: b.consumerId } }), db.scheme.findUniqueOrThrow({ where: { id: b.schemeId } }),
    b.readingId ? db.meterReading.findUnique({ where: { id: b.readingId } }) : null, db.setting.findUnique({ where: { key: "business" } }),
    db.paymentAllocation.findMany({ where: { consumerBillId: b.id }, include: { payment: true } }),
  ]);
  const bz = (biz?.value ?? {}) as { name?: string; upi?: string };
  const isNew = (await searchParams).new;
  return (
    <>
      <div className="no-print">
        <PageHead title={`Bill ${b.billNo}`} sub={`${c.code} · ${c.name} · ${fmtDateTime(b.billDate)}`} crumbs={[["Dhandera Work"], ["Bill / Demand Register", "/dhandera/bills"]]}>
          <Link className="btn" href="/dhandera/reading">Next reading</Link>
          {can(u, "billing", "create") && !["PAID", "CANCELLED"].includes(b.status) && <Link className="btn" href={`/dhandera/collect?bill=${b.id}`}>Collect payment</Link>}
          <button className="btn p" data-print>🖨 Print</button>
        </PageHead>
        {isNew && <div className="note ok">Bill generated · {b.billNo} · {inr(b.total)} — print and hand over to the consumer.</div>}
        <div style={{ marginBottom: 10 }}><Badge s={b.status} />{b.cancelReason && <span className="small muted"> · {b.cancelReason}</span>}</div>
      </div>
      <ThermalBill b={b} company={bz.name ?? "O.P. Gupta Constructions Pvt Ltd"} scheme={sch.name.replace(/_/g, " ")} consumer={c} photoId={rd?.photoId} gps={rd?.gps} upi={bz.upi} />
      {receipts.length > 0 && <div className="card no-print" style={{ marginTop: 14, maxWidth: 520 }}><div className="ch"><h3>Receipts</h3></div><ul className="list">{receipts.map((r) => <li key={r.id}><Link href={`/dhandera/receipt/${r.paymentId}`}>{r.payment.number}</Link> · {r.payment.mode} · {inr(r.amount)}</li>)}</ul></div>}
    </>
  );
}
