import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes, schemeWhere } from "@/lib/scope";
import { fmtDateTime } from "@/lib/money";
import { Badge, PageHead, Empty } from "@/components/ui";
import { ActionForm, Field, Submit } from "@/components/forms";
import { ConfirmButton } from "@/components/ConfirmButton";
import { createCampaign, extendCampaign, setCampaignStatus } from "../actions";

export default async function Campaigns({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const u = await pagePerm("survey");
  const sp = await searchParams; const sw = await schemeWhere(u);
  const [camps, schemes, surveyors] = await Promise.all([
    db.surveyCampaign.findMany({ where: sw, orderBy: { startAt: "desc" }, include: { _count: { select: { records: true } } } }),
    allowedSchemes(u),
    db.user.findMany({ where: { status: "ACTIVE", role: { permissions: { some: { permission: { module: "survey", action: "create" } } } } }, select: { email: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const sn = new Map(schemes.map((s) => [s.id, s.name])); const now = new Date();
  const approve = can(u, "survey", "approve");
  const state = (c: (typeof camps)[number]) => c.status === "COMPLETED" ? "COMPLETED" : c.status === "RUNNING" ? (now < c.startAt ? "STARTS_SOON" : now > c.endAt ? "WINDOW_CLOSED" : "RUNNING") : "SCHEDULED";
  return (
    <>
      <PageHead title="Survey Campaigns" sub="Campaign run → start time and end time · survey data upload" crumbs={[["Survey"]]}>
        {can(u, "survey", "create") && <Link className="btn p" href="/survey/campaigns?new=1">+ New campaign</Link>}
      </PageHead>
      {sp.new && can(u, "survey", "create") && (
        <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Survey data — new campaign</h3><div className="grow" /><Link className="btn sm" href="/survey/campaigns">Close</Link></div><div className="cb">
          <ActionForm action={createCampaign} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Create campaign</Submit></div>}>
            <Field name="name" label="Campaign name" required placeholder="e.g. NOV-DEC 2026" />
            <Field name="schemeId" label="Scheme" type="select" required options={schemes.filter((s) => s.status === "ACTIVE").map((s) => [s.id, s.name])} />
            <Field name="type" label="Survey type" type="select" required options={[["METER", "Meter Survey"], ["AREA", "Area Survey"]]} />
            <Field name="startAt" label="Start date & time (IST)" type="datetime-local" required /><Field name="endAt" label="Last date & time (IST)" type="datetime-local" required />
            <Field name="target" label="Target records" type="number" required min={1} defaultValue={500} />
            <div className="f full"><label>Assign surveyors</label><div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>{surveyors.map((s) => <label key={s.email} className="small"><input type="checkbox" name="surveyors" value={s.email} /> {s.name} <span className="muted">({s.email})</span></label>)}</div></div>
            <div className="full small muted">After creating, upload master survey data from DDRA Survey Records → Upload survey (master), with the campaign selected.</div>
          </ActionForm>
        </div></div>
      )}
      {camps.length === 0 ? <Empty>No campaigns yet.</Empty> : (
        <div className="grid g3">{camps.map((c) => { const st = state(c); return (
          <div key={c.id} className="card"><div className="ch"><h3>{c.code} · {c.name}</h3><div className="grow" /><Badge s={st} /></div><div className="cb">
            <div className="small muted" style={{ marginBottom: 8 }}>{sn.get(c.schemeId)} · {c.type === "METER" ? "Meter Survey" : "Area Survey"}</div>
            <div className="kv" style={{ marginBottom: 8 }}><div><small>Start</small>{fmtDateTime(c.startAt)}</div><div><small>End</small>{fmtDateTime(c.endAt)}</div><div><small>Team</small>{((c.surveyors as string[] | null) ?? []).length} surveyors</div><div><small>Progress</small>{c._count.records.toLocaleString("en-IN")} / {c.target.toLocaleString("en-IN")}</div></div>
            <div className="prog"><span style={{ width: `${Math.min(100, (c._count.records / Math.max(1, c.target)) * 100)}%` }} /></div>
            <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
              <Link className="btn sm" href={`/survey/records?campaign=${c.id}`}>Records</Link>
              {approve && c.status !== "RUNNING" && c.status !== "COMPLETED" && <ConfirmButton className="btn sm g" action={setCampaignStatus.bind(null, c.id, "RUNNING")} label="Start" confirm={`Start ${c.code}? Entries are accepted only inside its window.`} />}
              {approve && c.status === "RUNNING" && <ConfirmButton className="btn sm d" action={setCampaignStatus.bind(null, c.id, "COMPLETED")} label="Stop" confirm={`Stop ${c.code}? No further entries will be accepted.`} />}
              {approve && <ConfirmButton className="btn sm" action={extendCampaign.bind(null, c.id)} label="Extend" confirm={`Extend ${c.code} — enter number of days`} reason />}
            </div>
          </div></div>); })}</div>
      )}
    </>
  );
}
