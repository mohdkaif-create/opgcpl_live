// Decimal comes straight from the Prisma runtime, not through the generated client's
// `export { Prisma }` namespace re-export — that re-export comes through as undefined
// under Webpack on some setups, which broke `new Prisma.Decimal()` at runtime.
import { Decimal } from "@prisma/client/runtime/client";

export type DecVal = Decimal | number | string;

export const D = (v: DecVal | null | undefined) => new Decimal(v ?? 0);
export const round2 = (v: DecVal) => D(v).toDecimalPlaces(2);
export const toNum = (v: DecVal | null | undefined) => Number(v ?? 0);

export function inr(v: DecVal | null | undefined, digits = 0): string {
  return "₹" + toNum(v).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: 2 });
}
export function qty(v: DecVal | null | undefined, digits = 2): string {
  return toNum(v).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Amount in words, Indian numbering (lakh / crore). */
export function inWords(amount: number): string {
  let n = Math.round(amount);
  if (n === 0) return "Zero Rupees Only";
  const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (x: number) => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? " " + a[x % 10] : ""));
  const three = (x: number) => (x > 99 ? a[Math.floor(x / 100)] + " Hundred" + (x % 100 ? " " : "") : "") + (x % 100 ? two(x % 100) : "");
  const parts: string[] = [];
  const cr = Math.floor(n / 1e7); n %= 1e7;
  const lk = Math.floor(n / 1e5); n %= 1e5;
  const th = Math.floor(n / 1e3); n %= 1e3;
  if (cr) parts.push(three(cr) + " Crore");
  if (lk) parts.push(two(lk) + " Lakh");
  if (th) parts.push(two(th) + " Thousand");
  if (n) parts.push(three(n));
  return parts.join(" ") + " Rupees Only";
}

/** Machine form (yyyy-mm-dd) — for date inputs, file names and exports. */
export const isoDate = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "");
/** Reading form (13 Oct 2026) — for everything shown on screen or printed. */
export const fmtDate = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—";
export const fmtDateTime = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : "—";
