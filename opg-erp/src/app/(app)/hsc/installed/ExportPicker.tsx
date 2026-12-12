"use client";
import { useRef, useState } from "react";

const COLS = ["SRN", "Timestamp", "User Email", "Scheme Name", "Installed On", "Contractor", "Meter No", "HSC ID", "Contact No", "Consumer Name", "Father/Husband Name", "Address", "Fittings", "Pipe ID", "Start Node", "End Node", "Gender", "ID Proof Type", "ID Proof No", "Num Females", "Num Males", "Religion", "Caste", "Occupation", "Ration Card", "House Category", "Disability", "Status"];

export default function ExportPicker({ query }: { query: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [sel, setSel] = useState<Set<string>>(new Set(["Installed On", "Contractor", "Meter No", "HSC ID", "Consumer Name", "Father/Husband Name", "Address", "Status"]));
  const [to, setTo] = useState("");
  const href = `/api/export/hsc-installed?${query}${query ? "&" : ""}cols=${encodeURIComponent([...sel].join(","))}`;

  // Opens the user's own mail app with the export link filled in. The link needs a sign-in,
  // so it is meant for colleagues who already have an account.
  const share = () => {
    const url = new URL(href, window.location.origin).toString();
    const subject = encodeURIComponent("HSC Installed — Excel export");
    const body = encodeURIComponent(`HSC Installed export (${sel.size} columns, current filters applied):\n\n${url}\n\nSign in to download.`);
    window.location.href = `mailto:${encodeURIComponent(to)}?subject=${subject}&body=${body}`;
  };

  return (
    <>
      <button className="btn" onClick={() => ref.current?.showModal()}>Export / share Excel</button>
      <dialog ref={ref} className="mdl w" style={{ maxWidth: 900, borderRadius: 10 }}>
        <div className="mh"><h3>Export / Share Excel</h3><button className="ib" onClick={() => ref.current?.close()}>✕</button></div>
        <div className="mb">
          <p className="small muted" style={{ marginTop: 0 }}>Current table filters apply to the complete result set; pagination does not limit the export. Personal fields are masked unless you have “View personal data”. Every export is logged.</p>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <button className="btn sm" onClick={() => setSel(new Set(COLS))}>Select all</button>
            <button className="btn sm" onClick={() => setSel(new Set())}>Clear all</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 4 }}>
            {COLS.map((c) => (
              <label key={c} className="small">
                <input type="checkbox" checked={sel.has(c)} onChange={(e) => setSel((s) => { const n = new Set(s); if (e.target.checked) n.add(c); else n.delete(c); return n; })} /> {c}
              </label>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "flex-end", marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
            <div className="f" style={{ flex: 1, margin: 0 }}>
              <label>Share by email</label>
              <input className="input" type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="colleague@opgcpl.in" />
              <div className="small muted" style={{ marginTop: 3 }}>Opens your mail app with the export link. The recipient signs in to download.</div>
            </div>
            <button className="btn" disabled={!to || !sel.size} onClick={share}>Send link</button>
          </div>
        </div>
        <div className="mf">
          <button className="btn" onClick={() => ref.current?.close()}>Cancel</button>
          <a className="btn p" href={href} onClick={() => ref.current?.close()}>Download Excel ({sel.size} columns)</a>
        </div>
      </dialog>
    </>
  );
}
