"use server";
import { submitQuote } from "@/server/rfp";

export type QuoteState = { ok?: boolean; message?: string; revision?: number; total?: number };

/** Rates submitted by an invited party from the WhatsApp link. No sign-in: the token is the key,
 *  and it is checked again here rather than trusted from the page that rendered the form. */
export async function sendQuote(_s: QuoteState, fd: FormData): Promise<QuoteState> {
  const token = String(fd.get("token") ?? "");
  if (!token) return { message: "This link is not valid" };

  const lines: { lineId: string; rate: number; remark?: string }[] = [];
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith("rate__")) continue;
    const rate = Number(String(v).replace(/,/g, "").trim());
    if (!String(v).trim() || !Number.isFinite(rate) || rate < 0) continue;
    const lineId = k.slice(6);
    lines.push({ lineId, rate, remark: String(fd.get(`remark__${lineId}`) ?? "").trim() || undefined });
  }
  if (!lines.length) return { message: "Enter a rate against at least one item" };

  const num = (k: string) => {
    const n = Number(String(fd.get(k) ?? "").trim());
    return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
  };

  try {
    const r = await submitQuote(token, {
      lines,
      note: String(fd.get("note") ?? "").trim() || undefined,
      validDays: num("validDays"),
      deliveryDays: num("deliveryDays"),
    });
    return { ok: true, revision: r.revision, total: Number(r.total), message: "Your rates have reached us. Thank you." };
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Could not submit — please try again" };
  }
}
