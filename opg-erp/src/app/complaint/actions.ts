"use server";
import { db } from "@/lib/db";
import { nextNumber } from "@/lib/numbering";
import { queueSms, consumerCodeFromMeter } from "@/lib/sms";
import { isInList } from "@/lib/masters";

export type PublicState = { ok?: boolean; message?: string; complaintNo?: string };

/**
 * Complaint filed by the consumer, from the QR / shared link. No sign-in.
 * It lands in the DDRA Complaint Register with source "Self-service (QR)" like any other.
 */
export async function fileComplaint(_s: PublicState, fd: FormData): Promise<PublicState> {
  const g = (k: string) => String(fd.get(k) ?? "").trim();
  const meterNo = g("meterNo").replace(/\s/g, "");
  const phone = g("phone").replace(/\D/g, "");
  const name = g("name"), address = g("address"), type = g("type"), description = g("description");

  if (!meterNo) return { message: "Enter your meter number" };
  if (phone.length !== 10) return { message: "Enter a 10-digit mobile number" };
  if (!name) return { message: "Enter your name" };
  if (!description) return { message: "Describe the problem" };
  if (type && !(await isInList("COMPLAINT_TYPE", type))) return { message: "Pick a valid complaint type" };

  const consumer = await db.consumer.findFirst({ where: { meterNo: { contains: meterNo, mode: "insensitive" } }, select: { id: true, schemeId: true, code: true, name: true, address: true } });
  if (!consumer) return { message: "No connection found for that meter number. Check the digits and try again." };
  const sch = await db.scheme.findUnique({ where: { id: consumer.schemeId }, select: { code: true, name: true } });
  if (!sch) return { message: "Could not register the complaint. Please call the office." };

  try {
    const no = await db.$transaction(async (tx) => {
      const n = await nextNumber(tx, "CMP:" + sch.code, `CMP/${sch.code.split("-")[0]}`);
      const c = await tx.complaint.create({
        data: {
          complaintNo: n, schemeId: consumer.schemeId, consumerId: consumer.id,
          consumerCode: consumer.code ?? consumerCodeFromMeter(meterNo), meterNo,
          name: name || consumer.name, phone, address: address || consumer.address || "",
          type: type || "Other", source: "Self-service (QR)", priority: "Normal",
          description, status: "OPEN",
          history: [{ at: new Date().toISOString(), by: phone, status: "OPEN", note: "Filed by the consumer (QR / link)" }],
        },
      });
      await queueSms({ phone, body: `Your complaint ${n} is registered. We will update you on this number. - O.P. Gupta Constructions`, purpose: "COMPLAINT_REGISTERED", entityType: "Complaint", entityId: c.id }, tx as never);
      return n;
    });
    return { ok: true, complaintNo: no, message: `Complaint ${no} registered.` };
  } catch {
    return { message: "Could not register the complaint. Please try again, or call the office." };
  }
}
