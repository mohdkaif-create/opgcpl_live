"use client";
import { useState, useTransition } from "react";
import { previewAction, commitAction } from "@/app/(app)/imports/actions";
import type { ImportKind, Preview } from "@/server/imports";

/** Upload → validate preview (row errors, duplicates) → confirm. Nothing is saved before confirm. */
export default function ImportWizard({ kind, back, schemes, campaigns, columns }: { kind: ImportKind; back: string; schemes?: { id: string; name: string }[]; campaigns?: { id: string; name: string }[]; columns: string[] }) {
  const [pv, setPv] = useState<Preview | null>(null); const [err, setErr] = useState(""); const [pending, start] = useTransition();
  const steps = ["Select file", "Validate preview", "Confirm import"]; const step = pv ? 1 : 0;
  return (
    <div className="card cb">
      <div className="steps">{steps.map((s, i) => <div key={s} className={i < step ? "done" : i === step ? "on" : ""}>{i + 1}. {s}</div>)}</div>
      {err && <div className="note er">{err}</div>}
      {!pv ? (
        <form action={(fd) => start(async () => { setErr(""); const r = await previewAction(kind, fd); if (r.ok) setPv(r.preview); else setErr(r.error); })} className="form c3">
          {schemes && <div className="f"><label>Scheme / project <span className="req">*</span></label><select className="select" name="schemeId" required><option value="">Select…</option>{schemes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>}
          {campaigns && <div className="f"><label>Campaign <span className="req">*</span></label><select className="select" name="campaignId" required><option value="">Select…</option>{campaigns.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>}
          <div className="f"><label>File (.xlsx / .csv) <span className="req">*</span></label><input className="input" type="file" name="file" accept=".csv,.xlsx" required /></div>
          <div className="full small">Expected columns: <span className="mono">{columns.join(" · ")}</span> — <a href={`/api/template/${kind.toLowerCase()}`}>download template</a> · max 10,000 rows</div>
          <div className="full"><button className="btn p" disabled={pending}>{pending ? "Validating…" : "Upload & validate"}</button></div>
        </form>
      ) : (
        <>
          <div className="grid g4" style={{ marginBottom: 12 }}>
            <div className="card kpi"><div className="k">Total rows</div><div className="v">{pv.total}</div></div>
            <div className="card kpi"><div className="k">Valid rows</div><div className="v" style={{ color: "var(--green)" }}>{pv.valid}</div></div>
            <div className="card kpi"><div className="k">Invalid rows</div><div className="v" style={{ color: "var(--red)" }}>{pv.invalid.length}</div></div>
            <div className="card kpi"><div className="k">Duplicates</div><div className="v" style={{ color: "var(--amber)" }}>{pv.duplicates.length}</div><div className="s">never imported</div></div>
          </div>
          {[...pv.invalid, ...pv.duplicates].length > 0 && <div className="tw" style={{ maxHeight: 260, marginBottom: 12 }}><table className="t"><thead><tr><th>Row</th><th>Problem</th></tr></thead><tbody>{[...pv.invalid.map((x) => ({ ...x, t: "rr" })), ...pv.duplicates.map((x) => ({ ...x, t: "" }))].sort((a, b) => a.row - b.row).map((x) => <tr key={x.row + x.error} className={x.t}><td>{x.row}</td><td>{x.error}</td></tr>)}</tbody></table></div>}
          <div className="note i">{pv.valid} valid rows will be imported{kind === "MB" ? " as Draft" : ""}. Invalid and duplicate rows are skipped. Nothing is saved until you confirm{kind === "MB" ? "; an MB batch can be rolled back later" : ""}.</div>
          <div style={{ display: "flex", gap: 8 }}><button className="btn" onClick={() => setPv(null)}>Back</button><button className="btn p" disabled={pending || !pv.valid} onClick={() => start(async () => { const r = await commitAction(kind, pv.batchId, back); if (r && !r.ok) setErr(r.error); })}>{pending ? "Importing…" : `Confirm import (${pv.valid} rows)`}</button></div>
        </>
      )}
    </div>
  );
}
