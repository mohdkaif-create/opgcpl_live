"use client";
import { useState, type ReactNode } from "react";

/** Street map by default; the schematic plot is there for sites with no internet. */
export default function MapToggle({ live, schematic }: { live: ReactNode; schematic: ReactNode }) {
  const [mode, setMode] = useState<"live" | "plot">("live");
  return (
    <>
      <div className="tb no-print" style={{ borderTop: 0 }}>
        <div className="pill-tabs">
          <button type="button" className={mode === "live" ? "on" : ""} onClick={() => setMode("live")}>Street map</button>
          <button type="button" className={mode === "plot" ? "on" : ""} onClick={() => setMode("plot")}>Schematic plot</button>
        </div>
      </div>
      {mode === "live" ? live : schematic}
    </>
  );
}
