import "server-only";
import { headers } from "next/headers";
import { db, type Tx } from "./db";
import type { CurrentUser } from "./auth";

type AuditInput = { action: string; entityType: string; entityId?: string | null; summary?: string; before?: unknown; after?: unknown; reason?: string };

const clean = (v: unknown) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x))));

export async function audit(user: CurrentUser | null, a: AuditInput, tx?: Tx) {
  let ip: string | null = null;
  try { ip = (await headers()).get("x-forwarded-for"); } catch { /* outside request */ }
  await (tx ?? db).auditLog.create({
    data: {
      actorId: user?.id, actorEmail: user?.email, action: a.action, entityType: a.entityType, entityId: a.entityId ?? null,
      summary: a.summary, before: clean(a.before), after: clean(a.after), reason: a.reason, ip,
    },
  });
}
