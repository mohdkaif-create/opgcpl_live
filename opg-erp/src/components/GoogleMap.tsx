"use client";
import { useEffect, useRef } from "react";
import type { MapPoint } from "./LiveMap";

declare global { interface Window { google?: unknown; __opgMapsLoading?: Promise<void> } }

/** Loads the Google Maps JS API once per page, however many maps are on it. */
function loadGoogle(key: string): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google) return Promise.resolve();
  if (window.__opgMapsLoading) return window.__opgMapsLoading;
  window.__opgMapsLoading = new Promise<void>((ok, fail) => {
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async`;
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => fail(new Error("Google Maps could not be loaded"));
    document.head.appendChild(s);
  });
  return window.__opgMapsLoading;
}

type GMap = { fitBounds(b: unknown, p?: number): void; setCenter(p: unknown): void; setZoom(n: number): void };
type GNS = {
  maps: {
    Map: new (el: HTMLElement, o: Record<string, unknown>) => GMap;
    Marker: new (o: Record<string, unknown>) => { addListener(e: string, f: () => void): void; getPosition(): unknown };
    InfoWindow: new (o: Record<string, unknown>) => { setContent(s: string): void; open(o: Record<string, unknown>): void };
    LatLngBounds: new () => { extend(p: unknown): void };
    SymbolPath: { CIRCLE: unknown };
  };
};

export default function GoogleMap({ points, height = 460, apiKey, style = "roadmap" }: { points: MapPoint[]; height?: number; apiKey: string; style?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const err = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let dead = false;
    loadGoogle(apiKey)
      .then(() => {
        if (dead || !box.current) return;
        const g = window.google as unknown as GNS;
        const first = points[0];
        const map = new g.maps.Map(box.current, {
          center: first ? { lat: first.lat, lng: first.lng } : { lat: 28.9845, lng: 77.7064 },
          zoom: first ? 16 : 12,
          mapTypeId: style,
          streetViewControl: false,
          mapTypeControl: true,
        });
        const info = new g.maps.InfoWindow({});
        const bounds = new g.maps.LatLngBounds();
        points.forEach((p) => {
          const m = new g.maps.Marker({
            position: { lat: p.lat, lng: p.lng }, map,
            icon: { path: g.maps.SymbolPath.CIRCLE, scale: 8, fillColor: p.color, fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 },
          });
          m.addListener("click", () => { info.setContent(`<div style="font:13px system-ui">${p.label}</div>`); info.open({ anchor: m, map }); });
          bounds.extend({ lat: p.lat, lng: p.lng });
        });
        if (points.length > 1) map.fitBounds(bounds, 48);
      })
      .catch(() => { if (err.current) err.current.style.display = "block"; });
    return () => { dead = true; };
  }, [points, apiKey, style]);

  return (
    <div style={{ position: "relative" }}>
      <div ref={box} style={{ height, width: "100%", borderRadius: 8, overflow: "hidden", background: "var(--grey-50)" }} />
      <div ref={err} style={{ display: "none", padding: 12 }} className="small muted">
        Google Maps could not load — check the API key and that Maps JavaScript API is enabled for it. Switch the provider to OpenStreetMap at Admin → Automation &amp; Policy to carry on meanwhile.
      </div>
    </div>
  );
}
