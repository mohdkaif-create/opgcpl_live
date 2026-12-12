import { describe, it, expect } from "vitest";
import { consumerCodeFromMeter } from "../src/lib/sms";

describe("consumer code from meter number", () => {
  it("takes the last 7 digits", () => expect(consumerCodeFromMeter("98761234567")).toBe("1234567"));
  it("ignores letters and spaces", () => expect(consumerCodeFromMeter("MTR 987-6123 4567")).toBe("1234567"));
  it("returns a short number as it is", () => expect(consumerCodeFromMeter("12345")).toBe("12345"));
  it("handles nothing", () => expect(consumerCodeFromMeter(null)).toBe(""));
});
