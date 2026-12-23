import { describe, expect, it } from "vitest";
import { roundHalfEven } from "./solution.ts";

describe("roundHalfEven", () => {
  it("rounds ties to even", () => {
    expect(roundHalfEven("2.675", 2)).toBe("2.68");
    expect(roundHalfEven("2.665", 2)).toBe("2.66");
    expect(roundHalfEven("0.125", 2)).toBe("0.12");
    expect(roundHalfEven("2.5", 0)).toBe("2");
    expect(roundHalfEven("3.5", 0)).toBe("4");
    expect(roundHalfEven("-2.5", 0)).toBe("-2");
  });
  it("rounds above the tie away from zero", () => {
    expect(roundHalfEven("2.6651", 2)).toBe("2.67");
    expect(roundHalfEven("-1.2350001", 2)).toBe("-1.24");
  });
  it("carries through nines", () => {
    expect(roundHalfEven("9.995", 2)).toBe("10.00");
    expect(roundHalfEven("99.96", 1)).toBe("100.0");
  });
  it("pads to the requested decimals", () => {
    expect(roundHalfEven("12", 2)).toBe("12.00");
    expect(roundHalfEven("1.5", 3)).toBe("1.500");
  });
  it("never returns negative zero", () => {
    expect(roundHalfEven("-0.004", 2)).toBe("0.00");
    expect(roundHalfEven("-0.5", 0)).toBe("0");
  });
  it("is exact beyond double precision", () => {
    expect(roundHalfEven("12345678901234567890.125", 2)).toBe("12345678901234567890.12");
  });
  it("rejects bad input", () => {
    for (const bad of ["1e5", "+1", "", "1.", ".5", "abc", "1,5"]) expect(() => roundHalfEven(bad, 2), bad).toThrow();
    expect(() => roundHalfEven("1", -1)).toThrow(RangeError);
    expect(() => roundHalfEven("1", 11)).toThrow(RangeError);
    expect(() => roundHalfEven("1", 1.5)).toThrow(RangeError);
  });
});
