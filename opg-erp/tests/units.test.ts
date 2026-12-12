import { describe, it, expect } from "vitest";
import { dimsForUnit } from "../src/lib/calc";
describe("dimsForUnit", () => {
  it("RMT needs length and nos only", () => expect(dimsForUnit("RMT")).toEqual({ l: true, w: false, d: false, n: true }));
  it("CUM needs all", () => expect(dimsForUnit("Cum")).toEqual({ l: true, w: true, d: true, n: true }));
  it("SQM drops depth", () => expect(dimsForUnit("sqm")).toEqual({ l: true, w: true, d: false, n: true }));
  it("Nos is count only", () => expect(dimsForUnit("Nos.")).toEqual({ l: false, w: false, d: false, n: true }));
  it("unknown shows all", () => expect(dimsForUnit("widget")).toEqual({ l: true, w: true, d: true, n: true }));
});
