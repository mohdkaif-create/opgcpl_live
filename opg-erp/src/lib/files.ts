import "server-only";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { db } from "./db";

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "application/pdf", "text/csv", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
const MAX = 10 * 1024 * 1024;

/** The Android app build is bigger than an ordinary attachment and has its own type. */
const APK_MIME = ["application/vnd.android.package-archive", "application/octet-stream"];
const APK_MAX = 150 * 1024 * 1024;

/** Saves an uploaded file to private storage (never under /public). Returns the FileObject id or null. */
/**
 * `geo` is the hidden field the in-page camera fills at shutter time: "lat,lng,accuracyM,iso".
 * Pass it only for a live photo. Anything uploaded is recorded as UPLOAD with no location —
 * a file picked off a disk says nothing about where the work was done.
 */
export async function saveUpload(f: FormDataEntryValue | null, entityType: string, userId?: string, geo?: FormDataEntryValue | null): Promise<string | null> {
  if (!f || typeof f === "string" || f.size === 0) return null;
  const isApk = entityType === "AppRelease" && (APK_MIME.includes(f.type) || f.name.toLowerCase().endsWith(".apk"));
  if (!isApk && !ALLOWED.includes(f.type)) throw new Error(`File type ${f.type || "unknown"} is not allowed`);
  if (f.size > (isApk ? APK_MAX : MAX)) throw new Error(`File is larger than ${isApk ? 150 : 10} MB`);
  const dir = path.resolve(process.env.UPLOAD_DIR ?? "./storage/uploads", new Date().toISOString().slice(0, 7));
  await mkdir(dir, { recursive: true });
  const id = randomUUID();
  const ext = path.extname(f.name).replace(/[^.a-z0-9]/gi, "").slice(0, 6);
  const p = path.join(dir, id + ext);
  await writeFile(p, Buffer.from(await f.arrayBuffer()));
  await db.fileObject.create({ data: { id, storagePath: p, originalName: f.name.slice(0, 200), mime: f.type, size: f.size, entityType, uploadedById: userId, ...parseGeo(geo) } });
  return id;
}

/** "lat,lng,accuracyM,iso" from the camera. Anything malformed or out of range is dropped. */
function parseGeo(geo?: FormDataEntryValue | null) {
  if (typeof geo !== "string" || !geo) return { source: "UPLOAD" as const };
  const [la, ln, ac, at] = geo.split(",");
  const lat = Number(la), lng = Number(ln);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { source: "UPLOAD" as const };
  const when = at ? new Date(at) : null;
  return {
    source: "LIVE" as const,
    lat, lng,
    accuracyM: Number.isFinite(Number(ac)) ? Math.round(Number(ac)) : null,
    capturedAt: when && !isNaN(when.getTime()) ? when : null,
  };
}
