import Link from "next/link";
import { notFound } from "next/navigation";
import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertScheme } from "@/lib/scope";
import { fmtDateTime, inWords, inr, toNum } from "@/lib/money";
import { PageHead } from "@/components/ui";
import { R } from "@/components/Thermal";

export default async function Receipt({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const u = await pagePerm("billing");
  const p = await db.payment.findUnique({ where: { id: (await params).id }, include: { allocations: true } });
  if (!p || !p.consumerId) notFound();
  const [c, bank, biz] = await Promise.all([db.consumer.findUniqueOrThrow({ where: { id: p.consumerId } }), db.bankAccount.findUnique({ where: { id: p.bankAccountId } }), db.setting.findUnique({ where: { key: "business" } })]);
  assertScheme(u, c.schemeId);
  const bills = await db.consumerBill.findMany({ where: { id: { in: p.allocations.map((a) => a.consumerBillId).filter(Boolean) as string[] } } });
  const bz = (biz?.value ?? {}) as { name?: string };
  return (
    <>
      <div className="no-print"><PageHead title={`Receipt ${p.number}`} sub={`${c.code} · ${c.name}`} crumbs={[["Dhandera Work"], ["Payment Collection", "/dhandera/collect"]]}><Link className="btn" href="/dhandera/collect">Next collection</Link><button className="btn p" data-print>🖨 Print</button></PageHead>
        {(await searchParams).new && <div className="note ok">Receipt posted · {inr(p.amount)} · consumer ledger and {bank?.name} updated.</div>}</div>
      <div className="thermal">
        <div style={{ textAlign: "center" }}><b>{(bz.name ?? "O.P. Gupta Constructions Pvt Ltd").toUpperCase()}</b><br />PAYMENT RECEIPT</div><hr />
        <R l="Receipt No" v={p.number} /><R l="Date / time" v={fmtDateTime(p.createdAt)} /><hr />
        <div>{c.name}</div><R l="Consumer" v={c.code} /><R l="Meter" v={c.meterNo ?? "—"} /><hr />
        {bills.map((b) => <R key={b.id} l={`Against ${b.billNo}`} v={toNum(p.allocations.find((a) => a.consumerBillId === b.id)?.amount ?? 0).toFixed(2)} />)}
        <R l="Head" v={p.paymentHead ?? "Water bill"} /><R l="Mode" v={p.mode} />{p.reference && <R l="Ref" v={p.reference} />}<hr />
        <div className="r" style={{ fontSize: 14 }}><b>AMOUNT</b><b>₹{toNum(p.amount).toFixed(2)}</b></div>
        <div style={{ fontSize: 10 }}>{inWords(toNum(p.amount))}</div><hr />
        <div style={{ textAlign: "center", fontSize: 10 }}>Collected by {u.email}<br />Thank you</div>
      </div>
    </>
  );
}
