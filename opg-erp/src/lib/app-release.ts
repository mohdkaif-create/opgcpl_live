import "server-only";
import { readdirSync, statSync } from "fs";
import path from "path";
import { db } from "@/lib/db";

export const APP_RELEASE_KEY = "app.release";

export type AppRelease = { fileId: string; version: string; notes: string; size: number; at: string };

/** The Android build currently offered for download, if an admin has uploaded one. */
export async function appRelease(): Promise<AppRelease | null> {
  const row = await db.setting.findUnique({ where: { key: APP_RELEASE_KEY } });
  const v = row?.value as Partial<AppRelease> | undefined;
  return v?.fileId && v.version ? { fileId: v.fileId, version: v.version, notes: v.notes ?? "", size: Number(v.size ?? 0), at: v.at ?? "" } : null;
}

/** The APK that ships with the source (android/opg-erp-<version>.apk, highest version wins).
 *  Offered until an admin publishes a build of their own. */
export function bundledApk(): { path: string; size: number; version: string } | null {
  const dir = path.join(process.cwd(), "android");
  let names: string[] = [];
  try { names = readdirSync(dir).filter((n) => /^opg-erp-[\d.]+\.apk$/i.test(n)); } catch { return null; }
  const ver = (n: string) => n.replace(/^opg-erp-|\.apk$/gi, "");
  names.sort((a, b) => ver(b).localeCompare(ver(a), undefined, { numeric: true }));
  for (const n of names) {
    try { const s = statSync(path.join(dir, n)); if (s.isFile() && s.size > 0) return { path: path.join(dir, n), size: s.size, version: ver(n) }; } catch { /* next */ }
  }
  return null;
}
