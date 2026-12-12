"use client";
import { useEffect } from "react";

/**
 * Reports this device's position while a live-billing page is open.
 * Rendered only when the admin has tracking switched on, so a staff member is never
 * tracked silently — the page they are on says so in plain words.
 */
export default function LocationPing({ everyMinutes, source = "PING", schemeId }: { everyMinutes: number; source?: string; schemeId?: string }) {
  useEffect(() => {
    if (!navigator.geolocation) return;
    let stopped = false;

    const send = () =>
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (stopped) return;
          void fetch("/api/field-location", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy, source, schemeId }),
            keepalive: true,
          }).catch(() => {});
        },
        () => {}, // permission refused or no fix: stay quiet, the page keeps working
        { enableHighAccuracy: true, maximumAge: 60_000, timeout: 15_000 },
      );

    send();
    const t = setInterval(send, Math.max(1, everyMinutes) * 60_000);
    return () => { stopped = true; clearInterval(t); };
  }, [everyMinutes, source, schemeId]);

  return null;
}
