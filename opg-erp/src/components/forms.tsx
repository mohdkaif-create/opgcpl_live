"use client";
import { createContext, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import CameraCapture from "./CameraCapture";
import type { ActionState } from "@/lib/forms";

export type Opt = string | [string, string];

export function Submit({ children = "Save", className = "btn p", name, value, formNoValidate }: { children?: ReactNode; className?: string; name?: string; value?: string; formNoValidate?: boolean }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending} name={name} value={value} formNoValidate={formNoValidate}>{pending ? "Saving…" : children}</button>;
}

/** Form bound to a server action with field-level errors. Server actions redirect on success. */
export function ActionForm({ action, children, className = "form", footer, encType, id }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; children: ReactNode; className?: string; footer?: ReactNode; encType?: boolean; id?: string }) {
  const [state, run, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  // The action finished (error shown or page refreshed): hide the global "Processing…".
  useEffect(() => { if (!pending) window.dispatchEvent(new Event("busy:done")); }, [pending, state]);
  // React clears every field once a form action finishes — also when the server sends the form back
  // with an error. Remember what was typed and put it back unless the save went through.
  const typed = useRef<[string, FormDataEntryValue][]>([]);
  useEffect(() => {
    const f = ref.current;
    if (!f || !state || state.ok) return;
    const byName = new Map<string, string[]>();
    for (const [k, v] of typed.current) if (typeof v === "string") byName.set(k, [...(byName.get(k) ?? []), v]);
    for (const [k, vals] of byName) {
      const els = [...f.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`[name="${CSS.escape(k)}"]`)];
      const boxes = els.filter((el): el is HTMLInputElement => el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio"));
      if (boxes.length) { boxes.forEach((b) => { b.checked = vals.includes(b.value); }); continue; }
      els.filter((el) => !(el instanceof HTMLInputElement && el.type === "file")).forEach((el, i) => { if (i < vals.length) el.value = vals[i]; });
    }
  }, [state]);
  // Errors for fields that have no highlightable box (a checkbox group, a hidden field) are listed
  // under the message instead, so the user always sees what to fix.
  const [loose, setLoose] = useState<string[]>([]);
  useEffect(() => {
    if (!ref.current || !state?.errors) { setLoose([]); return; }
    ref.current.querySelectorAll(".f").forEach((el) => el.classList.remove("bad"));
    const left: string[] = [];
    for (const [k, msg] of Object.entries(state.errors)) {
      const input = ref.current.querySelector(`[name="${CSS.escape(k)}"]`);
      const f = input?.closest(".f");
      if (f) { f.classList.add("bad"); const e = f.querySelector(".err"); if (e) e.textContent = msg; }
      else {
        const label = input?.closest("label, fieldset, .card")?.querySelector("label, legend, h3")?.textContent?.trim();
        left.push(`${label || k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase())}: ${msg}`);
      }
    }
    setLoose(left);
    ref.current.querySelector(".bad")?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [state]);
  return (
    <form ref={ref} action={run} onSubmit={(e) => { typed.current = [...new FormData(e.currentTarget).entries()]; }} id={id} {...(encType ? { encType: "multipart/form-data" } : {})}>
      {state?.message && <div className={`note ${state.ok ? "ok" : "er"}`} style={{ marginBottom: 12 }}>{state.message}{loose.length > 0 && <ul style={{ margin: "6px 0 0 18px" }}>{loose.map((l) => <li key={l}>{l}</li>)}</ul>}</div>}
      <div className={className}>{children}</div>
      {footer}
    </form>
  );
}

type FieldProps = { name: string; label: string; type?: string; required?: boolean; full?: boolean; defaultValue?: string | number | null; options?: Opt[]; placeholder?: string; hint?: ReactNode; readOnly?: boolean; min?: number; step?: string; blank?: string; list?: string; maxLength?: number; digitsOnly?: boolean; onChange?: (v: string) => void };

export type PhotoRules = { enabled: boolean; allowUpload: boolean; liveOnly: boolean; geotag: boolean; minAccuracyM: number };
const DEFAULT_RULES: PhotoRules = { enabled: true, allowUpload: false, liveOnly: true, geotag: true, minAccuracyM: 10 };
const PhotoCtx = createContext<PhotoRules>(DEFAULT_RULES);
/** Set once in the app layout from the admin's policy; every photo field reads it. */
export function PhotoPolicyProvider({ value, children }: { value: PhotoRules; children: ReactNode }) {
  return <PhotoCtx.Provider value={value}>{children}</PhotoCtx.Provider>;
}
export const usePhotoRules = () => useContext(PhotoCtx);

export function Field({ name, label, type = "text", required, full, defaultValue, options, placeholder, hint, readOnly, min, step, blank, list, maxLength, digitsOnly, onChange }: FieldProps) {
  const dv = defaultValue == null ? undefined : String(defaultValue);
  let input: ReactNode;
  if (type === "select") input = (
    <select className="select" name={name} defaultValue={dv} required={required} onChange={onChange ? (e) => onChange(e.target.value) : undefined}>
      {blank !== undefined || !dv ? <option value="">{blank ?? "Select…"}</option> : null}
      {(options ?? []).map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}
    </select>);
  else if (type === "textarea") input = <textarea name={name} defaultValue={dv} required={required} placeholder={placeholder} />;
  else if (type === "file") input = <input className="input" type="file" name={name} accept="image/*,.pdf" capture={undefined} />;
  else if (type === "photo") input = <PhotoInput name={name} required={required} />;
  else if (type === "checkbox") input = <label className="switch"><input type="checkbox" name={name} defaultChecked={dv === "true" || dv === "on"} /><span /></label>;
  else input = <input className="input" type={type} name={name} defaultValue={dv} required={required} placeholder={placeholder} readOnly={readOnly} min={min} step={step ?? (type === "number" ? "any" : undefined)} list={list} maxLength={maxLength} inputMode={digitsOnly ? "numeric" : undefined} pattern={digitsOnly ? "[0-9]*" : undefined} onBeforeInput={digitsOnly ? (e) => { const d = (e as unknown as { data?: string }).data; if (d && /\D/.test(d)) e.preventDefault(); } : undefined} onPaste={digitsOnly ? (e) => { const t = e.clipboardData.getData("text"); if (/\D/.test(t)) { e.preventDefault(); const el = e.currentTarget; el.value = (el.value + t.replace(/\D/g, "")).slice(0, maxLength ?? 32); } } : undefined}  onChange={onChange ? (e) => onChange(e.target.value) : undefined} />;
  return (
    <div className={`f ${full ? "full" : ""}`}>
      <label>{label}{required && <span className="req"> *</span>}</label>
      {input}
      {hint && <div className="small muted" style={{ marginTop: 3 }}>{hint}</div>}
      <div className="err">This field is required</div>
    </div>
  );
}

export const Sec = ({ children }: { children: ReactNode }) => <div className="full fsec">{children}</div>;

export function GpsField({ name = "gps", label = "GPS location", required }: { name?: string; label?: string; required?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  // How good the fix is, said plainly. A reading with no accuracy beside it invites the reader
  // to trust it more than it deserves.
  const [acc, setAcc] = useState<number | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // watchPosition, not getCurrentPosition: on phones and inside the Android
  // WebView a one-shot read often sits until it times out, while the watch
  // delivers the fix the device already has. We take the first fix and stop.
  const capture = () => {
    if (!navigator.geolocation) { setMsg("This device has no location — type it by hand"); return; }
    setBusy(true); setMsg("");
    let done = false;
    const stop = (id: number) => { navigator.geolocation.clearWatch(id); };
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (done) return;
        done = true;
        if (ref.current) ref.current.value = `${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`;
        setAcc(p.coords.accuracy ?? null); setBusy(false);
        stop(id);
      },
      () => {
        if (done) return;
        done = true;
        setMsg("Could not get a location — switch GPS on, or type it by hand"); setBusy(false);
        stop(id);
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 },
    );
    window.setTimeout(() => {
      if (done) return;
      done = true;
      setMsg("Could not get a location — switch GPS on, or type it by hand"); setBusy(false);
      stop(id);
    }, 20_000);
  };

  return (
    <div className="f">
      <label>{label}{required && <span className="req"> *</span>}</label>
      <div style={{ display: "flex", gap: 6 }}>
        <input ref={ref} className="input" name={name} placeholder="lat, lng" required={required} style={{ flex: 1 }} />
        <button type="button" className="btn" onClick={capture} disabled={busy}>{busy ? "…" : "📍 Capture"}</button>
      </div>
      {acc != null && (
        <div className="small" style={{ marginTop: 4, color: acc <= 10 ? "var(--green)" : acc <= 30 ? "var(--amber)" : "var(--red)" }}>
          Accuracy ±{Math.round(acc)} m{acc > 30 ? " — too rough, retake it under open sky" : acc > 10 ? " — a little rough" : ""}
        </div>
      )}
      {msg && <div className="small" style={{ marginTop: 4, color: "var(--red)" }}>{msg}</div>}
      <div className="err">Required</div>
    </div>
  );
}

/** Signature pad; writes a PNG data URL into a hidden input. */
export function SignatureField({ name, label }: { name: string; label: string }) {
  const c = useRef<HTMLCanvasElement>(null), h = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const cv = c.current!; const x = cv.getContext("2d")!; x.lineWidth = 2; x.lineCap = "round"; x.strokeStyle = "#0f2a4a"; let d = false;
    const pos = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height] as const; };
    cv.onpointerdown = (e) => { d = true; x.beginPath(); x.moveTo(...pos(e)); };
    cv.onpointermove = (e) => { if (!d) return; x.lineTo(...pos(e)); x.stroke(); };
    cv.onpointerup = cv.onpointerleave = () => { if (d && h.current) h.current.value = cv.toDataURL("image/png"); d = false; };
  }, []);
  return (
    <div className="f">
      <label>{label}</label>
      <canvas ref={c} className="sign" width={460} height={120} />
      <input type="hidden" name={name} ref={h} />
      <div className="small"><a href="#" onClick={(e) => { e.preventDefault(); c.current!.getContext("2d")!.clearRect(0, 0, 460, 120); if (h.current) h.current.value = ""; }}>Clear signature</a></div>
    </div>
  );
}


/** The actual control behind type="photo". Obeys the admin's photo policy. */
function PhotoInput({ name, required }: { name: string; required?: boolean }) {
  const r = usePhotoRules();
  const [mode, setMode] = useState<"live" | "upload">("live");
  if (!r.enabled) return <input type="hidden" name={name} value="" />;
  const live = r.liveOnly || mode === "live";
  // Live-only means a real camera, not a file input with a hint the desktop ignores.
  if (live) return (
    <>
      {r.allowUpload && (
        <div className="pill-tabs" style={{ marginBottom: 6 }}>
          <button type="button" className={mode === "live" ? "on" : ""} onClick={() => setMode("live")}>Live photo</button>
          <button type="button" className={mode === "upload" ? "on" : ""} onClick={() => setMode("upload")}>Upload</button>
        </div>
      )}
      <CameraCapture name={name} required={required} geotag={r.geotag} minAccuracyM={r.minAccuracyM} />
    </>
  );
  return (
    <>
      {r.allowUpload && (
        <div className="pill-tabs" style={{ marginBottom: 6 }}>
          <button type="button" onClick={() => setMode("live")}>Live photo</button>
          <button type="button" className="on" onClick={() => setMode("upload")}>Upload</button>
        </div>
      )}
      <input className="input" type="file" name={name} accept="image/*" required={required} />
      <div className="small muted" style={{ marginTop: 3 }}>Choosing a saved photo — no location is recorded with an uploaded file.</div>
    </>
  );
}
