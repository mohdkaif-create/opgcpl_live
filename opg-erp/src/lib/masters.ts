import "server-only";
import { db } from "@/lib/db";
import { LISTS } from "@/lib/master-lists";

export { LISTS } from "@/lib/master-lists";

export type ListKey = keyof typeof LISTS;
export const LIST_KEYS = Object.keys(LISTS) as ListKey[];

/** Active values of one list, in the order the client arranged them. Empty master = empty drop-down: add values at Admin → Drop-down Masters. */
export async function lookup(list: ListKey): Promise<string[]> {
  const rows = await db.lookup.findMany({ where: { list, active: true }, orderBy: [{ sortOrder: "asc" }, { value: "asc" }], select: { value: true } });
  return rows.map((r) => r.value);
}

/** Several lists in one round trip. */
export async function lookups<K extends ListKey>(...keys: K[]): Promise<Record<K, string[]>> {
  const rows = await db.lookup.findMany({ where: { list: { in: keys as string[] }, active: true }, orderBy: [{ sortOrder: "asc" }, { value: "asc" }] });
  return Object.fromEntries(keys.map((k) => [k, rows.filter((r) => r.list === k).map((r) => r.value)])) as Record<K, string[]>;
}

/** Contractors for a picker. */
export const activeContractors = () => db.contractor.findMany({ where: { active: true, deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } });

/** True when the value belongs to the list — used to reject anything not in the master. */
export async function isInList(list: ListKey, value: string) {
  if (!value) return false;
  const values = await lookup(list);
  return values.includes(value);
}
