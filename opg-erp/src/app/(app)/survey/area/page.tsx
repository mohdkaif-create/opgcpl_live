import { pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes } from "@/lib/scope";
import { PageHead } from "@/components/ui";
import OverrideBox from "@/components/OverrideBox";
import { ActionForm, Field, GpsField, Sec, Submit } from "@/components/forms";
import { saveAreaSurvey } from "../actions";

export default async function AreaSurvey() {
  const u = await pagePerm("survey", "create");
  const schemes = (await allowedSchemes(u)).filter((s) => s.status === "ACTIVE");
  const ids = schemes.map((s) => s.id);
  const [camps, zones, consumers] = await Promise.all([
    db.surveyCampaign.findMany({ where: { schemeId: { in: ids }, type: "AREA", status: { not: "COMPLETED" } }, orderBy: { startAt: "desc" } }),
    db.zone.findMany({ where: { schemeId: { in: ids } }, orderBy: { name: "asc" } }),
    db.consumer.findMany({ where: { schemeId: { in: ids } }, select: { code: true, name: true }, orderBy: { code: "asc" }, take: 2000 }),
  ]);
  const sn = new Map(schemes.map((s) => [s.id, s.code]));
  return (
    <>
      <PageHead title="Area Survey" sub="Household / area survey · new and old consumers, name, address, phone and survey date" crumbs={[["Survey"]]} />
      <div className="card"><div className="cb">
        <ActionForm action={saveAreaSurvey} encType className="form c3" footer={<div className="mf" style={{ marginTop: 14 }}><a className="btn" href="/survey/area">Reset</a><Submit>Store &amp; save</Submit></div>}>
          <Sec>Campaign</Sec>
          <Field name="campaignId" label="Campaign" type="select" required options={camps.map((c) => [c.id, `${c.code} · ${c.name} (${sn.get(c.schemeId)})`])} hint={camps.length ? "Only running campaigns inside their window accept entries" : "No area campaigns — create one first"} />
          <Field name="surveyDate" label="Survey date" type="date" required defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })} />
          <Field name="area" label="Area / ward" type="select" required options={[...new Set(zones.map((z) => z.name))]} />
          <Field name="street" label="Street / mohalla" /><Field name="surveyor" label="Surveyor" readOnly defaultValue={u.email} />
          <Sec>Consumer</Sec>
          <Field name="newOld" label="New / old consumer" type="select" required options={["New consumer", "Old consumer"]} defaultValue="New consumer" />
          <Field name="consumerCode" label="Consumer code (old consumer)" list="consList" /><datalist id="consList">{consumers.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</datalist>
          <Field name="consumerName" label="Name" required /><Field name="fatherName" label="Father / husband name" />
          <Field name="phone" label="Phone" type="tel" required maxLength={10} /><Field name="address" label="Address" required full />
          <Sec>Property &amp; connection</Sec>
          <Field name="propertyType" label="Property type" type="select" options={["Residential", "Commercial", "Mixed", "Institutional", "Vacant plot"]} />
          <Field name="floors" label="Floors" type="number" min={0} /><Field name="members" label="Household members" type="number" min={0} />
          <Field name="connection" label="Existing connection" type="select" options={["Yes — metered", "Yes — unmetered", "No connection", "Illegal / unauthorised"]} />
          <Field name="meterNo" label="Meter no. (if any)" />
          <Field name="willing" label="Willing for new connection" type="select" options={["Yes", "No", "Undecided"]} />
          <div className="f full"><label>Water source</label><div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>{["Piped supply", "Hand pump", "Borewell", "Tanker"].map((w) => <label key={w} className="small"><input type="checkbox" name="waterSource" value={w} /> {w}</label>)}</div></div>
          <Sec>Evidence</Sec>
          <Field name="photo" label="Property photo" type="photo" /><GpsField required /><Field name="remarks" label="Remarks" type="textarea" />
          <OverrideBox />
        </ActionForm>
      </div></div>
    </>
  );
}
