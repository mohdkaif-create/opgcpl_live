import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePerm } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { saveUpload } from "@/lib/files";
import { APP_RELEASE_KEY } from "@/lib/app-release";

/**
 * Publishing the Android build goes through a route handler, not a server action:
 * server actions cap the request body, and an APK runs to tens of megabytes.
 */
export async function POST(req: Request) {
  const u = await requirePerm("admin", "edit");
  const back = (msg: string, err = false) =>
    // A relative Location: behind a reverse proxy req.url carries the internal host (localhost:3000),
    // and an absolute redirect built from it would send the browser there and lose the session.
    new NextResponse(null, { status: 303, headers: { Location: `/admin/app-build?${err ? "err" : "msg"}=${encodeURIComponent(msg)}` } });

  const fd = await req.formData().catch(() => null);
  if (!fd) return back("Upload failed — try again", true);

  const version = String(fd.get("version") ?? "").trim();
  if (!version) return back("Give the build a version", true);
  const f = fd.get("apk");
  if (!(f instanceof File) || !f.size) return back("Choose the .apk file", true);
  if (!f.name.toLowerCase().endsWith(".apk")) return back("That is not an .apk file", true);

  let fileId: string | null;
  try { fileId = await saveUpload(f, "AppRelease", u.id); }
  catch (e) { return back(e instanceof Error ? e.message : "Could not save the file", true); }
  if (!fileId) return back("Could not save the file", true);

  const value = { fileId, version, notes: String(fd.get("notes") ?? "").trim().slice(0, 500), size: f.size, at: new Date().toISOString() };
  await db.setting.upsert({ where: { key: APP_RELEASE_KEY }, update: { value }, create: { key: APP_RELEASE_KEY, value } });
  await audit(u, { action: "CREATE", entityType: "AppRelease", entityId: fileId, summary: `app ${version} published (${Math.round(f.size / 1048576)} MB)` });

  revalidatePath("/admin/app-build"); revalidatePath("/download");
  return back(`Version ${version} published. Staff can install it from /download.`);
}
