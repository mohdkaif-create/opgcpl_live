import "server-only";
import { db } from "@/lib/db";

export const MAPS_KEY = "maps.policy";

export type MapsPolicy = {
  /** GOOGLE needs a key; OSM needs nothing and is the fallback. */
  provider: "OSM" | "GOOGLE";
  googleKey: string;
  /** Map style for Google: roadmap / satellite / hybrid / terrain. */
  style: string;
};

export const DEFAULT_MAPS: MapsPolicy = { provider: "OSM", googleKey: "", style: "roadmap" };

export async function mapsPolicy(): Promise<MapsPolicy> {
  const row = await db.setting.findUnique({ where: { key: MAPS_KEY } });
  const v = (row?.value ?? {}) as Partial<MapsPolicy>;
  const googleKey = String(v.googleKey ?? "").trim();
  return {
    // No key, no Google — fall back rather than show a broken grey map.
    provider: v.provider === "GOOGLE" && googleKey ? "GOOGLE" : "OSM",
    googleKey,
    style: ["roadmap", "satellite", "hybrid", "terrain"].includes(String(v.style)) ? String(v.style) : "roadmap",
  };
}
