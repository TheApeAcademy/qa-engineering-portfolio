import { describe, expect, it } from "vitest";
import { normaliseNgPhone } from "./solution.ts";

describe("normaliseNgPhone", () => {
  it("normalises each accepted form", () => {
    expect(normaliseNgPhone("08031234567")).toBe("+2348031234567");
    expect(normaliseNgPhone("+2348031234567")).toBe("+2348031234567");
    expect(normaliseNgPhone("2348031234567")).toBe("+2348031234567");
  });
  it("ignores spaces, hyphens and parentheses", () => {
    expect(normaliseNgPhone("0803 123 4567")).toBe("+2348031234567");
    expect(normaliseNgPhone("+234 (803) 123-4567")).toBe("+2348031234567");
    expect(normaliseNgPhone("0909-876-5432")).toBe("+2349098765432");
  });
  it("accepts every allowed network prefix", () => {
    for (const p of ["70", "80", "81", "90", "91"]) {
      expect(normaliseNgPhone(`0${p}12345678`)).toBe(`+234${p}12345678`);
    }
  });
  it("rejects other prefixes", () => {
    expect(normaliseNgPhone("06031234567")).toBeNull();
    expect(normaliseNgPhone("08231234567")).toBeNull();
  });
  it("rejects wrong lengths, letters, misplaced plus and empty input", () => {
    for (const bad of ["0803123456", "080312345678", "0803123456a", "234+8031234567", "+08031234567", "", "+234803123456", "23408031234567"]) {
      expect(normaliseNgPhone(bad), bad).toBeNull();
    }
  });
});
