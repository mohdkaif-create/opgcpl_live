"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { logout, requireUser } from "@/lib/auth";
import { SCHEME_COOKIE } from "@/lib/scope";

export async function setSchemeAction(id: string) {
  const u = await requireUser();
  const ok = id === "all" || u.allSchemes || u.schemeIds.includes(id);
  (await cookies()).set(SCHEME_COOKIE, ok ? id : "all", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 90 });
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}
