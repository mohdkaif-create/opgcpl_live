import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/money";
import { trackingPolicy } from "@/lib/tracking";
import { Kpis, PageHead } from "@/components/ui";
import SiteMap from "@/components/SiteMap";

const MINS = (a: Date) => Math.round((Date.now() - a.getTime()) / 60000);

export default async function FieldStaff({ searchParams }: { searchParams: Promise<{ u?: string; day?: string }> }) {
  await pagePerm("tracking");
  const { u: who, day } = await searchParams;
  const policy = await trackingPolicy();

  const from = day ? new Date(day + "T00:00:00") : new Date(Date.now() - 12 * 3600e3);
  const to = day ? new Date(day + "T23:59:59") : new Date();

  const points = await db.fieldLocation.findMany({
    where: { at: { gte: from, lte: to }, ...(who ? { userId: who } : {}) },
    orderBy: { at: "desc" }, take: 2000,
  });

  const staff = new Map(
    (await db.user.findMany({
      where: { id: { in: [...new Set(points.map((x) => x.userId))] } },
      select: { id: true, name: true, email: true, role: { select: { name: true } } },
    })).map((x) => [x.id, x]),
  );
  const person = (id: string, email: string) => staff.get(id) ?? { name: email, email, role: null };

  // Latest position per person, plus the trail when one person is picked.
  const latest = new Map<string, (typeof points)[number]>();
  for (const p of points) if (!latest.has(p.userId)) latest.set(p.userId, p);
  const people = [...latest.values()].sort((a, b) => b.at.getTime() - a.at.getTime());
  const fresh = people.filter((p) => MINS(p.at) <= Math.max(15, policy.everyMinutes * 3));

  const colour = (p: (typeof points)[number]) => (MINS(p.at) <= policy.everyMinutes * 2 ? "#15803d" : MINS(p.at) <= 60 ? "#d97706" : "#9ca3af");
  const mapPoints = (who ? points : people).map((p) => ({
    lat: p.lat, lng: p.lng, color: who ? "#2D6CA8" : colour(p),
    label: `<b>${person(p.userId, p.userEmail).name}</b>${person(p.userId, p.userEmail).role ? ` · ${person(p.userId, p.userEmail).role!.name}` : ""}<br/>${person(p.userId, p.userEmail).email}<br/>${fmtDateTime(p.at)}${p.accuracy ? ` · ±${Math.round(p.accuracy)} m` : ""}<br/>${p.source.toLowerCase()}`,
  }));

  return (
    <>
      <PageHead title="Field Staff Location" sub="Where live-billing staff were, from their own devices" crumbs={[["Site Operations"]]}>
        <form style={{ display: "flex", gap: 8 }}>
          <input className="input" type="date" name="day" defaultValue={day ?? ""} />
          {who && <input type="hidden" name="u" value={who} />}
          <button className="btn">Show</button>
          {(day || who) && <a className="btn" href="/operations/field-staff">Live now</a>}
        </form>
      </PageHead>

      {!policy.enabled && (
        <div className="note" style={{ marginBottom: 12 }}>
          Location sharing is <b>off</b>. Nobody is being tracked and no new positions are recorded.
          Turn it on at <b>Admin → Automation &amp; Policy</b>. Staff see a line on their own screen saying their location is shared.
        </div>
      )}

      <Kpis cols={4} items={[
        { k: "Staff seen", v: people.length, s: day ? "on the chosen day" : "in the last 12 hours" },
        { k: "Active now", v: fresh.length, s: `reported within ${Math.max(15, policy.everyMinutes * 3)} min`, color: "var(--green)" },
        { k: "Positions", v: points.length, s: who ? "trail of one person" : "all staff" },
        { k: "Reporting every", v: `${policy.everyMinutes} min`, s: `kept ${policy.keepDays} days` },
      ]} />

      <div className="card" style={{ marginTop: 14 }}>
        <div className="ch"><h3>{who ? "Trail" : "Latest position of each person"}</h3><div className="grow" />
          <span className="small muted">green = just now · amber = within an hour · grey = older</span></div>
        {mapPoints.length ? <SiteMap points={mapPoints} height={420} /> : <div className="cb"><p className="muted">No positions recorded for this period.</p></div>}
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div className="ch"><h3>Staff</h3></div>
        <div className="tw"><table className="t">
          <thead><tr><th>Who</th><th>Role</th><th>Last seen</th><th>Ago</th><th>Doing</th><th className="num">Accuracy</th><th>Position</th><th /></tr></thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.userId}>
                <td>
                  <b>{person(p.userId, p.userEmail).name}</b>
                  <div className="small muted">{person(p.userId, p.userEmail).email}</div>
                </td>
                <td className="small">{person(p.userId, p.userEmail).role?.name ?? "—"}</td>
                <td>{fmtDateTime(p.at)}</td>
                <td style={{ color: colour(p) }}>{MINS(p.at)} min</td>
                <td className="small muted">{p.source.toLowerCase()}</td>
                <td className="num muted">{p.accuracy ? `±${Math.round(p.accuracy)} m` : "—"}</td>
                <td className="small mono">{p.lat.toFixed(5)}, {p.lng.toFixed(5)}</td>
                <td><a className="btn sm" href={`/operations/field-staff?u=${p.userId}${day ? `&day=${day}` : ""}`}>Trail</a></td>
              </tr>
            ))}
            {!people.length && <tr><td colSpan={8} className="muted">Nothing recorded for this period.</td></tr>}
          </tbody>
        </table></div>
      </div>

      <p className="small muted" style={{ marginTop: 10 }}>
        Positions come from the staff member&apos;s own browser while a live-billing page is open — never in the background, and never when they have refused location access.
        Only roles granted <b>Field staff location</b> can open this page; give or take that away at Admin → Roles &amp; Permissions.
      </p>
    </>
  );
}
