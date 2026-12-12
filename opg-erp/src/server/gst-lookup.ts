"use server";
import { requirePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseGstin } from "@/lib/gst";

export type GstLookup = {
  error?: string; gstin?: string; state?: string | null; pan?: string;
  name?: string; tradeName?: string; address?: string; status?: string;
  source: "offline" | "api"; apiNote?: string; existing?: { id: string; name: string } | null;
};

/** Pull the first non-empty string among likely keys of common GST API responses. */
function pick(o: unknown, paths: string[]): string | undefined {
  for (const p of paths) {
    let v: unknown = o;
    for (const k of p.split(".")) v = v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined;
    if (typeof v === "string" && v.trim()) return v.trim();
  }
}

function joinAddr(a: unknown): string | undefined {
  if (!a || typeof a !== "object") return typeof a === "string" ? a : undefined;
  const r = a as Record<string, unknown>;
  const parts = ["bno", "flno", "bnm", "st", "loc", "city", "dst", "stcd", "pncd"].map((k) => r[k]).filter((x) => typeof x === "string" && x.trim());
  return parts.length ? parts.join(", ") : undefined;
}

/**
 * GSTIN → party details. State and PAN come from the number itself.
 * Legal name and address come only from a GST API the company configures
 * (GST_LOOKUP_URL, optional GST_LOOKUP_KEY); nothing is guessed.
 */
export async function lookupGstin(raw: string): Promise<GstLookup> {
  await requirePerm("accounts", "create");
  const p = parseGstin(raw);
  if (!p.ok) return { error: p.error, source: "offline" };
  const existing = await db.party.findFirst({ where: { gstin: p.gstin, deletedAt: null }, select: { id: true, name: true } }).catch(() => null);
  const out: GstLookup = { gstin: p.gstin, state: p.state, pan: p.pan, source: "offline", existing };

  const url = process.env.GST_LOOKUP_URL;
  if (!url) { out.apiNote = "Name and address need a GST API — set GST_LOOKUP_URL in .env to enable"; return out; }
  try {
    const full = url.includes("{gstin}") ? url.replace("{gstin}", p.gstin) : url.replace(/\/?$/, "/") + p.gstin;
    const key = process.env.GST_LOOKUP_KEY;
    const res = await fetch(full, {
      headers: key ? { Authorization: `Bearer ${key}`, "x-api-key": key, Accept: "application/json" } : { Accept: "application/json" },
      cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) { out.apiNote = `GST API returned ${res.status} — fill name and address by hand`; return out; }
    const j = await res.json();
    const name = pick(j, ["data.lgnm", "lgnm", "data.legalName", "legalName", "data.legal_name", "taxpayerInfo.lgnm", "result.lgnm"]);
    const trade = pick(j, ["data.tradeNam", "tradeNam", "data.tradeName", "tradeName", "taxpayerInfo.tradeNam", "result.tradeNam"]);
    const addr = pick(j, ["data.address", "address", "data.pradr.adr", "pradr.adr", "taxpayerInfo.pradr.adr"])
      ?? joinAddr((j?.data?.pradr ?? j?.pradr ?? j?.taxpayerInfo?.pradr)?.addr);
    const status = pick(j, ["data.sts", "sts", "data.status", "status", "taxpayerInfo.sts"]);
    if (!name && !trade && !addr) { out.apiNote = "GST API gave no details for this GSTIN"; return out; }
    return { ...out, name, tradeName: trade, address: addr, status, source: "api" };
  } catch {
    out.apiNote = "Could not reach the GST API — fill name and address by hand";
    return out;
  }
}
