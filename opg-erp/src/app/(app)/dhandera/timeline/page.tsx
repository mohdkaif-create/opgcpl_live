import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/money";
import { tariffOrNull } from "@/server/billing";
import { Badge, PageHead } from "@/components/ui";
import NoTariff from "@/components/NoTariff";
import { ConfirmButton } from "@/components/ConfirmButton";
import { manualRun } from "../actions";

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export default async function Timeline() {
  const u = await pagePerm("billing");
  const t = await tariffOrNull(db);
  if (!t) return <NoTariff perm={u} />;
  const [runs, pending, exceptions] = await Promise.all([db.billingRun.findMany({ orderBy: { createdAt: "desc" }, take: 50 }), db.meterReading.count({ where: { status: "VALID" } }), db.meterReading.count({ where: { status: "EXCEPTION" } })]);
  const W = 760, a = mins(t.readingStart), b = mins(t.readingEnd), g = mins(t.generateAt);
  const lo = Math.min(a, g) - 60 - (Math.min(a, g) % 60), hi = Math.max(b, g) + 60 + (60 - (Math.max(b, g) % 60)) % 60;
  const X = (m: number) => 40 + ((m - lo) / (hi - lo)) * (W - 80);
  const now = new Date(); const nm = mins(now.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }));
  const hours = Array.from({ length: (hi - lo) / 60 + 1 }, (_, i) => lo + i * 60);
  return (
    <>
      <PageHead title="Billing Timeline" sub="Bills are generated on a timeline — scheduled runs, instant field bills and manual runs" crumbs={[["Dhandera Work"]]}>
        <Link className="btn" href="/dhandera/tariff">Settings</Link>
        {can(u, "billing", "approve") && <ConfirmButton className="btn p" action={manualRun} label={`Run billing now (${pending})`} confirm={`Generate bills for ${pending} valid unbilled reading(s)? ${exceptions} exception(s) are skipped. Re-running is safe — one active bill per reading.`} />}
      </PageHead>
      <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Today&apos;s timeline</h3><div className="grow" /><Badge s={t.instantBilling ? "LIVE" : "SCHEDULED"} /></div><div className="cb">
        <svg viewBox={`0 0 ${W} 150`} width="100%"><line x1="40" x2={W - 40} y1="80" y2="80" stroke="#cbd5e1" strokeWidth="2" />
          {hours.map((h) => <g key={h}><line x1={X(h)} x2={X(h)} y1="74" y2="86" stroke="#94a3b8" /><text x={X(h)} y="104" fontSize="11" textAnchor="middle" fill="#64748b">{String(h / 60).padStart(2, "0")}:00</text></g>)}
          <rect x={X(a)} y="66" width={X(b) - X(a)} height="28" rx="6" fill="#dbe6fe" stroke="#1d4ed8" /><text x={(X(a) + X(b)) / 2} y="58" fontSize="12" textAnchor="middle" fill="#1d4ed8" fontWeight="600">Reading window {t.readingStart}–{t.readingEnd}</text>
          <path d={`M${X(g)} 66 l8 14 -8 14 -8 -14z`} fill="#6d28d9" /><text x={X(g)} y="128" fontSize="12" textAnchor="middle" fill="#6d28d9" fontWeight="600">Bill run {t.generateAt}</text>
          {nm >= lo && nm <= hi && <><line x1={X(nm)} x2={X(nm)} y1="40" y2="120" stroke="#b91c1c" strokeDasharray="4 3" /><text x={X(nm) + 4} y="38" fontSize="11" fill="#b91c1c">now</text></>}
        </svg>
      </div></div>
      <div className="grid g3" style={{ marginBottom: 14 }}>
        <div className="card cb"><b>Daily cycle — live billing schemes</b><div className="small muted" style={{ margin: "4px 0 8px" }}>Every day · window {t.readingStart}–{t.readingEnd} · run {t.generateAt}</div><Badge s="ACTIVE" /></div>
        <div className="card cb"><b>Instant field billing</b><div className="small muted" style={{ margin: "4px 0 8px" }}>Bill printed immediately after reading{t.photoRequired ? " + photo" : ""}</div><Badge s={t.instantBilling ? "ACTIVE" : "INACTIVE"} /></div>
        <div className="card cb"><b>Queue</b><div className="small muted" style={{ margin: "4px 0 8px" }}>{pending} valid unbilled reading(s) · {exceptions} exception(s) awaiting review</div><Link href="/dhandera/view?tab=read&status=EXCEPTION" className="small">Review exceptions →</Link></div>
      </div>
      <div className="note i small">Scheduled run: call <span className="mono">POST /api/cron/billing</span> with header <span className="mono">x-cron-secret</span> at {t.generateAt} IST from the server scheduler (cron / systemd timer). See DEPLOYMENT_GUIDE.</div>
      <div className="card"><div className="ch"><h3>Run history</h3></div><div className="tw"><table className="t"><thead><tr><th>Run</th><th>Time</th><th>Type</th><th className="num">Readings</th><th className="num">Bills</th><th className="num">Exceptions</th><th>By</th><th>Status</th></tr></thead><tbody>
        {runs.length ? runs.map((r) => <tr key={r.id}><td><b>{r.runNo}</b></td><td>{fmtDateTime(r.createdAt)}</td><td>{r.type}</td><td className="num">{r.readings}</td><td className="num">{r.bills}</td><td className="num">{r.exceptions}</td><td>{r.byEmail}</td><td><Badge s={r.status} /></td></tr>) : <tr><td colSpan={8} className="muted">No runs yet.</td></tr>}
      </tbody></table></div></div>
    </>
  );
}
