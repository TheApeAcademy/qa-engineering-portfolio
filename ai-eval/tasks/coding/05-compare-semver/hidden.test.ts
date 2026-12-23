import { describe, expect, it } from "vitest";
import { compareSemver } from "./solution.ts";

const ordered = ["1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0"];

describe("compareSemver", () => {
  it("compares the core numerically", () => {
    expect(compareSemver("1.10.0", "1.9.0")).toBe(1);
    expect(compareSemver("2.0.0", "10.0.0")).toBe(-1);
    expect(compareSemver("1.2.3", "1.2.3")).toBe(0);
  });
  it("follows the semver.org pre-release example order", () => {
    for (let i = 0; i < ordered.length - 1; i++) {
      expect(compareSemver(ordered[i]!, ordered[i + 1]!), `${ordered[i]} < ${ordered[i + 1]}`).toBe(-1);
      expect(compareSemver(ordered[i + 1]!, ordered[i]!)).toBe(1);
    }
  });
  it("ignores build metadata", () => {
    expect(compareSemver("1.0.0+a", "1.0.0+b")).toBe(0);
    expect(compareSemver("1.0.0-rc.1+build.5", "1.0.0-rc.1")).toBe(0);
  });
  it("rejects invalid versions", () => {
    for (const bad of ["v1.0.0", "1.0", "01.0.0", "1.0.0-01", "1.0.0-", "1.0.0-alpha..1", "a.b.c", ""]) {
      expect(() => compareSemver(bad, "1.0.0"), bad).toThrow();
    }
  });
});
