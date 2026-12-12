import Link from "next/link";
import { redirect } from "next/navigation";
import { pagePerm } from "@/lib/auth";
import LocationPing from "@/components/LocationPing";
import { trackingPolicy } from "@/lib/tracking";
import { db } from "@/lib/db";
import { allowedSchemes } from "@/lib/scope";
import { fmtDate, fmtDateTime, inr, toNum } from "@/lib/money";
import { consumerOutstanding } from "@/lib/posting";
import { tariffInput, tariffOrNull } from "@/server/billing";
import { lookup } from "@/lib/masters";
import { Badge, KV, PageHead } from "@/components/ui";
import NoTariff from "@/components/NoTariff";
import ReadingForm from "./ReadingForm";

export default async function LiveReading({ searchParams }: { searchParams: Promise<{ q?: string; c?: string }> }) {
  const u = await pagePerm("billing", "create");
  const sp = await searchParams;
  const live = (await allowedSchemes(u)).filter((s) => s.liveBilling && s.status === "ACTIVE").map((s) => s.id);
  const t = await tariffOrNull(db);
  const exceptionCodes = await lookup("READING_EXCEPTION");
  const track = await trackingPolicy();
  if (!t) return <>{track.enabled && <LocationPing everyMinutes={track.everyMinutes} source="READING" />}<NoTariff perm={u} /></>;
  const q = sp.q?.trim();
  const [list, sel, latest, exceptions] = await Promise.all([
    db.consumer.findMany({ where: { schemeId: { in: live }, ...(q ? { OR: [{ code: { contains: q, mode: "insensitive" } }, { meterNo: { contains: q } }, { name: { contains: q, mode: "insensitive" } }] } : {}) }, orderBy: [{ route: "asc" }, { code: "asc" }], take: 30 }),
    sp.c ? db.consumer.findFirst({ where: { id: sp.c, schemeId: { in: live } } }) : null,
    db.consumerBill.findMany({ where: { schemeId: { in: live } }, orderBy: { createdAt: "desc" }, take: 12, include: { consumer: { select: { name: true, meterNo: true } } } }),
    db.meterReading.count({ where: { status: "EXCEPTION", createdAt: { gte: new Date(Date.now() - 864e5) } } }),
  ]);
  const arrears = sel ? toNum(await consumerOutstanding(db, sel.id)) : 0;
  if (q && !sel && list.length === 1) redirect(`/dhandera/reading?c=${list[0].id}&q=${encodeURIComponent(q)}`);
  const now = new Date(); const hm = now.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
  const open = hm >= t.readingStart && hm <= t.readingEnd;
  return (
    <>
      {track.enabled && <LocationPing everyMinutes={track.everyMinutes} source="READING" />}
      <PageHead title="Live Reading & Instant Bill" sub="Photo → last − current = bill → print with time · Dhandera live billing" crumbs={[["Dhandera Work"]]}><Link className="btn" href="/dhandera/timeline">Billing timeline</Link></PageHead>
      <div className={`note ${open ? "ok" : "i"}`} style={{ marginBottom: 14 }}>Reading window today <b>{t.readingStart}–{t.readingEnd}</b> ({open ? "open now" : `now ${hm}`}), scheduled bill run at <b>{t.generateAt}</b>. Instant field billing is <b>{t.instantBilling ? "ON" : "OFF"}</b> — {t.instantBilling ? "the bill is generated and printed immediately after the reading." : "readings queue for the scheduled run."} {!t.confirmed && <b>Tariff pending client confirmation — amounts use placeholder rates.</b>} {exceptions > 0 && <> · <b>{exceptions}</b> exception(s) in the last 24 h.</>}{track.enabled && <> · <b>Your location is shared with the office</b> while this page is open.</>}</div>
      <div className="grid g3">
        <div className="card"><div className="ch"><h3>1 · Find consumer</h3></div><div className="cb">
          <form style={{ display: "flex", gap: 8 }}><input className="input" style={{ flex: 1 }} name="q" defaultValue={q} placeholder="Last 4 digits of meter no., consumer code or name" autoFocus /><button className="btn p">Find details</button></form>
          <div className="small muted" style={{ marginTop: 6 }}>Type the last 4 digits of the meter number — if only one meter matches, its details open straight away.</div>
          <ul className="list" style={{ maxHeight: 340, overflow: "auto", margin: "10px -16px -16px" }}>{list.map((x) => <li key={x.id} style={x.id === sel?.id ? { background: "var(--blue-50)" } : undefined}><Link href={`/dhandera/reading?c=${x.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className="grow" style={{ color: "inherit" }}><b>{x.name}</b><div className="small muted">{x.code} · {x.meterNo} · {x.route}</div></Link><Badge s={x.status} /></li>)}{!list.length && <li className="muted">No consumers found.</li>}</ul>
        </div></div>
        <div className="card"><div className="ch"><h3>2 · Photo &amp; reading</h3></div><div className="cb">
          {sel ? <>
            <KV items={[["Consumer", <b key="n">{sel.name}</b>], ["Code", sel.code], ["Meter", <span key="m" className="mono">{sel.meterNo}</span>], ["Category", sel.category], ["Last reading", <span key="l"><b>{toNum(sel.lastReading)}</b> <span className="small muted">{fmtDate(sel.lastReadingDate)}</span></span>], ["Outstanding", inr(arrears)]]} />
            {sel.status !== "ACTIVE" ? <div className="note er" style={{ marginTop: 12 }}>Consumer is {sel.status.toLowerCase().replace("_", " ")} — billing is blocked. Change status in Master Entity Status if needed.</div>
              : <div style={{ marginTop: 12 }}><ReadingForm key={sel.id} consumerId={sel.id} last={toNum(sel.lastReading)} arrears={arrears} tariff={tariffInput(t)} dueDays={t.dueDays} photoRequired={t.photoRequired} instant={t.instantBilling} exceptions={exceptionCodes} /></div>}
          </> : <p className="muted small">Select a consumer to take a reading.</p>}
        </div></div>
        <div className="card"><div className="ch"><h3>3 · Bill</h3></div><div className="cb small muted">The bill preview appears under the reading as you type. On generate, the bill is saved with reading, photo, GPS and time, posted to the consumer ledger and opened for thermal printing.</div></div>
      </div>
      <div className="card" style={{ marginTop: 14 }}><div className="ch"><h3>Latest bills</h3></div><div className="tw"><table className="t"><thead><tr><th>Bill no.</th><th>Time</th><th>Consumer</th><th>Meter</th><th className="num">Prev</th><th className="num">Curr</th><th className="num">Units</th><th className="num">Amount</th><th>Mode</th><th>Status</th><th></th></tr></thead><tbody>
        {latest.map((b) => <tr key={b.id}><td><b>{b.billNo}</b></td><td className="nw">{fmtDateTime(b.createdAt)}</td><td>{b.consumer.name}</td><td className="mono">{b.consumer.meterNo}</td><td className="num">{toNum(b.prevReading)}</td><td className="num">{toNum(b.currReading)}</td><td className="num">{toNum(b.units)}</td><td className="num">{inr(b.total)}</td><td>{b.mode}</td><td><Badge s={b.status} /></td><td><Link className="btn sm" href={`/dhandera/bills/${b.id}`}>🖨</Link></td></tr>)}
      </tbody></table></div></div>
    </>
  );
}
