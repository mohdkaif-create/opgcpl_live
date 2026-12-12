import "server-only";
import { db } from "@/lib/db";

/** Last 7 digits of a meter number — the consumer code the department uses. */
export const consumerCodeFromMeter = (meterNo: string | null | undefined) => {
  const digits = String(meterNo ?? "").replace(/\D/g, "");
  return digits.length >= 7 ? digits.slice(-7) : digits;
};

type Tx = { smsMessage: { create(a: object): Promise<unknown> } };

/**
 * Queue an SMS. Nothing is sent until a gateway is configured — the row sits in
 * Utilities → SMS Outbox as QUEUED so staff can see exactly what will go out.
 */
export async function queueSms(
  p: { phone: string; body: string; purpose: string; entityType?: string; entityId?: string },
  tx: Tx = db as unknown as Tx,
) {
  const phone = String(p.phone ?? "").replace(/\D/g, "");
  if (phone.length < 10) return null;
  return tx.smsMessage.create({
    data: { phone: phone.slice(-10), body: p.body.slice(0, 500), purpose: p.purpose, entityType: p.entityType, entityId: p.entityId },
  });
}
