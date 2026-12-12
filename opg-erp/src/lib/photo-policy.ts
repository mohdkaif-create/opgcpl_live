import "server-only";
import { db } from "@/lib/db";

/** How photos may be supplied. Set by an admin, applies everywhere in the software. */
export type PhotoMode = "LIVE_ONLY" | "LIVE_OR_UPLOAD" | "OFF";

export type PhotoPolicy = {
  mode: PhotoMode;
  /** Require a GPS fix to be stored alongside every photo. */
  geotag: boolean;
  /** Who may upload a gallery file even when the mode says live-only. */
  uploadRoles: string[];
  /**
   * The shutter stays locked until the phone's fix is at least this good, in metres. A photo
   * tagged to ±60 m can sit on the wrong street, which is worse than no tag at all. Set it to 0
   * to take the lock off — worth doing if a site turns out to have no sky view and work stalls.
   */
  minAccuracyM: number;
};

export const PHOTO_POLICY_KEY = "photo.policy";
export const DEFAULT_PHOTO_POLICY: PhotoPolicy = { mode: "LIVE_ONLY", geotag: true, uploadRoles: [], minAccuracyM: 10 };

export async function photoPolicy(): Promise<PhotoPolicy> {
  const row = await db.setting.findUnique({ where: { key: PHOTO_POLICY_KEY } });
  const v = (row?.value ?? {}) as Partial<PhotoPolicy>;
  return {
    mode: v.mode ?? DEFAULT_PHOTO_POLICY.mode,
    geotag: v.geotag ?? DEFAULT_PHOTO_POLICY.geotag,
    uploadRoles: Array.isArray(v.uploadRoles) ? v.uploadRoles : [],
    minAccuracyM: typeof v.minAccuracyM === "number" && v.minAccuracyM >= 0 ? v.minAccuracyM : DEFAULT_PHOTO_POLICY.minAccuracyM,
  };
}

/** What this particular user may do right now. */
export async function photoRules(role: string | null | undefined) {
  const p = await photoPolicy();
  const exempt = !!role && p.uploadRoles.includes(role);
  return {
    enabled: p.mode !== "OFF",
    allowUpload: p.mode === "LIVE_OR_UPLOAD" || exempt,
    liveOnly: p.mode === "LIVE_ONLY" && !exempt,
    geotag: p.geotag,
    mode: p.mode,
    minAccuracyM: p.minAccuracyM,
  };
}
