import fs from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { can, getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await getCurrentUser();
  if (!u || !can(u, "utilities", "export")) return new Response("Forbidden", { status: 403 });
  const b = await db.backup.findUnique({ where: { id: (await params).id } });
  if (!b || b.status !== "OK") return new Response("Not found", { status: 404 });
  const file = path.join(path.resolve(process.env.BACKUP_DIR ?? "./storage/backups"), path.basename(b.fileName));
  try { const buf = await fs.readFile(file); await audit(u, { action: "EXPORT", entityType: "Backup", entityId: b.id, summary: `Downloaded ${b.fileName}` });
    return new Response(buf, { headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${b.fileName}"` } });
  } catch { return new Response("File missing on server", { status: 404 }); }
}
