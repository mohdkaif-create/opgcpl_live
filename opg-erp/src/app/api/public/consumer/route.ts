import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/**
 * Public meter lookup for the self-service complaint form.
 * Returns only what the consumer needs to see their own connection confirmed —
 * never the phone number, ID proof or anything else personal.
 */
export async function GET(req: Request) {
  const meter = (new URL(req.url).searchParams.get("meter") ?? "").replace(/\s/g, "");
  if (meter.length < 4) return NextResponse.json({ found: false, error: "Enter at least the last 4 digits of the meter number" }, { status: 400 });

  const hits = await db.consumer.findMany({
    where: { meterNo: { contains: meter, mode: "insensitive" } },
    select: { id: true, code: true, name: true, meterNo: true, address: true, route: true, schemeId: true },
    take: 2,
  });
  if (!hits.length) return NextResponse.json({ found: false, error: "No connection found for that meter number" }, { status: 404 });
  if (hits.length > 1) return NextResponse.json({ found: false, error: "More than one meter matches — type a few more digits" }, { status: 409 });

  const c = hits[0];
  const half = (s: string) => (s.length > 6 ? s.slice(0, Math.ceil(s.length / 2)) + "…" : s);
  return NextResponse.json({
    found: true,
    consumerId: c.id, code: c.code, name: c.name, meterNo: c.meterNo,
    address: half(c.address ?? ""), route: c.route, schemeId: c.schemeId,
  });
}
