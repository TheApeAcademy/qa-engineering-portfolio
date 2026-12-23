import { describe, expect, it } from "vitest";
import { parseDuration } from "./solution.ts";

describe("parseDuration", () => {
  it("parses single units", () => {
    expect(parseDuration("45s")).toBe(45);
    expect(parseDuration("2m")).toBe(120);
    expect(parseDuration("3h")).toBe(10800);
  });
  it("parses combined units", () => {
    expect(parseDuration("1h30m")).toBe(5400);
    expect(parseDuration("2h5s")).toBe(7205);
    expect(parseDuration("1h1m1s")).toBe(3661);
  });
  it("accepts zero", () => expect(parseDuration("0s")).toBe(0));
  it("rejects units out of order or repeated", () => {
    expect(() => parseDuration("30m1h")).toThrow();
    expect(() => parseDuration("1h1h")).toThrow();
  });
  it("rejects empty and unitless input", () => {
    expect(() => parseDuration("")).toThrow();
    expect(() => parseDuration("90")).toThrow();
  });
  it("rejects negatives, decimals, whitespace, uppercase and unknown units", () => {
    for (const bad of ["-5s", "1.5h", "1h 30m", " 1h", "1H", "5d", "h", "1hm"]) {
      expect(() => parseDuration(bad), bad).toThrow();
    }
  });
});
