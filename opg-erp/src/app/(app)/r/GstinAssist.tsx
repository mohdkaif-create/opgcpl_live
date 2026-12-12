"use client";
import { useEffect, useRef, useState } from "react";
import { lookupGstin, type GstLookup } from "@/server/gst-lookup";

/** Set a form field's value the way a user would, so React/restore logic sees it. */
function setField(form: HTMLFormElement, name: string, value: string | null | undefined, onlyIfEmpty = false) {
  if (!value) return false;
  const el = form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
  if (!el || (onlyIfEmpty && el.value.trim())) return false;
  if (el instanceof HTMLSelectElement && ![...el.options].some((o) => o.value === value)) return false;
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}

/**
 * Sits above the party form. Type a GSTIN and press Fetch: state and PAN fill at once
 * (from the number itself); name and address fill when a GST API is configured.
 * Everything stays editable. Keeps the form's own GSTIN field in sync.
 */
export default function GstinAssist() {
  const box = useRef<HTMLDivElement>(null);
  const [g, setG] = useState("");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<GstLookup | null>(null);

  const form = () => box.current?.closest("form") as HTMLFormElement | null;

  useEffect(() => {
    const f = form(); const el = f?.elements.namedItem("gstin") as HTMLInputElement | null;
    if (el?.value) setG(el.value);
  }, []);

  async function go() {
    const f = form(); if (!f || !g.trim()) return;
    setBusy(true); setR(null);
    try {
      const res = await lookupGstin(g);
      setR(res);
      if (!res.error) {
        setField(f, "gstin", res.gstin);
        setField(f, "pan", res.pan);
        setField(f, "state", res.state);
        setField(f, "name", res.tradeName || res.name);
        setField(f, "billingAddress", res.address);
        setField(f, "shippingAddress", res.address, true);
      }
    } catch { setR({ error: "Lookup failed — try again", source: "offline" }); }
    setBusy(false);
  }

  return (
    <div ref={box} className="full" style={{ gridColumn: "1 / -1", background: "var(--bg2, #f6f7f9)", border: "1px dashed var(--line)", borderRadius: 8, padding: 12, marginBottom: 4 }}>
      <div className="small" style={{ fontWeight: 600, marginBottom: 6 }}>Have the party&apos;s GSTIN? Fetch details</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input className="input" style={{ maxWidth: 260, textTransform: "uppercase", fontFamily: "monospace" }} placeholder="e.g. 09AAACH7409R1ZZ" maxLength={15}
          value={g} onChange={(e) => setG(e.target.value.toUpperCase())}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); go(); } }} />
        <button type="button" className="btn p sm" onClick={go} disabled={busy || g.trim().length < 15}>{busy ? "Fetching…" : "Fetch details"}</button>
      </div>
      {r?.error && <div className="small" style={{ color: "var(--red)", marginTop: 6 }}>{r.error}</div>}
      {r && !r.error && (
        <div className="small" style={{ marginTop: 6 }}>
          <span style={{ color: "var(--green)" }}>✓ Valid GSTIN</span> · State: <b>{r.state ?? "unknown code"}</b> · PAN: <b>{r.pan}</b>
          {r.source === "api" && <> · {r.name && <>Legal name: <b>{r.name}</b></>}{r.status && <> · Status: <b>{r.status}</b></>}</>}
          {r.apiNote && <div className="muted">{r.apiNote}</div>}
          {r.existing && <div style={{ color: "var(--red)" }}>This GSTIN is already saved for <a href={`/r/parties/${r.existing.id}`}><b>{r.existing.name}</b></a>.</div>}
          <div className="muted">All fields below stay editable — check and save.</div>
        </div>
      )}
    </div>
  );
}
