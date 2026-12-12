import type { Tx } from "./db";

/** Financial year label for a date, e.g. 2026-27 (April–March). */
export function fy(d = new Date()): string {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

/** Gap-controlled, concurrency-safe document numbers (row lock on the series). */
export async function nextNumber(tx: Tx, series: string, prefix: string, padLen = 4, perYear = true): Promise<string> {
  const key = perYear ? `${series}:${fy()}` : series;
  const fullPrefix = perYear ? `${prefix}/${fy()}/` : prefix;
  await tx.$executeRaw`INSERT INTO "NumberSeries" ("key", "prefix", "next", "pad") VALUES (${key}, ${fullPrefix}, 1, ${padLen}) ON CONFLICT ("key") DO NOTHING`;
  const rows = await tx.$queryRaw<{ next: number; prefix: string; pad: number }[]>`SELECT "next", "prefix", "pad" FROM "NumberSeries" WHERE "key" = ${key} FOR UPDATE`;
  const r = rows[0];
  await tx.$executeRaw`UPDATE "NumberSeries" SET "next" = "next" + 1 WHERE "key" = ${key}`;
  return r.prefix + String(r.next).padStart(r.pad, "0");
}
