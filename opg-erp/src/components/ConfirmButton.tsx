"use client";
import { useTransition } from "react";

/** Button that runs a server action after a browser confirmation. Optional reason prompt. */
export function ConfirmButton({ action, label, confirm, className = "btn sm d", reason }: { action: (reason?: string) => Promise<void>; label: string; confirm: string; className?: string; reason?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className={className} disabled={pending} onClick={() => {
      if (reason) { const r = window.prompt(confirm + "\n\nReason (required):"); if (!r?.trim()) return; start(() => action(r.trim())); }
      else if (window.confirm(confirm)) start(() => action());
    }}>{pending ? "…" : label}</button>
  );
}
