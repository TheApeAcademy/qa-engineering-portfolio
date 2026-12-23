import { describe, expect, it } from "vitest";
import { mergeIntervals } from "./solution.ts";

describe("mergeIntervals", () => {
  it("merges overlaps in unsorted input", () => {
    expect(mergeIntervals([[8, 10], [1, 4], [2, 6]])).toEqual([[1, 6], [8, 10]]);
  });
  it("merges touching intervals", () => {
    expect(mergeIntervals([[1, 3], [3, 5]])).toEqual([[1, 5]]);
  });
  it("keeps separate intervals", () => {
    expect(mergeIntervals([[5, 6], [1, 2]])).toEqual([[1, 2], [5, 6]]);
  });
  it("drops zero-length intervals", () => {
    expect(mergeIntervals([[4, 4], [1, 2]])).toEqual([[1, 2]]);
    expect(mergeIntervals([[1, 5], [3, 3]])).toEqual([[1, 5]]);
    expect(mergeIntervals([[4, 4]])).toEqual([]);
  });
  it("handles empty input and contained intervals", () => {
    expect(mergeIntervals([])).toEqual([]);
    expect(mergeIntervals([[1, 10], [2, 3], [4, 5]])).toEqual([[1, 10]]);
  });
  it("does not mutate the input", () => {
    const input: Array<[number, number]> = [[3, 4], [1, 3]];
    const copy = JSON.parse(JSON.stringify(input));
    mergeIntervals(input);
    expect(input).toEqual(copy);
  });
  it("rejects reversed or non-finite intervals", () => {
    expect(() => mergeIntervals([[5, 1]])).toThrow();
    expect(() => mergeIntervals([[0, Infinity]])).toThrow();
    expect(() => mergeIntervals([[NaN, 1]])).toThrow();
  });
});
