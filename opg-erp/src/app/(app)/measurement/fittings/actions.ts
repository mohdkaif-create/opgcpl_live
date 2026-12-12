"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePerm } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { assertScheme } from "@/lib/scope";
import { saveUpload } from "@/lib/files";
import { moveStock } from "@/lib/stock";
import { errMsg, fdObject, reqStr, zodErrors, type ActionState } from "@/lib/forms";
import { parseGps } from "@/components/MapSvg";

const S = z.object({ schemeId: reqStr("Select a scheme"), pipeId: reqStr("Pipe ID is required"), node: reqStr("Node is required"), fittingType: reqStr("Select fitting type"), quantity: z.coerce.number().positive("Quantity must be more than 0"), gps: reqStr("Capture GPS location"), godownId: z.string().optional(), itemId: z.string().optional(), remarks: z.string().optional() });

export async function saveFitting(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("measurement", "create");
  const p = S.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const g = parseGps(p.data.gps); if (!g) return { errors: { gps: "Enter as: lat, lng" } };
  try {
    assertScheme(u, p.data.schemeId);
    const photoId = await saveUpload(fd.get("photo"), "Fitting", u.id, fd.get("photo__geo"));
    await db.$transaction(async (tx) => {
      const f = await tx.fitting.create({ data: { schemeId: p.data.schemeId, pipeId: p.data.pipeId, node: p.data.node, fittingType: p.data.fittingType, quantity: p.data.quantity, godownId: p.data.godownId || null, lat: g.lat, lng: g.lng, photoId, remarks: p.data.remarks, createdById: u.id } });
      if (p.data.itemId && p.data.godownId) await moveStock(tx, [{ itemId: p.data.itemId, godownId: p.data.godownId, qty: -p.data.quantity, type: "ISSUE", sourceType: "Fitting", sourceId: f.id, schemeId: p.data.schemeId, note: `Fitting ${p.data.fittingType} at ${p.data.pipeId}/${p.data.node}`, userId: u.id }]);
      await audit(u, { action: "CREATE", entityType: "Fitting", entityId: f.id, after: p.data }, tx);
    });
  } catch (e) { return { message: errMsg(e) }; }
  redirect(`/measurement/fittings?msg=${encodeURIComponent("Fitting saved · pin added to the map")}`);
}
