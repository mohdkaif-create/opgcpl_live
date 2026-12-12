"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

type Detail = {
  srn: number; type: string; createdAt: string; surveyorEmail: string | null; campaign: string;
  meterNo: string | null; consumerName: string | null; phone: string | null; address: string | null; area: string | null;
  status: string; condition: string | null; reading: number | null; newOld: string | null; gps: string | null;
  photoId: string | null; isDuplicate: boolean; verified: boolean;
  consumer: { code: string; name: string; address: string | null; lastReading: number; status: string } | null;
  photo: { source: string | null; lat: number | null; lng: number | null; accuracyM: number | null; capturedAt: string | null } | null;
  supersededBy: number | null;
  replaced: { srn: number; reading: number | null; reason: string | null; by: string | null; at: string }[];
};

const when = (s: string) => new Date(s).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

/** A row on the survey list opens here instead of navigating away: the list keeps its filters,
 *  its page and its scroll, which matters when someone is working through hundreds of records. */
export default function RecordPeek({ id, srn, children }: { id: string; srn: number; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!open || d) return;
    let dead = false;
    fetch(`/api/survey/record/${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Record not found"))))
      .then((j) => { if (!dead) setD(j); })
      .catch((e) => { if (!dead) setErr(e.message); });
    return () => { dead = true; };
  }, [open, id, d]);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (v == null || v === "" ? null : <div><small>{k}</small>{v}</div>);

  return (
    <>
      <button type="button" className="linklike" onClick={() => setOpen(true)}>{children ?? <b>{srn}</b>}</button>
      {open && (
        <div className="ov" onClick={() => setOpen(false)}>
          <div className="mdl w" onClick={(e) => e.stopPropagation()}>
            <div className="mh">
              <h3>SRN {srn}{d ? ` · ${d.type === "METER" ? "Meter survey" : "Area survey"}` : ""}</h3>
              <Link className="btn sm" href={`/survey/records/${id}`}>Full page</Link>{" "}
              <button className="btn sm" onClick={() => setOpen(false)}>Close</button>
            </div>
            <div className="mb">
              {err && <div className="note er">{err}</div>}
              {!d && !err && <div className="muted">Loading…</div>}
              {d && (
                <>
                  {d.supersededBy && <div className="note er">Replaced by SRN {d.supersededBy} — this record no longer counts.</div>}
                  {d.isDuplicate && <div className="note">Flagged as a duplicate.</div>}

                  <div className="kv c3">
                    <Row k="Meter" v={<span className="mono">{d.meterNo}</span>} />
                    <Row k="Consumer" v={d.consumerName} />
                    <Row k="Phone" v={d.phone} />
                    <Row k="Status" v={d.status} />
                    <Row k="Condition" v={d.condition} />
                    <Row k="Reading" v={d.reading == null ? null : d.reading.toLocaleString("en-IN")} />
                    <Row k="New / old" v={d.newOld} />
                    <Row k="Area" v={d.area} />
                    <Row k="Surveyor" v={d.surveyorEmail ?? "upload"} />
                    <Row k="Campaign" v={d.campaign} />
                    <Row k="Taken" v={when(d.createdAt)} />
                    <Row k="Verified" v={d.verified ? "Yes" : "No"} />
                  </div>
                  {d.address && <div style={{ marginTop: 10 }}><small className="muted">ADDRESS</small><div>{d.address}</div></div>}

                  {d.consumer && (
                    <div className="card cb" style={{ marginTop: 12 }}>
                      <small className="muted">IN THE MASTER</small>
                      <div>{d.consumer.code} · {d.consumer.name} · last reading {d.consumer.lastReading.toLocaleString("en-IN")} · {d.consumer.status}</div>
                      {d.reading != null && d.reading < d.consumer.lastReading && (
                        <div className="small" style={{ color: "var(--red)" }}>Survey reading is below the master&apos;s last reading — exception.</div>
                      )}
                    </div>
                  )}

                  {d.replaced.length > 0 && (
                    <div className="card cb" style={{ marginTop: 12 }}>
                      <small className="muted">REPLACED THESE</small>
                      <ul className="list">
                        {d.replaced.map((x) => (
                          <li key={x.srn}>SRN {x.srn}{x.reading != null ? ` · reading ${x.reading}` : ""} — {x.reason ?? "no reason given"} ({x.by ?? "—"}, {when(x.at)})</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div style={{ display: "flex", gap: 14, marginTop: 12, flexWrap: "wrap" }}>
                    {d.photoId && (
                      <div>
                        <small className="muted">PHOTO</small>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <a href={`/api/files/${d.photoId}`} target="_blank" rel="noreferrer"><img src={`/api/files/${d.photoId}`} alt={`Survey photo SRN ${srn}`} style={{ display: "block", maxHeight: 220, borderRadius: 8, border: "1px solid var(--line)" }} /></a>
                        {d.photo && (
                          <div className="small muted" style={{ marginTop: 4 }}>
                            {d.photo.source === "LIVE" && d.photo.lat != null
                              ? <>📍 Live · <a href={`https://www.google.com/maps?q=${d.photo.lat},${d.photo.lng}`} target="_blank" rel="noreferrer">{d.photo.lat.toFixed(5)}, {d.photo.lng?.toFixed(5)}</a>{d.photo.accuracyM ? ` · ±${d.photo.accuracyM} m` : ""}</>
                              : d.photo.source === "LIVE" ? "📷 Live photo · no GPS fix" : "📎 Uploaded · no location"}
                          </div>
                        )}
                      </div>
                    )}
                    {d.gps && (
                      <div>
                        <small className="muted">GPS</small>
                        <div><a href={`https://maps.google.com/?q=${encodeURIComponent(d.gps)}`} target="_blank" rel="noreferrer">{d.gps}</a></div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
