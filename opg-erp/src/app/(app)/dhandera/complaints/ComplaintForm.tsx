"use client";
import { useRef, useState } from "react";
import { ActionForm, Field, Submit } from "@/components/forms";
import { consumerByCode, registerComplaint } from "../actions";

export default function ComplaintForm({ schemes, assignees, consumers, types, sources, priorities }: { schemes: { id: string; name: string }[]; assignees: string[]; consumers: { code: string; label: string }[]; types: string[]; sources: string[]; priorities: string[] }) {
  const box = useRef<HTMLDivElement>(null); const [info, setInfo] = useState("");
  const autoCode = useRef(false); // true while the consumer code is coming from the meter number
  const fill = async (code: string) => {
    if (code.length < 4) return;
    const c = await consumerByCode(code); const f = box.current; if (!f) return;
    if (!c) { setInfo("Consumer code not found — enter details manually"); return; }
    setInfo(`Found ${c.name}`);
    const set = (n: string, v: string) => { const el = f.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${n}"]`); if (el && v) el.value = v; };
    set("schemeId", c.schemeId); set("name", c.name); set("phone", c.phone); set("meterNo", c.meterNo); set("address", c.address); set("demandNo", c.demandNo);
  };
  // The department's consumer code is the last 7 digits of the meter number.
  const fromMeter = (meter: string) => {
    const el = box.current?.querySelector<HTMLInputElement>('[name="consumerCode"]');
    if (!el || (el.value && !autoCode.current)) return; // the user typed their own code — leave it alone
    const d = meter.replace(/\D/g, "");
    if (d.length < 7) { if (autoCode.current) { el.value = ""; autoCode.current = false; setInfo(""); } return; }
    // Keep it in step with every keystroke, so the LAST 7 digits always win.
    el.value = d.slice(-7);
    autoCode.current = true;
    setInfo(`Consumer code ${d.slice(-7)} taken from the meter number`);
  };
  return (
    <div ref={box}>
      <ActionForm action={registerComplaint} encType className="form c3" footer={<div style={{ marginTop: 12 }}><Submit>Register complaint</Submit></div>}>
        <Field name="no" label="Complaint number" readOnly defaultValue="auto-generated on save" />
        <Field name="schemeId" label="Scheme" type="select" required options={schemes.map((s) => [s.id, s.name])} defaultValue={schemes.length === 1 ? schemes[0].id : undefined} />
        <Field name="source" label="Source" type="select" required options={sources} defaultValue={sources[0]} />
        <Field name="consumerCode" label="Consumer code" list="cmpCons" onChange={(v) => { autoCode.current = false; fill(v); }} hint={info} /><datalist id="cmpCons">{consumers.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</datalist>
        <Field name="name" label="Name" required /><Field name="phone" label="Number" type="tel" required maxLength={10} digitsOnly hint="SMS goes to this number" />
        <Field name="meterNo" label="Meter number" digitsOnly onChange={fromMeter} hint="Consumer code fills from the last 7 digits" /><Field name="demandNo" label="Demand number" hint="latest bill / demand" />
        <Field name="type" label="Type" type="select" required options={types} />
        <Field name="address" label="Address" required full />
        <Field name="priority" label="Priority" type="select" required options={priorities} defaultValue={priorities[0]} />
        <Field name="assignedTo" label="Assign to" type="select" options={assignees} blank="— not yet —" />
        <Field name="attachment" label="Attachment (photo / document)" type="file" />
        <Field name="description" label="Description" type="textarea" required full />
      </ActionForm>
    </div>
  );
}
