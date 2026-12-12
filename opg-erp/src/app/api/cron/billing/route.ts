import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { runBilling } from "@/server/billing";

/** Scheduled bill run, triggered by the server scheduler. Protected by CRON_SECRET; idempotent (one active bill per reading). */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("x-cron-secret") !== secret) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const r = await db.$transaction((tx) => runBilling(tx, "SCHEDULED", "scheduler"), { timeout: 300000 });
  await db.auditLog.create({ data: { action: "BILL_RUN", entityType: "BillingRun", entityId: r.id, summary: `${r.runNo}: ${r.bills} bills (scheduled)`, actorEmail: "scheduler" } });
  return NextResponse.json({ runNo: r.runNo, readings: r.readings, bills: r.bills, exceptions: r.exceptions });
}
