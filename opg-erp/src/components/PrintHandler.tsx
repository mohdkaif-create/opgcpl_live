"use client";
import { useEffect } from "react";
export default function PrintHandler() {
  useEffect(() => {
    // A WebView ignores window.print(), so inside the Android app the print button would do
    // nothing at all. The app exposes the phone's own print dialog under this name.
    const app = () => (window as unknown as { OPGApp?: { print?: () => void } }).OPGApp;
    const h = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("[data-print]")) return;
      e.preventDefault();
      const bridge = app();
      if (bridge?.print) bridge.print(); else window.print();
    };
    document.addEventListener("click", h);
    return () => document.removeEventListener("click", h);
  }, []);
  return null;
}
