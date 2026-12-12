"use client";
import { useState } from "react";
import { createWorkOrderAction } from "../actions";
import { ActionForm, Field, Submit } from "@/components/forms";

export default function WorkOrderForm(p: {
  pos: { id: string; label: string; schemeId: string | null; partyId: string }[];
  parties: { id: string; name: string }[];
  schemes: { id: string; name: string }[];
}) {
  const [poId, setPoId] = useState("");
  const [partyId, setPartyId] = useState("");
  const [schemeId, setSchemeId] = useState("");

  // Picking a purchase order carries its party and scheme across. defaultValue
  // would not: React only reads it on first mount, so the boxes stayed empty.
  const pickPo = (id: string) => {
    setPoId(id);
    const chosen = p.pos.find((x) => x.id === id);
    setPartyId(chosen ? chosen.partyId : "");
    setSchemeId(chosen?.schemeId ?? "");
  };

  return (
    <div className="card">
      <div className="ch"><h3>New work order</h3></div>
      <div className="cb">
    <ActionForm action={createWorkOrderAction} className="" footer={<div className="mf"><Submit>Issue work order</Submit></div>}>
      <div className="form c2">
        <div className="f">
          <label>From purchase order</label>
          <select className="select" name="documentId" value={poId} onChange={(e) => pickPo(e.target.value)}>
            <option value="">— without a purchase order —</option>
            {p.pos.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
          <div className="small muted" style={{ marginTop: 4 }}>Picking a purchase order fills the party and scheme from it.</div>
        </div>
        <div className="f">
          <label>Party {!poId && <span className="req">*</span>}</label>
          <select className="select" name="partyId" value={partyId} onChange={(e) => setPartyId(e.target.value)} disabled={!!poId}>
            <option value="">Select…</option>
            {p.parties.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </div>
      </div>
      <div className="form c3">
        <div className="f">
          <label>Scheme</label>
          <select className="select" name="schemeId" value={schemeId} onChange={(e) => setSchemeId(e.target.value)}>
            <option value="">— none —</option>
            {p.schemes.map((x) => <option key={x.id} value={x.id}>{x.name.replace(/_/g, " ")}</option>)}
          </select>
        </div>
        <Field name="startDate" label="Work starts" type="date" />
        <Field name="endDate" label="To be finished by" type="date" />
      </div>
      <Field name="date" label="Work order date" type="date" required defaultValue={new Date().toLocaleDateString("en-CA")} />
      <Field name="scope" label="Scope of work" type="textarea" full />
      <Field name="terms" label="Terms" type="textarea" full />
    </ActionForm>
      </div>
    </div>
  );
}
