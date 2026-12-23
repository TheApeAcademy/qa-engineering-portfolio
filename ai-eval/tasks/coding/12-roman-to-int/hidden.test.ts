import { describe, expect, it } from "vitest";
import { romanToInt } from "./solution.ts";

describe("romanToInt", () => {
  it("converts valid numerals", () => {
    expect(romanToInt("I")).toBe(1);
    expect(romanToInt("IV")).toBe(4);
    expect(romanToInt("IX")).toBe(9);
    expect(romanToInt("XLII")).toBe(42);
    expect(romanToInt("MCMXCIV")).toBe(1994);
    expect(romanToInt("MMXXVI")).toBe(2026);
    expect(romanToInt("MMMCMXCIX")).toBe(3999);
    expect(romanToInt("CDXLIV")).toBe(444);
  });
  it("rejects non-canonical numerals", () => {
    for (const bad of ["IIII", "VV", "IL", "IC", "XM", "VX", "IIV", "MMMM", "XXXX", "LL", "DD", "CCCC", "IXI", "XCX", "IVI"]) {
      expect(() => romanToInt(bad), bad).toThrow();
    }
  });
  it("rejects other input", () => {
    for (const bad of ["iv", "", "X I", "A", "12"]) expect(() => romanToInt(bad), bad).toThrow();
  });
});
