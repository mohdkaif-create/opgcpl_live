"use server";
import { redirect } from "next/navigation";
import { login } from "@/lib/auth";
import type { ActionState } from "@/lib/forms";

export async function loginAction(_s: ActionState, fd: FormData): Promise<ActionState> {
  const email = String(fd.get("email") ?? ""), password = String(fd.get("password") ?? "");
  if (!email || !password) return { message: "Enter email and password", errors: { ...(email ? {} : { email: "Required" }), ...(password ? {} : { password: "Required" }) } };
  const r = await login(email, password);
  if (!r.ok) return { message: r.error };
  redirect("/");
}
