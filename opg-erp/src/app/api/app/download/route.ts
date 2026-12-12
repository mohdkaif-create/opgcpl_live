import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { NextResponse } from "next/server";
import { Readable } from "stream";
import { db } from "@/lib/db";
import { appRelease, bundledApk } from "@/lib/app-release";

export const dynamic = "force-dynamic";

const send = (file: string, size: number, version: string) =>
  new NextResponse(Readable.toWeb(createReadStream(file)) as unknown as ReadableStream, {
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Length": String(size),
      "Content-Disposition": `attachment; filename="opg-erp-${version}.apk"`,
      "Cache-Control": "no-store",
    },
  });

/** Serves the Android app. Public on purpose — staff install it before they can sign in.
 *  The build an admin published wins; until there is one, the APK that ships with the source is served. */
export async function GET() {
  const rel = await appRelease();
  if (rel) {
    const f = await db.fileObject.findUnique({ where: { id: rel.fileId } });
    if (f) {
      try { await stat(f.storagePath); return send(f.storagePath, f.size, rel.version); } catch { /* fall back below */ }
    }
  }
  const b = bundledApk();
  if (b) return send(b.path, b.size, b.version);
  return NextResponse.json({ error: "No app build is available yet — publish one at Admin → Android App" }, { status: 404 });
}
