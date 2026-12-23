import { describe, expect, it } from "vitest";
import { isValidCardNumber } from "./solution.ts";

describe("isValidCardNumber", () => {
  it("accepts valid numbers", () => {
    expect(isValidCardNumber("4539148803436467")).toBe(true);
    expect(isValidCardNumber("4539 1488 0343 6467")).toBe(true);
    expect(isValidCardNumber("378282246310005")).toBe(true);
    expect(isValidCardNumber("6011111111111117")).toBe(true);
  });
  it("rejects a bad checksum", () => {
    expect(isValidCardNumber("4539148803436468")).toBe(false);
    expect(isValidCardNumber("1234567812345678")).toBe(false);
  });
  it("enforces 12 to 19 digits", () => {
    expect(isValidCardNumber("0")).toBe(false);
    expect(isValidCardNumber("00000000000")).toBe(false);
    expect(isValidCardNumber("000000000000")).toBe(true);
    expect(isValidCardNumber("0000000000000000000")).toBe(true);
    expect(isValidCardNumber("00000000000000000000")).toBe(false);
  });
  it("rejects other characters and bad spacing", () => {
    for (const bad of ["4539-1488-0343-6467", "4539  1488 0343 6467", " 4539148803436467", "4539148803436467 ", "4539\t1488 0343 6467", "453914880343646a", ""]) {
      expect(isValidCardNumber(bad), JSON.stringify(bad)).toBe(false);
    }
  });
});
