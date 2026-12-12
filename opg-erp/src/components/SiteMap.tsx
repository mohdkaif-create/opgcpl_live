import { mapsPolicy } from "@/lib/maps";
import LiveMap, { type MapPoint } from "./LiveMap";
import GoogleMap from "./GoogleMap";

/**
 * The map used everywhere. Google Maps when an admin has saved a key,
 * OpenStreetMap otherwise — so a map always shows, key or no key.
 */
export default async function SiteMap({ points, height = 460 }: { points: MapPoint[]; height?: number }) {
  const m = await mapsPolicy();
  return m.provider === "GOOGLE"
    ? <GoogleMap points={points} height={height} apiKey={m.googleKey} style={m.style} />
    : <LiveMap points={points} height={height} />;
}
