"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { hashPassword, requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { strongPassword as strong, type ActionState } from "@/lib/forms";

export async function changePassword(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const cur = String(fd.get("current") ?? ""), next = String(fd.get("next") ?? ""), again = String(fd.get("again") ?? "");
  const user = await db.user.findUniqueOrThrow({ where: { id: u.id } });
  if (!(await bcrypt.compare(cur, user.passwordHash))) return { message: "Current password is wrong", errors: { current: "Wrong password" } };
  if (!strong(next)) return { message: "Use at least 8 characters with upper case, lower case and a number", errors: { next: "Too weak" } };
  if (next !== again) return { message: "Passwords do not match", errors: { again: "Does not match" } };
  if (next === cur) return { message: "New password must be different", errors: { next: "Same as current" } };
  await db.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(next), mustChangePwd: false } });
  await audit(u, { action: "PASSWORD_CHANGE", entityType: "User", entityId: u.id });
  redirect("/?msg=" + encodeURIComponent("Password changed"));
}
