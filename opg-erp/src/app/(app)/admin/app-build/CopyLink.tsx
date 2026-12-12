"use client";
import { useEffect, useState } from "react";

/** Full download address with a copy button. The origin is read after mount so server and browser render the same HTML. */
export default function CopyLink({ path }: { path: string }) {
  const [url, setUrl] = useState(path);
  const [done, setDone] = useState(false);
  useEffect(() => { setUrl(`${window.location.origin}${path}`); }, [path]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setDone(true); window.setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked: the link is still visible to copy by hand */ }
  };
  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <a className="small mono" href={path} target="_blank" rel="noreferrer">{url}</a>
      <button type="button" className="btn sm" onClick={copy}>{done ? "Copied" : "Copy"}</button>
    </span>
  );
}
