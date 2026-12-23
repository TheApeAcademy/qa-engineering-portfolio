import { describe, expect, it } from "vitest";
import { parseCsvLine } from "./solution.ts";

describe("parseCsvLine", () => {
  it("splits simple fields", () => expect(parseCsvLine("a,b,c")).toEqual(["a", "b", "c"]));
  it("keeps empty fields", () => {
    expect(parseCsvLine("")).toEqual([""]);
    expect(parseCsvLine("a,,b")).toEqual(["a", "", "b"]);
    expect(parseCsvLine("a,")).toEqual(["a", ""]);
    expect(parseCsvLine(",")).toEqual(["", ""]);
  });
  it("handles quoted commas and escaped quotes", () => {
    expect(parseCsvLine('"a,b","say ""hi"""')).toEqual(["a,b", 'say "hi"']);
    expect(parseCsvLine('""')).toEqual([""]);
    expect(parseCsvLine('"",x')).toEqual(["", "x"]);
  });
  it("does not trim spaces", () => expect(parseCsvLine(" a , b ")).toEqual([" a ", " b "]));
  it("rejects malformed quoting", () => {
    for (const bad of ['"abc', 'ab"c', '"ab"c', 'a,"b', '"a""']) {
      expect(() => parseCsvLine(bad), bad).toThrow();
    }
  });
});
