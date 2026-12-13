import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";
import type { Action, Module } from "./rbac";

const COOKIE = "opg_session";
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

export const hashPassword = (p: string) => bcrypt.hash(p, 12);
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

export type CurrentUser = {
  id: string; name: string; email: string; role: string; allSchemes: boolean; viewPersonal: boolean;
  schemeIds: string[]; perms: Set<string>; mustChangePwd?: boolean;
};

export async function login(email: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  const generic = { ok: false as const, error: "Invalid email or password" };
  if (!user || user.status !== "ACTIVE") return generic;
  if (user.lockedUntil && user.lockedUntil > new Date())
    return { ok: false, error: `Account locked after ${MAX_FAILED} failed attempts. Try again after ${user.lockedUntil.toLocaleTimeString("en-IN")}.` };
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    const failed = user.failedAttempts + 1;
    await db.user.update({
      where: { id: user.id },
      data: { failedAttempts: failed, lockedUntil: failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null },
    });
    await db.auditLog.create({ data: { actorEmail: user.email, action: "LOGIN_FAILED", entityType: "User", entityId: user.id } });
    return generic;
  }
  const token = randomBytes(32).toString("base64url");
  const days = Number(process.env.SESSION_DAYS ?? 7);
  const h = await headers();
  await db.session.create({
    data: { id: sha(token), userId: user.id, expiresAt: new Date(Date.now() + days * 864e5), ip: h.get("x-forwarded-for") ?? null, userAgent: h.get("user-agent")?.slice(0, 200) ?? null },
  });
  await db.user.update({ where: { id: user.id }, data: { failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } });
  await db.auditLog.create({ data: { actorId: user.id, actorEmail: user.email, action: "LOGIN", entityType: "User", entityId: user.id } });
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: days * 86400 });
  return { ok: true };
}

export async function logout() {
  const c = await cookies();
  const token = c.get(COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: sha(token) } });
  c.delete(COOKIE);
}

/** Role permissions, then the person's own changes: allow adds, deny removes. */
export function effectivePerms(role: string[], overrides: { key: string; allow: boolean }[]): Set<string> {
  const set = new Set(role);
  for (const o of overrides) { if (o.allow) set.add(o.key); else set.delete(o.key); }
  return set;
}

/** Resolves the logged-in user with permissions (once per request). Returns null if not signed in. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({
    where: { id: sha(token) },
    include: { user: { include: { role: { include: { permissions: { include: { permission: true } } } }, schemes: true, permOverrides: true } } },
  });
  if (!s || s.expiresAt < new Date() || s.user.status !== "ACTIVE") return null;
  const u = s.user;
  return {
    id: u.id, name: u.name, email: u.email, role: u.role.name, allSchemes: u.allSchemes, viewPersonal: u.viewPersonal,
    schemeIds: u.schemes.map((x) => x.schemeId), mustChangePwd: u.mustChangePwd,
    perms: effectivePerms(u.role.permissions.map((rp) => `${rp.permission.module}:${rp.permission.action}`), u.permOverrides),
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}

export const can = (u: CurrentUser | null, m: Module, a: Action) => !!u && u.perms.has(`${m}:${a}`);

export class ForbiddenError extends Error {
  constructor(m: string, a: string) { super(`You do not have permission: ${m} → ${a}`); }
}

/** Server-side permission guard. Call at the top of every server action / route handler. */
export async function requirePerm(m: Module, a: Action): Promise<CurrentUser> {
  const u = await requireUser();
  if (!can(u, m, a)) throw new ForbiddenError(m, a);
  return u;
}

/** Guard for pages: redirects to an access-denied page instead of throwing. */
export async function pagePerm(m: Module, a: Action = "view"): Promise<CurrentUser> {
  const u = await requireUser();
  if (!can(u, m, a)) redirect(`/denied?need=${m}:${a}`);
  return u;
}
