import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-redirect";

describe("safeNext", () => {
  it("godtar interne stier", () => {
    expect(safeNext("/p/123?x=1")).toBe("/p/123?x=1");
  });
  it("avviser eksterne adresser", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "", null, undefined]) {
      expect(safeNext(bad)).toBe("/");
    }
  });
});
