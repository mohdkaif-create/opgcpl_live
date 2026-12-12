import { z } from "zod";

export type ActionState = { ok?: boolean; message?: string; errors?: Record<string, string> } | undefined;

export const fdObject = (fd: FormData) => {
  const o: Record<string, string> = {};
  fd.forEach((v, k) => { if (typeof v === "string") o[k] = v.trim(); });
  return o;
};

export function zodErrors(e: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of e.issues) { const k = String(i.path[0] ?? "_"); if (!out[k]) out[k] = i.message; }
  return out;
}

export const optNum = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().nonnegative("Must be zero or more").optional());
export const reqNum = (msg = "Required") => z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number({ message: msg }));
export const reqStr = (msg = "Required") => z.string({ message: msg }).trim().min(1, msg);
export const optStr = z.string().trim().optional().transform((v) => (v ? v : undefined));
export const phone = z.string().trim().regex(/^\d{10}$/, "Enter a 10-digit mobile number");
export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date");

export function errMsg(e: unknown): string {
  if (e instanceof Error) {
    if (e.message.includes("Unique constraint")) return "A record with the same unique value already exists";
    // Database-layer errors carry the whole query; show the cause only, logged in full on the server.
    if (/Invalid `\w*\.?\w+\.\w+\(\)` invocation|prisma\./i.test(e.message)) {
      console.error(e);
      if (e.message.includes("Foreign key constraint")) return "This record is linked to other entries and cannot be changed that way";
      const m = e.message.match(/Argument `(\w+)` must not be null/);
      if (m) return `"${m[1]}" cannot be left blank`;
      return "Could not save — please check the values and try again. If it keeps happening, tell the administrator.";
    }
    return e.message;
  }
  return "Something went wrong";
}
export const strongPassword = (p: string) => p.length >= 8 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p);
