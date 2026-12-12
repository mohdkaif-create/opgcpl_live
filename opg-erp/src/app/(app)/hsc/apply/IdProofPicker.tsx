"use client";
import { useState } from "react";

const PROOFS = ["Aadhaar", "Voter ID", "Electricity bill", "Water bill", "Rent agreement", "Ration card"];
const MIN = 1, MAX = 2;
// Both of these establish identity the same way, so the department does not accept them together.
const CLASH = ["Aadhaar", "Voter ID"];

export default function IdProofPicker({ defaultValue = "" }: { defaultValue?: string }) {
  const [sel, setSel] = useState<string[]>(defaultValue ? defaultValue.split(",").map((x) => x.trim()).filter(Boolean) : []);
  const toggle = (p: string) =>
    setSel((s) => {
      if (s.includes(p)) return s.filter((x) => x !== p);
      if (s.length >= MAX) return s;
      if (CLASH.includes(p) && s.some((x) => CLASH.includes(x))) return s;
      return [...s, p];
    });
  const blockedBecauseClash = (p: string) => CLASH.includes(p) && !sel.includes(p) && sel.some((x) => CLASH.includes(x));
  const full = sel.length >= MAX;
  return (
    <div className="f full">
      <label>ID proof type <span className="req">*</span></label>
      <input type="hidden" name="idProofType" value={sel.join(", ")} />
      <div className="chk-grid">
        {PROOFS.map((p) => {
          const off = !sel.includes(p) && (full || blockedBecauseClash(p));
          return (
            <label key={p} className={`chk ${sel.includes(p) ? "on" : ""} ${off ? "off" : ""}`}>
              <input type="checkbox" checked={sel.includes(p)} disabled={off} onChange={() => toggle(p)} />
              <span>{p}</span>
            </label>
          );
        })}
      </div>
      <div className="small muted" style={{ marginTop: 4 }}>
        Choose {MIN} or {MAX}. Aadhaar and Voter ID cannot be given together.
        {sel.length < MIN && <span style={{ color: "var(--red)" }}> — pick at least one.</span>}
      </div>
    </div>
  );
}
