import { describe, expect, it } from "vitest";
import { addBusinessDays } from "./solution.ts";

describe("addBusinessDays", () => {
  it("skips weekends", () => {
    expect(addBusinessDays("2026-12-18", 1)).toBe("2026-12-21");
    expect(addBusinessDays("2026-12-19", 1)).toBe("2026-12-21");
    expect(addBusinessDays("2026-12-14", 5)).toBe("2026-12-21");
    expect(addBusinessDays("2026-12-14", 10)).toBe("2026-12-28");
  });
  it("goes backwards", () => {
    expect(addBusinessDays("2026-12-21", -1)).toBe("2026-12-18");
    expect(addBusinessDays("2026-12-20", -1)).toBe("2026-12-18");
  });
  it("skips holidays", () => {
    expect(addBusinessDays("2026-12-24", 1, ["2026-12-25"])).toBe("2026-12-28");
    expect(addBusinessDays("2026-12-24", 2, ["2026-12-25", "2026-12-28"])).toBe("2026-12-30");
  });
  it("returns the same date for zero", () => {
    expect(addBusinessDays("2026-12-19", 0)).toBe("2026-12-19");
  });
  it("crosses month, year and leap day", () => {
    expect(addBusinessDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addBusinessDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("rejects invalid input", () => {
    expect(() => addBusinessDays("2026-02-30", 1)).toThrow();
    expect(() => addBusinessDays("2026-2-3", 1)).toThrow();
    expect(() => addBusinessDays("2026-12-14T00:00:00Z", 1)).toThrow();
    expect(() => addBusinessDays("2026-12-14", 1.5)).toThrow();
    expect(() => addBusinessDays("2026-12-14", 1, ["2026-13-01"])).toThrow();
  });
});
