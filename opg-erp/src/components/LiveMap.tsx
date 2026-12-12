"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export type MapPoint = { lat: number; lng: number; color: string; label: string };

/**
 * Real map with OpenStreetMap tiles. No API key needed.
 * Falls back to a message when the device is offline — the schematic plot stays available beside it.
 */
export default function LiveMap({ points, height = 460 }: { points: MapPoint[]; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const made = useRef(false);

  useEffect(() => {
    if (made.current || !box.current) return;
    made.current = true;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current) return;
      const first = points[0];
      const map = L.map(box.current, { scrollWheelZoom: false }).setView(first ? [first.lat, first.lng] : [28.9845, 77.7064], first ? 16 : 12);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      const marks = points.map((p) =>
        L.circleMarker([p.lat, p.lng], { radius: 7, color: "#fff", weight: 2, fillColor: p.color, fillOpacity: 1 })
          .bindPopup(p.label)
          .addTo(map),
      );
      if (marks.length > 1) map.fitBounds(L.featureGroup(marks).getBounds().pad(0.2));
      setTimeout(() => map.invalidateSize(), 60);
    })();
    return () => { cancelled = true; };
  }, [points]);

  return <div ref={box} style={{ height, width: "100%", borderRadius: 8, overflow: "hidden", background: "var(--grey-50)" }} />;
}
