import { readFile } from "fs/promises";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

/** Private files are only served to signed-in users (never from /public). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await params;
  const f = await db.fileObject.findUnique({ where: { id } });
  if (!f) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const data = await readFile(f.storagePath);
  return new NextResponse(data, { headers: { "Content-Type": f.mime, "Content-Disposition": `inline; filename="${f.originalName}"`, "Cache-Control": "private, max-age=300" } });
}
