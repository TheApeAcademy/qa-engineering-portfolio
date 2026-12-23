import { describe, expect, it } from "vitest";
import { paginate } from "./solution.ts";

const list = Array.from({ length: 23 }, (_, i) => i);

describe("paginate", () => {
  it("returns the first page", () => {
    expect(paginate(list, 1, 10)).toEqual({ items: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], page: 1, totalPages: 3, hasNext: true });
  });
  it("returns the partial last page", () => {
    expect(paginate(list, 3, 10)).toEqual({ items: [20, 21, 22], page: 3, totalPages: 3, hasNext: false });
  });
  it("handles an exact multiple", () => {
    const r = paginate(list.slice(0, 20), 2, 10);
    expect(r.items).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
    expect(r.hasNext).toBe(false);
    expect(r.totalPages).toBe(2);
  });
  it("returns empty beyond the last page and for an empty list", () => {
    expect(paginate(list, 4, 10)).toEqual({ items: [], page: 4, totalPages: 3, hasNext: false });
    expect(paginate([], 1, 10)).toEqual({ items: [], page: 1, totalPages: 0, hasNext: false });
  });
  it("accepts the page size bounds", () => {
    expect(paginate(list, 1, 1).items).toEqual([0]);
    expect(paginate(list, 1, 100).items).toHaveLength(23);
  });
  it("rejects invalid arguments", () => {
    for (const [p, s] of [[0, 10], [-1, 10], [1.5, 10], [1, 0], [1, 101], [1, 2.5], [NaN, 10]] as const) {
      expect(() => paginate(list, p, s), `${p},${s}`).toThrow(RangeError);
    }
  });
  it("returns a new array", () => {
    const r = paginate(list, 1, 100);
    expect(r.items).not.toBe(list);
  });
});
