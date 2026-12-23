import { describe, expect, it } from "vitest";
import { formatNaira } from "./solution.ts";

describe("formatNaira", () => {
  it("formats ordinary amounts", () => {
    expect(formatNaira(123456)).toBe("₦1,234.56");
    expect(formatNaira(5)).toBe("₦0.05");
    expect(formatNaira(100)).toBe("₦1.00");
    expect(formatNaira(100000000)).toBe("₦1,000,000.00");
  });
  it("formats negatives with the sign first", () => {
    expect(formatNaira(-250)).toBe("-₦2.50");
    expect(formatNaira(-123456789)).toBe("-₦1,234,567.89");
  });
  it("never prints negative zero", () => {
    expect(formatNaira(0)).toBe("₦0.00");
    expect(formatNaira(-0)).toBe("₦0.00");
  });
  it("is exact at the largest safe integer", () => {
    expect(formatNaira(Number.MAX_SAFE_INTEGER)).toBe("₦90,071,992,547,409.91");
    expect(formatNaira(9007199254740007)).toBe("₦90,071,992,547,400.07");
    expect(formatNaira(-9007199254740112)).toBe("-₦90,071,992,547,401.12");
  });
  it("rejects non-integers and unsafe numbers", () => {
    for (const bad of [1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => formatNaira(bad), String(bad)).toThrow(RangeError);
    }
  });
});
