import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { trackingPolicy } from "@/lib/tracking";

/** A field device reporting where it is. Only accepted while tracking is switched on. */
export async function POST(req: Request) {
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ ok: false }, { status: 401 });

  const p = await trackingPolicy();
  if (!p.enabled) return NextResponse.json({ ok: false, reason: "tracking off" });

  const b = (await req.json().catch(() => null)) as { lat?: number; lng?: number; accuracy?: number; source?: string; schemeId?: string; note?: string } | null;
  const lat = Number(b?.lat), lng = Number(b?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json({ ok: false, reason: "bad position" }, { status: 400 });
  }

  await db.fieldLocation.create({
    data: {
      userId: u.id, userEmail: u.email, lat, lng,
      accuracy: Number.isFinite(Number(b?.accuracy)) ? Number(b?.accuracy) : null,
      source: ["PING", "READING", "BILL", "COLLECTION"].includes(String(b?.source)) ? String(b?.source) : "PING",
      schemeId: b?.schemeId || null, note: b?.note?.slice(0, 120) || null,
    },
  });

  // Housekeeping: drop anything past the retention the admin set.
  if (Math.random() < 0.02) {
    await db.fieldLocation.deleteMany({ where: { at: { lt: new Date(Date.now() - p.keepDays * 864e5) } } });
  }
  return NextResponse.json({ ok: true });
}
