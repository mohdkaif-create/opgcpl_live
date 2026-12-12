import Link from "next/link";
import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes } from "@/lib/scope";
import { Kpis, PageHead } from "@/components/ui";

export const dynamic = "force-dynamic";

/**
 * Who is still left to survey in a campaign. A consumer drops off this list the moment a survey
 * is saved against them, so the list only ever shows work still to do. A record that has been
 * superseded by an override does not count as done — the consumer comes back onto the list only
 * if the newer record is itself withdrawn.
 */
export default async function PendingSurvey({ searchParams }: { searchParams: Promise<{ c?: string; q?: string }> }) {
  const u = await pagePerm("survey");
  const { c, q } = await searchParams;
  const schemes = await allowedSchemes(u);
  const ids = schemes.map((s) => s.id);

  const campaigns = await db.surveyCampaign.findMany({
    where: { schemeId: { in: ids }, status: { in: ["SCHEDULED", "RUNNING"] } },
    orderBy: { startAt: "desc" }, take: 50,
  });
  const camp = campaigns.find((x) => x.id === c) ?? campaigns[0] ?? null;

  if (!camp) {
    return (
      <>
        <PageHead title="Pending Surveys" sub="Consumers in this campaign who have not been surveyed yet" crumbs={[["Survey"]]} />
        <div className="card cb muted">No campaign is running. First <Link href="/survey/campaigns">create a campaign</Link>.</div>
      </>
    );
  }

  // Everyone already surveyed in this campaign, counting only records that still stand.
  const done = await db.surveyRecord.findMany({
    where: { campaignId: camp.id, supersededById: null },
    select: { meterNo: true, consumerId: true },
  });
  const doneMeters = new Set(done.map((d) => d.meterNo).filter(Boolean) as string[]);
  const doneIds = new Set(done.map((d) => d.consumerId).filter(Boolean) as string[]);

  const all = await db.consumer.findMany({
    where: {
      schemeId: camp.schemeId,
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { meterNo: { contains: q } }, { address: { contains: q, mode: "insensitive" as const } }] } : {}),
    },
    select: { id: true, code: true, name: true, meterNo: true, address: true, zone: true, route: true, status: true },
    orderBy: [{ route: "asc" }, { code: "asc" }],
    take: 3000,
  });

  const pending = all.filter((x) => !doneIds.has(x.id) && !(x.meterNo && doneMeters.has(x.meterNo)));
  const total = all.length;

  return (
    <>
      <PageHead title="Pending Surveys" sub={`${camp.code} · ${camp.name} — a consumer drops off this list as soon as a survey is saved`} crumbs={[["Survey"]]}>
        <Link className="btn p" href="/survey/meter">Go to survey</Link>
      </PageHead>

      <form className="card cb" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div className="f" style={{ minWidth: 240 }}>
          <label>Campaign</label>
          <select className="select" name="c" defaultValue={camp.id}>
            {campaigns.map((x) => <option key={x.id} value={x.id}>{x.code} · {x.name}</option>)}
          </select>
        </div>
        <div className="f" style={{ minWidth: 240 }}>
          <label>Search</label>
          <input className="input" name="q" defaultValue={q ?? ""} placeholder="meter, name, address…" />
        </div>
        <button className="btn">Show</button>
      </form>

      <Kpis items={[
        { k: "Consumers", v: total },
        { k: "Surveyed", v: total - pending.length, color: "var(--green)" },
        { k: "Pending", v: pending.length, color: pending.length ? "var(--amber)" : "var(--green)" },
      ]} />

      <div className="card" style={{ marginTop: 14 }}>
        <div className="tw">
          <table className="t">
            <thead><tr><th>Code</th><th>Meter</th><th>Name</th><th>Address</th><th>Route</th><th>Zone</th><th>Status</th></tr></thead>
            <tbody>
              {pending.length === 0 && (
                <tr><td colSpan={7} style={{ color: "var(--green)", fontWeight: 600 }}>Nobody is left in this campaign — every consumer is surveyed.</td></tr>
              )}
              {pending.slice(0, 500).map((x) => (
                <tr key={x.id}>
                  <td><b>{x.code}</b></td>
                  <td className="mono">{x.meterNo ?? "—"}</td>
                  <td>{x.name}</td>
                  <td className="small">{x.address}</td>
                  <td className="small">{x.route ?? ""}</td>
                  <td className="small">{x.zone ?? ""}</td>
                  <td className="small">{x.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pending.length > 500 && <div className="cb small muted">Showing the first 500; {pending.length - 500} more — narrow it with the search.</div>}
      </div>
    </>
  );
}
