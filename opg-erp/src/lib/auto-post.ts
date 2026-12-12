import type { Tx } from "./db";
import { db } from "./db";

export const AUTO_POST_KEY = "accounts.autoPost";

/**
 * Accounts automation. On (the default), an RA bill raised from approved measurement
 * posts to the ledger the moment it is created — measurement → bill → books, one step.
 * Off, the bill stays a draft and someone posts it by hand.
 */
export async function autoPostOn(tx: Tx = db): Promise<boolean> {
  const row = await tx.setting.findUnique({ where: { key: AUTO_POST_KEY } });
  const v = row?.value as { enabled?: boolean } | undefined;
  return v?.enabled ?? true;
}
