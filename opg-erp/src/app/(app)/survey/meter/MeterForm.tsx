"use client";
import { useState } from "react";
import OverrideBox from "@/components/OverrideBox";
import { ActionForm, Field, GpsField, Submit } from "@/components/forms";
import { lookupMeter, saveMeterSurvey } from "../actions";

type Camp = { id: string; code: string; name: string; schemeId: string; start: string; end: string; open: boolean };
type Found = Awaited<ReturnType<typeof lookupMeter>>;

export default function MeterForm({ schemes, camps }: { schemes: { id: string; name: string }[]; camps: Camp[] }) {
  const [scheme, setScheme] = useState(""); const [camp, setCamp] = useState("");
  const [meter, setMeter] = useState(""); const [found, setFound] = useState<Found>(null); const [looked, setLooked] = useState(false);
  const [name, setName] = useState(""); const [ph, setPh] = useState(""); const [reading, setReading] = useState("");
  const c = camps.find((x) => x.id === camp);
  const lookup = async () => { if (meter.trim().length < 3) return; const f = await lookupMeter(meter); setFound(f); setLooked(true); if (f) { setName(f.name); setPh(f.phone ?? ""); } };
  const units = found && reading !== "" ? Number(reading) - found.lastReading : null;
  return (
    <ActionForm action={saveMeterSurvey} encType className="form" footer={<div className="mf"><a className="btn" href="/survey/meter">Reset</a><Submit>Store &amp; save</Submit></div>}>
      <Field name="schemeId" label="Scheme" type="select" required full options={schemes.map((s) => [s.id, s.name])} onChange={(v) => { setScheme(v); setCamp(""); }} />
      <div className="f full"><label>Campaign <span className="req">*</span></label>
        <select className="select" name="campaignId" required value={camp} onChange={(e) => setCamp(e.target.value)}><option value="">{scheme ? "Select campaign" : "Select scheme first"}</option>{camps.filter((x) => x.schemeId === scheme).map((x) => <option key={x.id} value={x.id}>{x.code} · {x.name}</option>)}</select><div className="err">Required</div></div>
      {c && <div className="full"><div className={`note ${c.open ? "i" : "er"} small`}>Campaign window: <b>{c.start}</b> → <b>{c.end}</b> · {c.open ? "open — entries accepted" : "not open — entries will be rejected"}</div></div>}
      <div className="f full"><label>Meter no. <span className="req">*</span></label>
        <div style={{ display: "flex", gap: 6 }}><input className="input" name="meterNo" required value={meter} onChange={(e) => { setMeter(e.target.value); setLooked(false); }} onBlur={lookup} placeholder="Search meter number" style={{ flex: 1 }} /><button type="button" className="btn" onClick={lookup}>Find</button></div><div className="err">Required</div></div>
      {looked && <div className="full">{found ? <div className="note ok small">Found: <b>{found.name}</b> · {found.code} · {found.address} · last reading <b>{found.lastReading}</b>{found.lastReadingDate ? ` on ${found.lastReadingDate}` : ""}</div> : <div className="note small">Meter not in master — will be recorded as a <b>new entity</b> for review.</div>}</div>}
      <div className="f"><label>Consumer name</label><input className="input" name="consumerName" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="f"><label>Contact no.</label><input className="input" name="phone" type="tel" maxLength={10} value={ph} onChange={(e) => setPh(e.target.value)} /><div className="err">10-digit mobile</div></div>
      <Field name="status" label="Status" type="select" required options={["Active", "Inactive", "Disconnected"]} defaultValue="Active" />
      <Field name="condition" label="Condition" type="select" required options={["OK", "Broken", "Glass broken", "Leaking", "Meter missing", "House closed", "Stuck / not moving"]} defaultValue="OK" />
      <div className="f full"><label>Reading</label><input className="input" name="reading" type="number" min={0} step="any" value={reading} onChange={(e) => setReading(e.target.value)} /><div className="err">Invalid</div></div>
      {units != null && <div className="full">{units < 0 ? <div className="note er small">Reading {reading} is lower than last reading {found!.lastReading}. It will be saved as an exception for supervisor review.</div> : <div className="calc">Consumption since last reading: {units} units</div>}</div>}
      <Field name="photo" label="Live meter photo" type="photo" full />
      <div className="full"><GpsField required /></div>
      <Field name="remarks" label="Remarks" type="textarea" full />
      <OverrideBox />
    </ActionForm>
  );
}
