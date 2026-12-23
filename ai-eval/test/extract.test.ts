import { describe, expect, it } from "vitest";
import { extractCode } from "../src/extract.ts";

describe("extractCode", () => {
  it("returns null when there is no code block", () => {
    expect(extractCode("I can't help with that.")).toBeNull();
    expect(extractCode("```ts\n\n```")).toBeNull();
  });
  it("takes a typescript block", () => {
    expect(extractCode("Here:\n```ts\nexport const a = 1;\n```")).toBe("export const a = 1;\n");
    expect(extractCode("```typescript\nexport const a = 1;\n```")).toBe("export const a = 1;\n");
  });
  it("prefers the last block that exports something over a later usage example", () => {
    const reply = "```ts\nexport function f() { return 1; }\n```\nUsage:\n```ts\nconsole.log(f());\n```";
    expect(extractCode(reply)).toBe("export function f() { return 1; }\n");
  });
  it("prefers the final version when the module is shown twice", () => {
    const reply = "```ts\nexport const v = 1;\n```\nFixed:\n```ts\nexport const v = 2;\n```";
    expect(extractCode(reply)).toBe("export const v = 2;\n");
  });
  it("accepts an untagged fence", () => {
    expect(extractCode("```\nexport const a = 1;\n```")).toBe("export const a = 1;\n");
  });
});
