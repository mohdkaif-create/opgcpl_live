import Link from "next/link";
import { pagePerm } from "@/lib/auth";
import { PageHead } from "@/components/ui";
import { REPORTS } from "@/server/reports";

export default async function Reports() {
  await pagePerm("reports"); await pagePerm("accounts"); // money reports need accounts access too
  const groups = [...new Set(Object.values(REPORTS).map((r) => r.group))];
  return (
    <>
      <PageHead title="Reports" sub="All reports are computed live from posted vouchers, documents and stock movements · export to Excel" crumbs={[["Accounts"]]} />
      {groups.map((g) => <div key={g} style={{ marginBottom: 16 }}><h4 style={{ margin: "0 0 8px" }}>{g}</h4><div className="grid g4">{Object.entries(REPORTS).filter(([, r]) => r.group === g).map(([k, r]) => <Link key={k} href={`/accounts/reports/${k}`} className="card cb" style={{ color: "inherit" }}><b>{r.title}</b><div className="small muted" style={{ marginTop: 4 }}>{r.desc}</div></Link>)}</div></div>)}
    </>
  );
}
