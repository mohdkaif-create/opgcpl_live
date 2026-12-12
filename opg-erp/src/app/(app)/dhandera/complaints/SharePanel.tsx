"use client";
import { useEffect, useRef, useState } from "react";
import { lookupMeterForSms, sendComplaintLink } from "../actions";

/** QR to print or forward, and a link the office can text to a consumer so they file it themselves. */
export default function SharePanel() {
  const dlg = useRef<HTMLDialogElement>(null);
  const [meter, setMeter] = useState("");
  const [who, setWho] = useState<{ name: string; mobile: string } | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  // Set after mount: the server has no window, and a value read during render would not match on hydration.
  const [link, setLink] = useState("/complaint");
  useEffect(() => { setLink(`${window.location.origin}/complaint`); }, []);

  // Meter number in, registered mobile out — the office never types a phone number.
  // Leaving the box looks the meter up once; it must not re-run when the click that left it was "Send SMS".
  const find = async () => {
    if (!meter.trim() || who) return;
    setBusy(true); setMsg(""); setWho(null);
    try {
      const r = await lookupMeterForSms(meter);
      if (r.ok && r.name && r.mobile) setWho({ name: r.name, mobile: r.mobile }); else setMsg(r.message);
    } catch { setMsg("Could not look the meter up — refresh the page and try again."); }
    setBusy(false);
  };
  const send = async () => {
    setBusy(true); setMsg("");
    try {
      const r = await sendComplaintLink(meter);
      setMsg(r.message); if (r.ok) { setMeter(""); setWho(null); }
    } catch { setMsg("Could not send — refresh the page and try again."); }
    setBusy(false);
  };

  return (
    <>
      <button className="btn" onClick={() => dlg.current?.showModal()}>QR / share link</button>
      <dialog ref={dlg} className="mdl" style={{ maxWidth: 560, borderRadius: 10 }}>
        <div className="mh"><h3>Let consumers file their own complaint</h3><button className="ib" onClick={() => dlg.current?.close()}>✕</button></div>
        <div className="mb">
          <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "flex-start" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/api/complaint-qr" alt="QR code for the complaint form" width={160} height={160} style={{ border: "1px solid var(--line)", borderRadius: 10 }} />
            <div style={{ flex: 1, minWidth: 220 }}>
              <p className="small" style={{ marginTop: 0 }}>Print this QR for the office wall, or send the image on WhatsApp. The consumer scans it, types their meter number, and the rest of the form fills itself.</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <a className="btn sm" href="/api/complaint-qr?dl=1" download>Download QR</a>
                <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(link); setMsg("Link copied."); }}>Copy link</button>
              </div>
              <p className="small mono" style={{ marginTop: 8, wordBreak: "break-all" }}>{link}</p>
            </div>
          </div>
          <div style={{ borderTop: "1px solid var(--line)", marginTop: 14, paddingTop: 12 }}>
            <label className="small"><b>Text the link to a consumer</b></label>
            <p className="small muted" style={{ margin: "2px 0 0" }}>Enter the meter number — the SMS goes to the mobile registered in Consumer Master, with the meter number already filled in on the form.</p>
            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
              <input className="input" value={meter} onChange={(e) => { setMeter(e.target.value); setWho(null); setMsg(""); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); find(); } }} onBlur={find} placeholder="Meter number" style={{ flex: 1 }} />
              {who
                ? <button className="btn p" disabled={busy} onClick={send}>{busy ? "Sending…" : "Send SMS"}</button>
                : <button className="btn" disabled={busy || !meter} onClick={find}>{busy ? "Finding…" : "Find"}</button>}
            </div>
            {who && <p className="small" style={{ marginTop: 6 }}>{who.name} · registered mobile <b className="mono">{who.mobile}</b></p>}
            {msg && <p className="small" style={{ marginTop: 6 }}>{msg}</p>}
          </div>
        </div>
        <div className="mf"><button className="btn" onClick={() => dlg.current?.close()}>Close</button></div>
      </dialog>
    </>
  );
}
