import Link from "next/link";
import { pagePerm } from "@/lib/auth";
import { PageHead } from "@/components/ui";

const L: [string, [string, string][]][] = [
  ["Accounts", [["Trial balance, P&L, balance sheet, GST, aging, stock…", "/accounts/reports"], ["Expenses", "/accounts/expenses"], ["Cash & bank", "/accounts/cash-bank"]]],
  ["Measurement", [["MB register", "/measurement/mb"], ["Abstract of measurement", "/measurement/abstract"], ["Audit MB", "/utilities/audit-mb"], ["RA bills", "/utilities/contractor-billing"]]],
  ["Dhandera / billing", [["Consumers & bills", "/dhandera/bills"], ["Complaints", "/dhandera/complaints"], ["Collections", "/dhandera/collect"], ["Timeline", "/dhandera/timeline"]]],
  ["Survey & HSC", [["Survey records", "/survey/records"], ["HSC applications", "/hsc/applications"]]],
  ["Control", [["Audit log", "/admin/logs"], ["Daily progress reports", "/r/dpr"], ["Gantt", "/utilities/gantt"]]],
];
export default async function Reports() {
  await pagePerm("reports");
  return (
    <>
      <PageHead title="ERP Reports" sub="Entry points to every report. Lists carry Excel export where your role allows it." crumbs={[["Operations"]]} />
      <div className="grid g3">{L.map(([t, items]) => <div className="card" key={t}><div className="ch"><h3>{t}</h3></div><div className="cb">{items.map(([n, h]) => <div key={h} style={{ padding: "4px 0" }}><Link href={h}>{n}</Link></div>)}</div></div>)}</div>
    </>
  );
}
