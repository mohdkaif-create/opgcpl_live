import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { schemeWhere } from "@/lib/scope";
import { inr, toNum } from "@/lib/money";
import { partyBalances, accountBalance } from "@/lib/posting";
import { Badge, BarChart, Kpis, PageHead } from "@/components/ui";
import { ICONS } from "@/components/icons";

export default async function Home() {
  const u = await requireUser();
  const sw = await schemeWhere(u);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const [notice, mbApproved, mbPending, hscTotal, hscPending, surveyCount, openComplaints, billsToday, banks] = await Promise.all([
    db.notice.findFirst({ where: { status: "PUBLISHED", banner: true, toDate: { gte: today } }, orderBy: { createdAt: "desc" } }),
    db.measurementEntry.count({ where: { ...sw, status: "APPROVED", deletedAt: null } }),
    db.measurementEntry.count({ where: { ...sw, status: "SUBMITTED", deletedAt: null } }),
    db.hscInstallation.count({ where: sw }), db.hscInstallation.count({ where: { ...sw, status: "PENDING" } }),
    db.surveyRecord.count({ where: sw }),
    db.complaint.count({ where: { ...sw, status: { in: ["OPEN", "ASSIGNED", "IN_PROGRESS", "ESCALATED"] } } }),
    db.consumerBill.count({ where: { ...sw, billDate: { gte: today } } }),
    db.bankAccount.findMany(),
  ]);
  const bal = await partyBalances(db);
  let collect = 0, pay = 0; for (const v of bal.values()) { const n = toNum(v); if (n > 0) collect += n; else pay -= n; }
  let cash = 0; for (const b of banks) cash += toNum(await accountBalance(db, b.ledgerAccountId));

  const months: { label: string; start: Date; end: Date }[] = [];
  for (let i = 5; i >= 0; i--) { const s = new Date(today.getFullYear(), today.getMonth() - i, 1); months.push({ label: s.toLocaleString("en", { month: "short" }), start: s, end: new Date(s.getFullYear(), s.getMonth() + 1, 1) }); }
  const billed: number[] = [], collected: number[] = [];
  for (const m of months) {
    const s = await db.document.aggregate({ where: { type: "SALE", status: { not: "CANCELLED" }, date: { gte: m.start, lt: m.end } }, _sum: { total: true } });
    const w = await db.consumerBill.aggregate({ where: { status: { not: "CANCELLED" }, billDate: { gte: m.start, lt: m.end } }, _sum: { total: true } });
    const p = await db.payment.aggregate({ where: { direction: "IN", date: { gte: m.start, lt: m.end } }, _sum: { amount: true } });
    billed.push(+((toNum(s._sum.total) + toNum(w._sum.total)) / 1e5).toFixed(2)); collected.push(+(toNum(p._sum.amount) / 1e5).toFixed(2));
  }
  const tasks = [
    ...(await db.measurementEntry.findMany({ where: { ...sw, status: "SUBMITTED", deletedAt: null }, take: 3, orderBy: { createdAt: "desc" }, include: { boqItem: true } })).map((m) => ({ mod: "measurement" as const, t: `MB #${m.mbNo} — ${m.boqItem.srNo} · ${m.pipeId} ${m.startNode ?? ""}→${m.stopNode ?? ""}`, s: "SUBMITTED", h: "/measurement/mb?status=SUBMITTED" })),
    ...(await db.hscInstallation.findMany({ where: { ...sw, status: "PENDING" }, take: 2, orderBy: { createdAt: "desc" } })).map((h) => ({ mod: "hsc" as const, t: `${h.hscCode} installation — ${h.consumerName}`, s: "PENDING", h: "/hsc/installed?status=PENDING" })),
    ...(await db.complaint.findMany({ where: { ...sw, status: { in: ["OPEN", "ESCALATED"] } }, take: 2, orderBy: { createdAt: "desc" } })).map((c) => ({ mod: "dhandera" as const, t: `${c.complaintNo} — ${c.type}`, s: c.status, h: `/dhandera/complaints/${c.id}` })),
  ].filter((t) => can(u, t.mod, "view"));
  const mods = [
    ["Measurement", "ruler", "MB entry, fittings, HSC application & installation, data view", can(u, "measurement", "create") ? "/measurement/add" : "/measurement/mb", `${mbApproved + mbPending} MB rows · ${hscTotal} HSC`, "measurement"],
    ["Survey", "clipboard", "Meter & area survey, campaigns, DDRA survey records", "/survey/records", `${surveyCount} survey records`, "survey"],
    ["Dhandera Work", "network", "Complaint register, live reading → instant bill, collections", can(u, "billing", "create") ? "/dhandera/reading" : "/dhandera/complaints", `${openComplaints} open complaints`, "dhandera"],
    ["Accounts", "wallet", "Invoices, parties, inventory, GST, cash & bank, reports", "/accounts", `${inr(collect)} to collect`, "accounts"],
    ["Admin Control Panel", "shield", "Users, access, schemes, masters, notices, job applications", "/admin/users", "Roles & permissions", "admin"],
    ["Utilities / Control", "wrench", "Audit MB, Gantt, contractor billing, staff, SSL, backup", "/utilities/audit-mb", "Data checks & backups", "utilities"],
  ] as const;
  return (
    <>
      {notice && <div className="banner"><b>📢 {notice.title}</b><span className="small" style={{ opacity: 0.85 }}>{notice.message}</span></div>}
      <PageHead title="Welcome to OPG Working Panel" sub={`Signed in as ${u.name} (${u.role}). Only modules you are authorised for are shown.`} />
      <div className="grid g3" style={{ marginBottom: 14 }}>
        {mods.filter((m) => can(u, m[5], "view")).map((m) => { const Icon = ICONS[m[1]]; return (
          <Link key={m[0]} href={m[3]} className="card modcard" style={{ color: "inherit" }}><div className="mi"><Icon size={20} /></div><h4>{m[0]}</h4><p>{m[2]}</p><div className="small" style={{ marginTop: 8, color: "var(--blue)" }}>{m[4]}</div></Link>
        ); })}
      </div>
      <Kpis items={[
        ...(can(u, "measurement", "view") ? [{ k: "MB rows (approved)", v: mbApproved, s: `${mbPending} awaiting approval`, href: "/measurement/mb" }] : []),
        ...(can(u, "hsc", "view") ? [{ k: "HSC installed", v: hscTotal, s: `${hscPending} pending verification`, href: "/hsc/installed" }] : []),
        ...(can(u, "dhandera", "view") ? [{ k: "Open complaints", v: openComplaints, s: "Dhandera complaint register", href: "/dhandera/complaints" }] : []),
        ...(can(u, "billing", "view") ? [{ k: "Bills today (Dhandera)", v: billsToday, s: "instant + scheduled", href: "/dhandera/bills" }] : []),
        ...(can(u, "survey", "view") ? [{ k: "Survey records", v: surveyCount, href: "/survey/records" }] : []),
        ...(can(u, "accounts", "view") ? [
          { k: "To collect", v: <span style={{ color: "var(--green)" }}>{inr(collect)}</span>, s: "receivables", href: "/accounts/parties" },
          { k: "To pay", v: <span style={{ color: "var(--red)" }}>{inr(pay)}</span>, s: "payables", href: "/accounts/parties" },
          { k: "Cash + bank", v: inr(cash), s: `${banks.length} accounts`, href: "/accounts/cash-bank" },
        ] : []),
      ]} />
      <div className="grid g21">
        <div className="card"><div className="ch"><h3>Billed vs collected (₹ lakh)</h3><div className="grow" /><div className="legend"><span><i style={{ background: "#bfdbfe" }} />Billed</span><span><i style={{ background: "#1d4ed8" }} />Collected</span></div></div><div className="cb"><BarChart labels={months.map((m) => m.label)} series={[billed, collected]} colors={["#bfdbfe", "#1d4ed8"]} /></div></div>
        <div className="card"><div className="ch"><h3>Pending tasks</h3><div className="grow" />{can(u, "operations", "view") && <Link className="small" href="/operations/approvals">View all</Link>}</div>
          <ul className="list">{tasks.length ? tasks.map((t, i) => <li key={i}><div className="grow"><Link href={t.h}>{t.t}</Link></div><Badge s={t.s} /></li>) : <li className="muted">Nothing pending</li>}</ul></div>
      </div>
    </>
  );
}
