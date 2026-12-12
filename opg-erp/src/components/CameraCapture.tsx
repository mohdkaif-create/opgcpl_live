"use client";
import { useEffect, useRef, useState } from "react";

/**
 * A real camera. The browser's own camera stream is shown, a frame is captured to a
 * canvas and put into a hidden file input as a JPEG — so the server side is unchanged.
 * There is no file picker here at all, which is what makes "live photo only" actually hold:
 * `capture="environment"` on a file input is only a hint and desktop browsers ignore it.
 */
export default function CameraCapture({ name, required, geotag, minAccuracyM = 10 }: { name: string; required?: boolean; geotag?: boolean; minAccuracyM?: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [shot, setShot] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [ready, setReady] = useState(false);
  const [where, setWhere] = useState<string>("");
  const [acc, setAcc] = useState<number | null>(null);
  const [geoErr, setGeoErr] = useState(false);
  // The Android shell appends this to its user agent. Inside it, a capture field is turned
  // into a direct camera launch by the app, so the camera still works on a plain http LAN
  // address where the browser refuses getUserMedia.
  const [inApp, setInApp] = useState(false);
  const stream = useRef<MediaStream | null>(null);
  // The live position is kept current while the camera is open and snapshotted at the moment
  // the shutter is pressed, so the stored fix is where the photo was actually taken.
  const pos = useRef<GeolocationPosition | null>(null);
  const geoField = useRef<HTMLInputElement>(null);
  const watch = useRef<number | null>(null);
  const [tagged, setTagged] = useState(false);

  /** Writes the fix taken at shutter time into the hidden field the server reads. */
  const stampGeo = () => {
    if (!geotag) return;
    const c = pos.current?.coords;
    if (!c || !geoField.current) { setTagged(false); return; }
    geoField.current.value = [c.latitude, c.longitude, Math.round(c.accuracy ?? 0), new Date().toISOString()].join(",");
    setTagged(true);
  };

  const start = async () => {
    setErr("");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1600 } }, audio: false });
      stream.current = s;
      if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}); }
      setReady(true);
    } catch {
      // A browser only hands over the camera on https (or localhost). Over plain http —
      // a LAN address such as http://192.168.1.12:3000 — navigator.mediaDevices is absent,
      // so say that plainly instead of blaming the camera.
      const insecure = typeof window !== "undefined" && !window.isSecureContext;
      const app = typeof navigator !== "undefined" && navigator.userAgent.includes("OPGErpApp");
      setInApp(app);
      setErr(app
        ? ""
        : insecure
        ? "The camera needs a secure (https) address. This page is on plain http, so no browser will open the camera here. Open the ERP on its https address and the camera will work."
        : "No camera available, or camera access was refused. Allow the camera for this site and try again.");
      setReady(false);
    }
  };

  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setReady(false); };

  useEffect(() => {
    void start();
    if (geotag && navigator.geolocation) {
      watch.current = navigator.geolocation.watchPosition(
        (p) => { pos.current = p; setWhere(`${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`); setAcc(p.coords.accuracy ?? null); setGeoErr(false); },
        () => { pos.current = null; setWhere(""); setAcc(null); setGeoErr(true); },
        { enableHighAccuracy: true, timeout: 15_000, maximumAge: 10_000 },
      );
    }
    return () => { stop(); if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The shutter is locked until the fix is good enough. A photo tagged to ±60 m can sit on the
  // wrong street, and a wrong location on the record is worse than none: it reads as evidence.
  const gate = geotag && minAccuracyM > 0;
  const accurate = !gate || (acc != null && acc <= minAccuracyM);
  const gateNote = !gate ? null
    : geoErr ? `No location yet — the camera stays shut until there is one. Turn GPS on and step into the open.`
    : acc == null ? "Waiting for GPS — the camera opens once the fix is good enough."
    : accurate ? null
    : `Currently ±${Math.round(acc)} m — ±${minAccuracyM} m or better is needed. Wait a moment in the open.`;

  const snap = () => {
    const v = video.current; if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")?.drawImage(v, 0, 0);
    c.toBlob((blob) => {
      if (!blob || !file.current) return;
      const f = new File([blob], `photo-${Date.now()}.jpg`, { type: "image/jpeg" });
      const dt = new DataTransfer(); dt.items.add(f);
      file.current.files = dt.files;
      stampGeo();
      setShot(c.toDataURL("image/jpeg", 0.6));
      stop();
    }, "image/jpeg", 0.85);
  };

  const again = () => {
    setShot(null); setTagged(false);
    if (file.current) file.current.value = "";
    if (geoField.current) geoField.current.value = "";
    void start();
  };

  return (
    <div>
      <input ref={file} type="file" name={name} accept="image/*" capture="environment"
             required={required} hidden={!inApp} disabled={inApp && !accurate} className={inApp ? "input" : undefined}
             onChange={inApp ? (e) => {
               const f = e.currentTarget.files?.[0];
               if (f) stampGeo();
               setShot(f ? URL.createObjectURL(f) : null);
             } : undefined} />
      {geotag && <input ref={geoField} type="hidden" name={`${name}__geo`} />}
      {inApp && !shot ? (
        <div className="small muted">
          {accurate
            ? "Tap to open the camera. Only the camera opens here — no saved file can be chosen."
            : gateNote}
        </div>
      ) : shot ? (
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shot} alt="Captured photo" style={{ maxHeight: 220, borderRadius: 8, border: "1px solid var(--line)", display: "block" }} />
          <button type="button" className="btn sm" style={{ marginTop: 6 }} onClick={again}>Retake</button>
        </div>
      ) : (
        <div>
          <video ref={video} playsInline muted style={{ width: "100%", maxWidth: 360, maxHeight: 240, borderRadius: 8, background: "#111", display: err ? "none" : "block" }} />
          {gate && !err && (
            <div className="small" style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 9, height: 9, borderRadius: "50%", display: "inline-block",
                             background: accurate ? "var(--green)" : geoErr ? "var(--red)" : "var(--amber)" }} />
              <span style={{ color: accurate ? "var(--green)" : "var(--muted)" }}>
                {acc == null ? (geoErr ? "Location is off" : "Finding GPS…") : <>Accuracy <b>±{Math.round(acc)} m</b>{accurate ? " — good enough" : ` (need ±${minAccuracyM} m)`}</>}
              </span>
            </div>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <button type="button" className="btn p sm" onClick={snap} disabled={!ready || !accurate}>
              {accurate ? "Take photo" : "Waiting for GPS…"}
            </button>
            {err && <button type="button" className="btn sm" onClick={start}>Try camera again</button>}
          </div>
        </div>
      )}
      <div className="small muted" style={{ marginTop: 3 }}>
        {err ? <span style={{ color: "var(--red)" }}>{err}</span> : inApp ? null : <>Live camera only — no saved file can be chosen.</>}
        {!err && gateNote && <div style={{ color: geoErr ? "var(--red)" : "var(--amber)", marginTop: 2 }}>{gateNote}</div>}
        {geotag && (shot
          ? tagged
            ? <> Location <b>{where}</b> saved with this photo.</>
            : <span style={{ color: "var(--red)" }}> Saved without a location — the phone gave no GPS fix.</span>
          : where
          ? <> Location {where} — it is saved when you take the photo.</>
          : <> Waiting for a GPS fix…</>)}
      </div>
    </div>
  );
}
