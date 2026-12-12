import { fmtDate, fmtDateTime, toNum } from "@/lib/money";
import type { ReactNode } from "react";

const n2 = (v: number) => v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const R = ({ l, v, b }: { l: ReactNode; v: ReactNode; b?: boolean }) => <div className="r">{b ? <><b>{l}</b><b>{v}</b></> : <><span>{l}</span><span>{v}</span></>}</div>;

type Bill = { billNo: string; demandNo: string; billDate: Date; prevReading: unknown; currReading: unknown; units: unknown; charges: unknown; arrears: unknown; total: unknown; paidAmount: unknown; dueDate: Date; tariffSnapshot: unknown; status: string; createdByEmail: string | null; mode: string };
export function ThermalBill({ b, company, scheme, consumer, photoId, gps, upi }: { b: Bill; company: string; scheme: string; consumer: { name: string; code: string; meterNo: string | null; address: string | null }; photoId?: string | null; gps?: string | null; upi?: string }) {
  const snap = (b.tariffSnapshot ?? {}) as { rows?: { label: string; amount: number }[]; confirmed?: boolean; version?: number };
  return (
    <div className="thermal">
      <div style={{ textAlign: "center" }}><b>{company.toUpperCase()}</b><br />{scheme}<br />WATER BILL / DEMAND</div><hr />
      {b.status === "CANCELLED" && <><div style={{ textAlign: "center" }}><b>*** CANCELLED ***</b></div><hr /></>}
      <R l="Bill No" v={b.billNo} /><R l="Demand No" v={b.demandNo} /><R l="Date / time" v={fmtDateTime(b.billDate)} /><hr />
      <div>{consumer.name}</div><R l="Consumer" v={consumer.code} /><R l="Meter" v={consumer.meterNo ?? "—"} />{consumer.address && <div style={{ fontSize: 11 }}>{consumer.address}</div>}<hr />
      <R l="Previous" v={toNum(b.prevReading as never)} /><R l="Current" v={toNum(b.currReading as never)} /><R l="Units" v={toNum(b.units as never)} b /><hr />
      {(snap.rows ?? []).map((r) => <R key={r.label} l={r.label.replace(" (placeholder)", "")} v={n2(r.amount)} />)}
      <R l="Arrears" v={n2(toNum(b.arrears as never))} /><hr />
      <div className="r" style={{ fontSize: 14 }}><b>NET PAYABLE</b><b>₹{n2(toNum(b.total as never))}</b></div>
      {toNum(b.paidAmount as never) > 0 && <R l="Paid" v={n2(toNum(b.paidAmount as never))} />}
      <R l="Due date" v={fmtDate(b.dueDate)} />{snap.confirmed === false && <div style={{ fontSize: 10, textAlign: "center" }}>Provisional tariff (v{snap.version}) — subject to confirmation</div>}<hr />
      {photoId ? <img src={`/api/files/${photoId}`} alt="Meter photo" style={{ width: "100%", maxHeight: 130, objectFit: "cover", border: "1px solid #ccc" }} /> : <div style={{ textAlign: "center", fontSize: 10 }}>[no meter photo]</div>}
      <div style={{ textAlign: "center", fontSize: 10, marginTop: 6 }}>{gps ? `GPS ${gps} · ` : ""}Read by {b.createdByEmail ?? "system"} · {b.mode.toLowerCase()}<br />Printed {fmtDateTime(new Date())}{upi ? <><br />Pay by cash / UPI {upi}</> : null}</div>
    </div>
  );
}
