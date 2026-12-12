import { describe, it, expect } from "vitest";
import { saveUpload } from "@/lib/files";
import { db } from "@/lib/db";

const jpeg = () => new File([Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43, 0x00])], "m.jpg", { type: "image/jpeg" });

describe("photo geotagging", () => {
  it("stores the fix that came with a live photo", async () => {
    const id = await saveUpload(jpeg(), "SurveyRecord", undefined, "28.9845,77.7064,12,2026-11-30T09:05:23.657Z");
    const f = await db.fileObject.findUniqueOrThrow({ where: { id: id! } });
    expect(f.source).toBe("LIVE");
    expect(Number(f.lat)).toBeCloseTo(28.9845, 4);
    expect(Number(f.lng)).toBeCloseTo(77.7064, 4);
    expect(f.accuracyM).toBe(12);
    expect(f.capturedAt?.toISOString()).toBe("2026-11-30T09:05:23.657Z");
  });

  it("gives an uploaded file no location at all", async () => {
    const id = await saveUpload(jpeg(), "SurveyRecord");
    const f = await db.fileObject.findUniqueOrThrow({ where: { id: id! } });
    expect(f.source).toBe("UPLOAD");
    expect(f.lat).toBeNull();
    expect(f.lng).toBeNull();
    expect(f.capturedAt).toBeNull();
  });

  it("refuses a geo value that is malformed or out of range", async () => {
    for (const bad of ["", "abc", "999,77,1,x", "28.9845", "28.9845,999,1,x"]) {
      const id = await saveUpload(jpeg(), "SurveyRecord", undefined, bad);
      const f = await db.fileObject.findUniqueOrThrow({ where: { id: id! } });
      expect(f.source, `for ${JSON.stringify(bad)}`).toBe("UPLOAD");
      expect(f.lat, `for ${JSON.stringify(bad)}`).toBeNull();
    }
  });
});
