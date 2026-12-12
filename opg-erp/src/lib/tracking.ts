import "server-only";
import { db } from "@/lib/db";

export const TRACKING_KEY = "tracking.policy";

export type TrackingPolicy = {
  /** Off by default — nobody is tracked until an admin turns it on. */
  enabled: boolean;
  /** How often a field device reports its position while a live-billing page is open, in minutes. */
  everyMinutes: number;
  /** Positions older than this are deleted by the cleanup job. */
  keepDays: number;
};

export const DEFAULT_TRACKING: TrackingPolicy = { enabled: false, everyMinutes: 5, keepDays: 30 };

export async function trackingPolicy(): Promise<TrackingPolicy> {
  const row = await db.setting.findUnique({ where: { key: TRACKING_KEY } });
  const v = (row?.value ?? {}) as Partial<TrackingPolicy>;
  return {
    enabled: v.enabled ?? DEFAULT_TRACKING.enabled,
    everyMinutes: Math.min(60, Math.max(1, Number(v.everyMinutes ?? DEFAULT_TRACKING.everyMinutes))),
    keepDays: Math.min(365, Math.max(1, Number(v.keepDays ?? DEFAULT_TRACKING.keepDays))),
  };
}
