import "server-only";
import { cookies } from "next/headers";
import { db } from "./db";
import type { CurrentUser } from "./auth";

const COOKIE = "opg_scheme";

/** Schemes the user may access. */
export async function allowedSchemes(u: CurrentUser) {
  return db.scheme.findMany({ where: u.allSchemes ? {} : { id: { in: u.schemeIds } }, orderBy: { name: "asc" } });
}

/** Currently selected scheme (top bar). Returns null for "All schemes". */
export async function selectedSchemeId(u: CurrentUser): Promise<string | null> {
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v || v === "all") return null;
  if (!u.allSchemes && !u.schemeIds.includes(v)) return null;
  return v;
}

/** Prisma where-fragment restricting rows to the user's scope and the selected scheme. */
export async function schemeWhere(u: CurrentUser): Promise<{ schemeId?: string | { in: string[] } }> {
  const sel = await selectedSchemeId(u);
  if (sel) return { schemeId: sel };
  if (u.allSchemes) return {};
  return { schemeId: { in: u.schemeIds } };
}

/** Throws if the user may not write to this scheme. */
export function assertScheme(u: CurrentUser, schemeId: string) {
  if (!u.allSchemes && !u.schemeIds.includes(schemeId)) throw new Error("You do not have access to this scheme");
}

export const SCHEME_COOKIE = COOKIE;
