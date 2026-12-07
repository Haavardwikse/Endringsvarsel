import { describe, expect, it } from "vitest";
import { hashToken, isTokenShape, newToken } from "./tokens";

describe("tokens", () => {
  it("lager unike tokens med riktig form, og hashen stemmer", () => {
    const a = newToken(), b = newToken();
    expect(a.token).not.toBe(b.token);
    expect(isTokenShape(a.token)).toBe(true);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(a.token)).toBe(a.hash);
  });
  it("avviser tokens med feil form", () => {
    expect(isTokenShape("kort")).toBe(false);
    expect(isTokenShape("a".repeat(42) + "/")).toBe(false);
  });
});
