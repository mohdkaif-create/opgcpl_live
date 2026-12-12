"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type App = { id: string; label: string };

/** Pick an approved application by typing any part of it — application no., name, mobile or ID proof. */
export default function AppPicker({ apps, selected }: { apps: App[]; selected: string }) {
  const r = useRouter();
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const hits = needle ? apps.filter((a) => a.label.toLowerCase().includes(needle)) : apps;
  return (
    <div style={{ maxWidth: 560, marginBottom: 14, display: "flex", gap: 10, flexWrap: "wrap" }}>
      <div className="f" style={{ flex: "1 1 220px" }}>
        <label>Search application</label>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="App no., name, mobile or ID proof no." />
      </div>
      <div className="f" style={{ flex: "1 1 260px" }}>
        <label>Approved application (optional — fills consumer details)</label>
        <select className="select" value={selected} onChange={(e) => r.push(`/hsc/install${e.target.value ? `?app=${e.target.value}` : ""}`)}>
          <option value="">— Existing HSC / no application —</option>
          {hits.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
        <div className="small muted" style={{ marginTop: 3 }}>{needle ? `${hits.length} of ${apps.length} match` : `${apps.length} approved application(s)`}</div>
      </div>
    </div>
  );
}
