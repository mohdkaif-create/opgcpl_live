"use server";
import { saveUpload } from "@/lib/files";
import { MAPS_KEY } from "@/lib/maps";
import { TRACKING_KEY } from "@/lib/tracking";
import { AUTO_POST_KEY } from "@/lib/auto-post";
import { PHOTO_POLICY_KEY } from "@/lib/photo-policy";
import { randomBytes } from "crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, requirePerm } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { ACTIONS, MODULES } from "@/lib/rbac";
import { LISTS, LIST_KEYS, type ListKey } from "@/lib/masters";
import { errMsg, fdObject, optStr, reqStr, strongPassword, zodErrors, type ActionState } from "@/lib/forms";
import { rollbackImport } from "@/server/imports";
import { loadSampleData } from "@/server/sample-data";

const go = (path: string, msg: string, key: "msg" | "err" = "msg"): never => redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}`);
const tempPassword = () => "Opg@" + randomBytes(4).toString("hex");

// ───────── Users ─────────
const UserZ = z.object({ name: reqStr(), email: z.string().trim().toLowerCase().email("Enter a valid email"), phone: optStr, roleId: reqStr("Select role"), password: z.string().optional() });
export async function createUser(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("admin", "create");
  const p = UserZ.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const d = p.data; const pwd = d.password || tempPassword();
  if (!strongPassword(pwd)) return { message: "Password needs 8+ characters with upper case, lower case and a number", errors: { password: "Too weak" } };
  if (await db.user.findUnique({ where: { email: d.email } })) return { message: "This email already has an account", errors: { email: "Duplicate" } };
  const schemeIds = fd.getAll("schemeIds").map(String); const all = fd.get("allSchemes") === "on";
  const nu = await db.user.create({ data: { name: d.name, email: d.email, phone: d.phone, roleId: d.roleId, passwordHash: await hashPassword(pwd), allSchemes: all, viewPersonal: fd.get("viewPersonal") === "on", mustChangePwd: true, schemes: { create: all ? [] : schemeIds.map((schemeId) => ({ schemeId })) } } });
  await audit(u, { action: "CREATE", entityType: "User", entityId: nu.id, summary: `${d.email}` });
  revalidatePath("/admin/users");
  go("/admin/users", `User created. Temporary password: ${pwd} — share it securely; it must be changed at first login.`);
}

export async function resetPassword(id: string) {
  const u = await requirePerm("admin", "edit");
  const pwd = tempPassword();
  const t = await db.user.update({ where: { id }, data: { passwordHash: await hashPassword(pwd), mustChangePwd: true, failedAttempts: 0, lockedUntil: null } });
  await db.session.deleteMany({ where: { userId: id } });
  await audit(u, { action: "PASSWORD_RESET", entityType: "User", entityId: id, summary: t.email });
  go("/admin/users", `Password reset for ${t.email}. Temporary password: ${pwd}`);
}

export async function setUserStatus(id: string, status: "ACTIVE" | "INACTIVE") {
  const u = await requirePerm("admin", "edit");
  if (id === u.id) go("/admin/users", "You cannot deactivate your own account", "err");
  const t = await db.user.update({ where: { id }, data: { status, failedAttempts: 0, lockedUntil: null } });
  if (status === "INACTIVE") await db.session.deleteMany({ where: { userId: id } });
  await audit(u, { action: status === "ACTIVE" ? "ACTIVATE" : "DEACTIVATE", entityType: "User", entityId: id, summary: t.email });
  revalidatePath("/admin/users");
  go("/admin/users", `${t.email} ${status === "ACTIVE" ? "activated" : "deactivated"}`);
}

export async function saveAccess(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("admin", "edit");
  const id = String(fd.get("id")); const roleId = String(fd.get("roleId") ?? "");
  if (!roleId) return { message: "Select role", errors: { roleId: "Required" } };
  const all = fd.get("allSchemes") === "on"; const schemeIds = fd.getAll("schemeIds").map(String);
  if (!all && !schemeIds.length) return { message: "Assign at least one scheme or allow all schemes" };
  const before = await db.user.findUniqueOrThrow({ where: { id }, include: { schemes: true, role: true } });
  if (id === u.id && before.roleId !== roleId) return { message: "You cannot change your own role" };
  // Person-wise rights: the matrix shows role + personal changes; store only what differs from the role.
  // A new role starts clean (the matrix on screen belonged to the old role).
  const roleKeys = new Set((await db.rolePermission.findMany({ where: { roleId }, include: { permission: true } })).map((rp) => `${rp.permission.module}:${rp.permission.action}`));
  const valid = (k: string) => { const [m, a] = k.split(":"); return (MODULES as readonly string[]).includes(m) && (ACTIONS as readonly string[]).includes(a); };
  const useMatrix = fd.get("matrix") === "1" && before.roleId === roleId && fd.get("resetPerms") !== "on";
  const want = new Set(fd.getAll("perm").map(String).filter(valid));
  const overrides = !useMatrix ? [] : [
    ...[...want].filter((k) => !roleKeys.has(k)).map((key) => ({ userId: id, key, allow: true })),
    ...[...roleKeys].filter((k) => valid(k) && !want.has(k)).map((key) => ({ userId: id, key, allow: false })),
  ];
  if (id === u.id && overrides.some((o) => !o.allow && o.key.startsWith("admin:"))) return { message: "You cannot remove admin rights from your own account" };
  const beforeOv = await db.userPermission.findMany({ where: { userId: id } });
  await db.$transaction([db.userScheme.deleteMany({ where: { userId: id } }), db.userPermission.deleteMany({ where: { userId: id } }), db.userPermission.createMany({ data: overrides }), db.user.update({ where: { id }, data: { roleId, allSchemes: all, viewPersonal: fd.get("viewPersonal") === "on", schemes: { create: all ? [] : schemeIds.map((schemeId) => ({ schemeId })) } } })]);
  if (beforeOv.length || overrides.length) await audit(u, { action: "USER_PERMS", entityType: "User", entityId: id, summary: `${before.email}: ${overrides.filter((o) => o.allow).length} extra, ${overrides.filter((o) => !o.allow).length} removed`, before: beforeOv.map((o) => `${o.allow ? "+" : "-"}${o.key}`), after: overrides.map((o) => `${o.allow ? "+" : "-"}${o.key}`) });
  await audit(u, { action: "ACCESS", entityType: "User", entityId: id, summary: before.email, before: { role: before.role.name, schemes: before.schemes.map((s) => s.schemeId), allSchemes: before.allSchemes, viewPersonal: before.viewPersonal }, after: { roleId, schemes: schemeIds, allSchemes: all, viewPersonal: fd.get("viewPersonal") === "on" } });
  revalidatePath("/admin/access");
  go("/admin/access", `Access updated for ${before.email}`);
}

// ───────── Roles ─────────
export async function saveRolePerms(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("admin", "approve");
  const roleId = String(fd.get("roleId"));
  const role = await db.role.findUniqueOrThrow({ where: { id: roleId }, include: { users: { select: { id: true } } } });
  const wanted = new Set(fd.getAll("perm").map(String).filter((k) => { const [m, a] = k.split(":"); return (MODULES as readonly string[]).includes(m) && (ACTIONS as readonly string[]).includes(a); }));
  if (role.users.some((x) => x.id === u.id) && !wanted.has("admin:approve")) return { message: "You cannot remove role-management permission from your own role" };
  const perms = await db.permission.findMany();
  const missing = [...wanted].filter((k) => !perms.some((p) => `${p.module}:${p.action}` === k));
  for (const k of missing) { const [module, action] = k.split(":"); perms.push(await db.permission.create({ data: { module, action } })); }
  const ids = perms.filter((p) => wanted.has(`${p.module}:${p.action}`)).map((p) => p.id);
  const before = await db.rolePermission.findMany({ where: { roleId }, include: { permission: true } });
  await db.$transaction([db.rolePermission.deleteMany({ where: { roleId } }), db.rolePermission.createMany({ data: ids.map((permissionId) => ({ roleId, permissionId })) })]);
  await audit(u, { action: "ROLE_PERMS", entityType: "Role", entityId: roleId, summary: `${role.name}: ${ids.length} permissions`, before: before.map((b) => `${b.permission.module}:${b.permission.action}`), after: [...wanted] });
  revalidatePath("/admin/roles");
  go(`/admin/roles?role=${roleId}`, `Permissions saved for ${role.name} — applies at the users' next request`);
}

export async function createRole(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("admin", "approve");
  const name = String(fd.get("name") ?? "").trim(); const copy = String(fd.get("copyFrom") ?? "");
  if (!name) return { message: "Role name is required", errors: { name: "Required" } };
  if (await db.role.findUnique({ where: { name } })) return { message: "Role exists", errors: { name: "Duplicate" } };
  const src = copy ? await db.rolePermission.findMany({ where: { roleId: copy } }) : [];
  const r = await db.role.create({ data: { name, description: String(fd.get("description") ?? "") || null, permissions: { create: src.map((s) => ({ permissionId: s.permissionId })) } } });
  await audit(u, { action: "CREATE", entityType: "Role", entityId: r.id, summary: name });
  go(`/admin/roles?role=${r.id}`, `Role ${name} created`);
}

// ───────── Schemes ─────────
/** A plain calendar date with a sane year; a six-digit year typed into the date box would save but could not be read back. */
const schemeDate = z.string().trim().optional().transform((v) => v || undefined)
  .refine((v) => !v || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && +v.slice(0, 4) >= 1990 && +v.slice(0, 4) <= 2100), "Enter a valid date (year 1990–2100)");
const SchemeZ = z.object({ code: z.string().trim().regex(/^[A-Z0-9-]{3,15}$/, "3–15 upper-case letters, digits or -"), name: reqStr(), department: optStr, division: optStr, workOrderNo: optStr, agreementValue: z.coerce.number().min(0).default(0), startDate: schemeDate, endDate: schemeDate, location: optStr, managerName: optStr, progress: z.coerce.number().int().min(0).max(100).default(0) });
export async function saveScheme(id: string | null, _s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("admin", id ? "edit" : "create");
  const p = SchemeZ.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const d = p.data;
  const zones = String(fd.get("zones") ?? "").split(/[\n,]/).map((z) => z.trim()).filter(Boolean);
  if (new Set(zones.map((z) => z.toLowerCase())).size !== zones.length) return { message: "Zone names must be unique", errors: { zones: "Duplicate zone" } };
  if (d.startDate && d.endDate && d.endDate < d.startDate) return { message: "Please fix the highlighted fields", errors: { endDate: "End date is before the start date" } };
  const data = { ...d, startDate: d.startDate ? new Date(d.startDate) : null, endDate: d.endDate ? new Date(d.endDate) : null, liveBilling: fd.get("liveBilling") === "on" };
  let sid = id;
  try {
    const dup = await db.scheme.findFirst({ where: { OR: [{ code: d.code }, { name: d.name }], ...(id ? { NOT: { id } } : {}) } });
    if (dup) return { message: "Code or name already used by another scheme", errors: { code: "Duplicate" } };
    await db.$transaction(async (tx) => {
      if (id) {
        const before = await tx.scheme.findUniqueOrThrow({ where: { id }, include: { zones: true } });
        await tx.scheme.update({ where: { id }, data });
        const keep = before.zones.filter((z) => zones.includes(z.name)); const add = zones.filter((z) => !before.zones.some((b) => b.name === z));
        const drop = before.zones.filter((z) => !zones.includes(z.name));
        for (const z of drop) { const used = await tx.measurementEntry.count({ where: { schemeId: id, zone: z.name } }) + await tx.consumer.count({ where: { schemeId: id, zone: z.name } }); if (used) throw new Error(`Zone "${z.name}" is used by ${used} record(s) and cannot be removed`); }
        await tx.zone.deleteMany({ where: { id: { in: drop.map((z) => z.id) } } }); await tx.zone.createMany({ data: add.map((name) => ({ schemeId: id, name })) });
        await audit(u, { action: "UPDATE", entityType: "Scheme", entityId: id, summary: d.name, before: { ...before, zones: before.zones.map((z) => z.name) }, after: { ...data, zones: [...keep.map((z) => z.name), ...add] } }, tx);
      } else {
        const s = await tx.scheme.create({ data: { ...data, zones: { create: zones.map((name) => ({ name })) } } }); sid = s.id;
        if (!u.allSchemes) await tx.userScheme.create({ data: { userId: u.id, schemeId: s.id } });
        await audit(u, { action: "CREATE", entityType: "Scheme", entityId: s.id, summary: `${d.code} ${d.name}` }, tx);
      }
    });
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/admin/schemes");
  go(`/admin/schemes/${sid}`, id ? "Scheme updated" : "Scheme created — assign users in Staff Access Control");
}

export async function setSchemeStatus(id: string, status: "ACTIVE" | "CLOSED", reason?: string) {
  const u = await requirePerm("admin", "approve");
  if (status === "CLOSED" && !reason) go(`/admin/schemes/${id}`, "Reason is required", "err");
  const s = await db.scheme.update({ where: { id }, data: { status } });
  await audit(u, { action: status === "CLOSED" ? "CLOSE" : "REOPEN", entityType: "Scheme", entityId: id, summary: s.name, reason });
  revalidatePath("/admin/schemes");
  go(`/admin/schemes/${id}`, status === "CLOSED" ? "Scheme closed — data is read-only for field entry" : "Scheme reopened");
}

// ───────── Imports ─────────
export async function rollbackBatch(id: string) {
  const u = await requirePerm("measurement", "import");
  try { await rollbackImport(id); await audit(u, { action: "ROLLBACK", entityType: "ImportBatch", entityId: id }); }
  catch (e) { go("/admin/mb-upload", errMsg(e), "err"); }
  revalidatePath("/admin/mb-upload");
  go("/admin/mb-upload", "Batch rolled back — its draft MB rows were removed");
}

// ───────── Drop-down masters (Admin → Masters) ─────────
export async function addValue(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("admin", "edit");
  const list = String(fd.get("list") ?? "");
  const value = String(fd.get("value") ?? "").trim();
  if (!LIST_KEYS.includes(list as ListKey)) return { message: "Unknown list" };
  if (value.length < 1) return { errors: { value: "Enter a value" } };
  if (await db.lookup.findFirst({ where: { list, value } })) return { errors: { value: "That value is already in this list" } };
  await db.lookup.create({ data: { list, value, sortOrder: Number(fd.get("sortOrder")) || 0 } });
  await audit(u, { action: "CREATE", entityType: "Lookup", summary: `${LISTS[list as ListKey].label}: added “${value}”` });
  revalidatePath("/admin/masters");
  return { ok: true, message: "Added" };
}

export async function toggleValue(fd: FormData) {
  const u = await requirePerm("admin", "edit");
  const row = await db.lookup.findUnique({ where: { id: String(fd.get("id")) } });
  if (!row) return;
  await db.lookup.update({ where: { id: row.id }, data: { active: !row.active } });
  await audit(u, { action: "UPDATE", entityType: "Lookup", entityId: row.id, summary: `${row.list}: “${row.value}” ${row.active ? "switched off" : "switched on"}` });
  revalidatePath("/admin/masters");
}

export async function moveValue(fd: FormData) {
  await requirePerm("admin", "edit");
  const row = await db.lookup.findUnique({ where: { id: String(fd.get("id")) } });
  if (!row) return;
  const dir = Number(fd.get("dir")) || 0;
  const rows = await db.lookup.findMany({ where: { list: row.list }, orderBy: [{ sortOrder: "asc" }, { value: "asc" }] });
  const i = rows.findIndex((r) => r.id === row.id), j = i + dir;
  if (j < 0 || j >= rows.length) return;
  await db.$transaction([
    db.lookup.update({ where: { id: rows[i].id }, data: { sortOrder: j } }),
    db.lookup.update({ where: { id: rows[j].id }, data: { sortOrder: i } }),
  ]);
  revalidatePath("/admin/masters");
}

/** Save the software-wide photo and geotagging policy. */
export async function savePhotoPolicy(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("admin", "edit");
  const mode = String(fd.get("mode") ?? "LIVE_ONLY");
  if (!["LIVE_ONLY", "LIVE_OR_UPLOAD", "OFF"].includes(mode)) return { message: "Pick a valid photo mode" };
  const raw = Number(String(fd.get("minAccuracyM") ?? "").trim());
  if (!Number.isFinite(raw) || raw < 0 || raw > 500) return { message: "Enter an accuracy between 0 and 500 metres (0 removes the lock)", errors: { minAccuracyM: "0–500" } };
  const value = { mode, geotag: fd.get("geotag") === "on" || fd.get("geotag") === "true", uploadRoles: fd.getAll("uploadRoles").map(String).filter(Boolean), minAccuracyM: Math.round(raw) };
  await db.setting.upsert({ where: { key: PHOTO_POLICY_KEY }, update: { value }, create: { key: PHOTO_POLICY_KEY, value } });
  await audit(u, { action: "UPDATE", entityType: "Setting", entityId: PHOTO_POLICY_KEY, summary: `photo policy → ${mode}${value.geotag ? ` + geotag ≤${value.minAccuracyM}m` : ""}` });
  revalidatePath("/admin/photo-policy");
  return { ok: true, message: "Photo policy saved. It applies everywhere from now on." };
}

/** Turn the measurement → RA bill → ledger chain on or off. */
export async function saveAutoPost(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("admin", "edit");
  const enabled = fd.get("enabled") === "on" || fd.get("enabled") === "true";
  await db.setting.upsert({ where: { key: AUTO_POST_KEY }, update: { value: { enabled } }, create: { key: AUTO_POST_KEY, value: { enabled } } });
  await audit(u, { action: "UPDATE", entityType: "Setting", entityId: AUTO_POST_KEY, summary: `RA bill auto-post ${enabled ? "on" : "off"}` });
  revalidatePath("/admin/photo-policy");
  return { ok: true, message: enabled ? "RA bills will post to the ledger as soon as they are raised." : "RA bills will wait as drafts." };
}

/** Turn field-staff location sharing on or off, and set how often and how long. */
export async function saveTracking(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("admin", "edit");
  const enabled = fd.get("enabled") === "on" || fd.get("enabled") === "true";
  const everyMinutes = Math.min(60, Math.max(1, Number(fd.get("everyMinutes") ?? 5) || 5));
  const keepDays = Math.min(365, Math.max(1, Number(fd.get("keepDays") ?? 30) || 30));
  const value = { enabled, everyMinutes, keepDays };
  await db.setting.upsert({ where: { key: TRACKING_KEY }, update: { value }, create: { key: TRACKING_KEY, value } });
  await audit(u, { action: "UPDATE", entityType: "Setting", entityId: TRACKING_KEY, summary: `location sharing ${enabled ? `on, every ${everyMinutes} min, kept ${keepDays} d` : "off"}` });
  revalidatePath("/admin/photo-policy");
  return { ok: true, message: enabled ? `Location sharing on — every ${everyMinutes} minutes, kept ${keepDays} days.` : "Location sharing off. No new positions are recorded." };
}

/** Choose the map provider used by the fittings map and field staff location. */
export async function saveMaps(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("admin", "edit");
  const googleKey = String(fd.get("googleKey") ?? "").trim();
  const wanted = String(fd.get("provider") ?? "OSM");
  const style = String(fd.get("style") ?? "roadmap");
  if (wanted === "GOOGLE" && !googleKey) return { message: "Google Maps needs an API key. Paste the key, or choose OpenStreetMap." };
  const value = { provider: wanted === "GOOGLE" ? "GOOGLE" : "OSM", googleKey, style };
  await db.setting.upsert({ where: { key: MAPS_KEY }, update: { value }, create: { key: MAPS_KEY, value } });
  await audit(u, { action: "UPDATE", entityType: "Setting", entityId: MAPS_KEY, summary: `maps → ${value.provider}` });
  revalidatePath("/admin/photo-policy"); revalidatePath("/operations/field-staff"); revalidatePath("/measurement/fittings");
  return { ok: true, message: value.provider === "GOOGLE" ? `Google Maps on (${style}).` : "Using OpenStreetMap." };
}

/** "Load sample data" button — the same additive sample set as `npm run db:sample`. */
export async function loadSample() {
  const u = await requirePerm("admin", "edit");
  let added = 0;
  try { added = await loadSampleData(); } catch (e) { go("/admin/upload", `Sample data could not be loaded: ${errMsg(e)}`, "err"); }
  await audit(u, { action: "CREATE", entityType: "SampleData", entityId: "sample", summary: `Sample data loaded — ${added} record(s) added` });
  revalidatePath("/", "layout");
  go("/admin/upload", added ? `Sample data loaded: ${added} new record(s). Look for "(Sample)" or codes starting S- / SMP-.` : "Sample data is already loaded — nothing new to add.");
}
