import { describe, expect, it } from "vitest";
import { slugify } from "./solution.ts";

describe("slugify", () => {
  it("lowercases and hyphenates", () => expect(slugify("Hello World")).toBe("hello-world"));
  it("removes accents", () => {
    expect(slugify("Café Déjà Vu")).toBe("cafe-deja-vu");
    expect(slugify("Ñandú Über")).toBe("nandu-uber");
  });
  it("collapses separators and trims hyphens", () => {
    expect(slugify("  --Hello,   World!!  ")).toBe("hello-world");
    expect(slugify("a_b.c/d")).toBe("a-b-c-d");
  });
  it("turns & into and", () => {
    expect(slugify("Salt & Pepper")).toBe("salt-and-pepper");
    expect(slugify("R&D")).toBe("r-and-d");
  });
  it("cuts at a word boundary", () => {
    expect(slugify("the quick brown fox", 12)).toBe("the-quick");
    expect(slugify("the quick brown fox", 15)).toBe("the-quick-brown");
    expect(slugify("supercalifragilistic word", 10)).toBe("supercalif");
  });
  it("falls back to untitled", () => {
    expect(slugify("!!!")).toBe("untitled");
    expect(slugify("日本")).toBe("untitled");
    expect(slugify("")).toBe("untitled");
  });
});
