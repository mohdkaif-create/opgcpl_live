"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { fileComplaint, type PublicState } from "./actions";

type Found = { code: string; name: string; meterNo: string; address: string; route?: string | null };

export default function PublicComplaintForm({ types, meter }: { types: string[]; meter: string }) {
  const [state, action, pending] = useActionState<PublicState, FormData>(fileComplaint, {});
  const [meterNo, setMeterNo] = useState(meter);
  const [found, setFound] = useState<Found | null>(null);
  const [lookupMsg, setLookupMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // One tap after the meter number: the rest of the form fills itself.
  const find = async () => {
    setBusy(true); setLookupMsg(""); setFound(null);
    try {
      const r = await fetch(`/api/public/consumer?meter=${encodeURIComponent(meterNo)}`);
      const j = await r.json();
      if (j.found) { setFound(j); setLookupMsg(""); } else setLookupMsg(j.error ?? "Not found");
    } catch { setLookupMsg("Could not check the meter number. Try again."); }
    setBusy(false);
  };

  // Opened from the SMS link (?m=meter): look the meter up straight away, so the consumer only picks the problem.
  const auto = useRef(false);
  useEffect(() => {
    if (auto.current || meter.trim().length < 4) return;
    auto.current = true;
    void find();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (state.ok) {
    return (
      <div className="pubok">
        <div className="pubtick">✓</div>
        <h2>Complaint registered</h2>
        <p>Your complaint number is</p>
        <p className="pubno">{state.complaintNo}</p>
        <p className="small">An SMS with this number is on its way to your mobile. Please keep it for follow-up.</p>
      </div>
    );
  }

  return (
    <form action={action} className="pubform">
      {state.message && <div className="pubmsg">{state.message}</div>}

      <label className="publabel">Meter number <span className="req">*</span></label>
      <div className="pubrow">
        <input className="input" name="meterNo" value={meterNo} inputMode="numeric" placeholder="Last 4 digits are enough"
          onChange={(e) => { setMeterNo(e.target.value); setFound(null); }} required />
        <button type="button" className="btn p" onClick={find} disabled={busy || meterNo.trim().length < 4}>{busy ? "Checking…" : "Find my details"}</button>
      </div>
      {lookupMsg && <p className="puberr">{lookupMsg}</p>}

      {found && (
        <div className="pubfound">
          <b>{found.name}</b> · {found.code}
          <div className="small">Meter {found.meterNo}{found.address ? ` · ${found.address}` : ""}{found.route ? ` · Route ${found.route}` : ""}</div>
        </div>
      )}

      <label className="publabel">Your name <span className="req">*</span></label>
      <input className="input" name="name" defaultValue={found?.name ?? ""} key={`n${found?.code ?? ""}`} required />

      <label className="publabel">Mobile number <span className="req">*</span></label>
      <input className="input" name="phone" inputMode="numeric" maxLength={10} pattern="[0-9]{10}" placeholder="10 digits" required />

      <label className="publabel">Address</label>
      <input className="input" name="address" defaultValue={found?.address ?? ""} key={`a${found?.code ?? ""}`} />

      <label className="publabel">What is the problem? <span className="req">*</span></label>
      <select className="select" name="type" defaultValue="">
        <option value="">— choose —</option>
        {types.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>

      <label className="publabel">Describe it <span className="req">*</span></label>
      <textarea className="input" name="description" rows={3} placeholder="For example: no water since yesterday morning" required />

      <button className="btn p pubsubmit" disabled={pending}>{pending ? "Sending…" : "Submit complaint"}</button>
    </form>
  );
}
