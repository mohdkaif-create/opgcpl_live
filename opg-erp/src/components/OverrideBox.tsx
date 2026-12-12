"use client";
import { useState } from "react";

/**
 * A repeat survey is refused outright. This is the only way past it: the surveyor says in words
 * why the earlier record is wrong, and the old record is superseded rather than duplicated.
 * Kept shut by default so nobody overrides by habit.
 */
export default function OverrideBox() {
  const [on, setOn] = useState(false);
  return (
    <div className="f full">
      <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
        <input type="checkbox" name="override" value="1" checked={on} onChange={(e) => setOn(e.target.checked)} />
        <span>Override — the earlier survey is wrong, replace it</span>
      </label>
      {on ? (
        <>
          <input className="input" name="overrideReason" placeholder="Reason — meter replaced, earlier reading wrong, house was shut…" style={{ marginTop: 6 }} />
          <div className="small muted" style={{ marginTop: 4 }}>
            The earlier record is not deleted — it is marked superseded and stays readable. The reason goes to the audit trail.
          </div>
        </>
      ) : (
        <div className="small muted" style={{ marginTop: 4 }}>
          One survey per meter. To take another, tick this and write the reason.
        </div>
      )}
    </div>
  );
}
