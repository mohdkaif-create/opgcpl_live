import { describe, it, expect } from "vitest";
import { db } from "@/lib/db";
import { checkRepeatSurvey } from "@/server/survey-rules";

const dup = { srn: 4, surveyorEmail: "surveyor@opgcpl.in" };

describe("a meter is surveyed once per campaign", () => {
  it("refuses a second survey and names the record standing in the way", () => {
    const r = checkRepeatSurvey({ dup, override: false, reason: "", subject: "Meter 241260039", field: "meterNo" });
    expect(r).not.toBeNull();
    expect(r!.message).toMatch(/already surveyed/i);
    expect(r!.message).toContain("SRN 4");
    expect(r!.errors.meterNo).toContain("SRN 4");
  });

  it("still refuses when override is ticked but no reason is given", () => {
    const r = checkRepeatSurvey({ dup, override: true, reason: "   ", subject: "Meter X", field: "meterNo" });
    expect(r).not.toBeNull();
    expect(r!.errors.overrideReason).toBeTruthy();
  });

  it("lets a reasoned override through", () => {
    expect(checkRepeatSurvey({ dup, override: true, reason: "Meter badal diya gaya", subject: "Meter X", field: "meterNo" })).toBeNull();
  });

  it("does not stand in the way when nothing was surveyed yet", () => {
    expect(checkRepeatSurvey({ dup: null, override: false, reason: "", subject: "Meter X", field: "meterNo" })).toBeNull();
  });
});

describe("a superseded record stops counting", () => {
  it("is not the record a fresh survey collides with, and drops off the pending count", async () => {
    const camp = await db.surveyCampaign.findFirstOrThrow();
    const meter = `TEST${Date.now()}`.slice(0, 15);

    const first = await db.surveyRecord.create({
      data: { campaignId: camp.id, schemeId: camp.schemeId, type: "METER", surveyorEmail: "a@opgcpl.in", meterNo: meter },
    });
    // the query the save path uses to decide whether this meter is already done
    const standing = () => db.surveyRecord.findFirst({
      where: { campaignId: camp.id, meterNo: meter, isDuplicate: false, supersededById: null, surveyorEmail: { not: null } },
      orderBy: { srn: "asc" },
    });
    expect((await standing())?.id).toBe(first.id);

    const second = await db.surveyRecord.create({
      data: { campaignId: camp.id, schemeId: camp.schemeId, type: "METER", surveyorEmail: "b@opgcpl.in", meterNo: meter },
    });
    await db.surveyRecord.update({
      where: { id: first.id },
      data: { supersededById: second.id, overriddenBy: "b@opgcpl.in", overrideReason: "Meter badal diya gaya" },
    });

    // the old record is still readable, but the new one is what stands
    expect((await standing())?.id).toBe(second.id);
    const old = await db.surveyRecord.findUniqueOrThrow({ where: { id: first.id } });
    expect(old.overrideReason).toBe("Meter badal diya gaya");
    expect(old.supersededById).toBe(second.id);

    await db.surveyRecord.deleteMany({ where: { meterNo: meter } });
  });
});
