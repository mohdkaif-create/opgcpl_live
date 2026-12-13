"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * "Processing…" for every click that takes time: links to another page and form submits.
 * Shows a top bar at once and a "Processing…" badge if it takes longer than a moment;
 * hides when the next page arrives, when a form action finishes (busy:done), or after 25 s.
 * Other code can call window.dispatchEvent(new Event("busy:start" | "busy:done")).
 */
export default function Busy() {
  const [on, setOn] = useState(false);
  const [slow, setSlow] = useState(false);
  const timers = useRef<number[]>([]);
  const obs = useRef<MutationObserver | null>(null);
  const btn = useRef<HTMLElement | null>(null);
  const path = usePathname(); const sp = useSearchParams();

  const stop = () => {
    timers.current.forEach(clearTimeout); timers.current = [];
    obs.current?.disconnect(); obs.current = null;
    btn.current?.classList.remove("is-busy"); btn.current = null;
    setOn(false); setSlow(false);
  };
  const start = (b?: HTMLElement | null, watchPage = false) => {
    stop(); setOn(true);
    if (b) { b.classList.add("is-busy"); btn.current = b; }
    timers.current.push(window.setTimeout(() => setSlow(true), 350), window.setTimeout(stop, 25_000));
    // A form that saves without changing the URL: stop once the page content is refreshed.
    if (watchPage) timers.current.push(window.setTimeout(() => {
      const main = document.querySelector("main") ?? document.body;
      obs.current = new MutationObserver(() => stop());
      obs.current.observe(main, { childList: true, subtree: true, characterData: true });
    }, 600));
  };

  useEffect(() => { stop(); }, [path, sp]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.dataset.nobusy !== undefined) return;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
      if (u.pathname === location.pathname && u.search === location.search) return; // same page or #hash
      start(a);
    };
    const submit = (e: SubmitEvent) => {
      const f = e.target as HTMLFormElement;
      if (f.dataset.nobusy !== undefined || f.target === "_blank") return;
      // Server-action forms keep the URL, so watch the page instead; GET filter forms change the URL.
      const act = f.getAttribute("action") ?? ""; const method = (f.getAttribute("method") ?? "get").toLowerCase();
      const serverAction = act.startsWith("javascript:") || method === "post";
      const b = e.submitter as HTMLElement | null;
      // React prevents the browser's own submit for server actions; for other forms a prevented
      // submit means a script handled it on the page, so no "Processing…".
      setTimeout(() => { if (serverAction || !e.defaultPrevented) start(b, serverAction); }, 0);
    };
    const s = () => start(null, true); const d = () => stop();
    document.addEventListener("click", click, true);
    document.addEventListener("submit", submit, true);
    window.addEventListener("busy:start", s); window.addEventListener("busy:done", d); window.addEventListener("pageshow", d);
    return () => { document.removeEventListener("click", click, true); document.removeEventListener("submit", submit, true); window.removeEventListener("busy:start", s); window.removeEventListener("busy:done", d); window.removeEventListener("pageshow", d); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!on) return null;
  return (
    <>
      <div className="busy-bar" />
      {slow && <div className="busy-pill" role="status" aria-live="polite"><span className="busy-spin" /> Processing…</div>}
    </>
  );
}
