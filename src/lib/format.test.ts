import { describe, expect, it } from "vitest";
import { displayName, initials, plural } from "./format";

describe("format", () => {
  it("lager navn fra e-post når navn mangler", () => {
    expect(displayName({ email: "kari.nilsen@firma.no" })).toBe("Kari Nilsen");
    expect(displayName({ name: "Lise Strand", email: "x@y.no" })).toBe("Lise Strand");
  });
  it("initialer og flertall", () => {
    expect(initials("Ole Hansen")).toBe("OH");
    expect(plural(1, "endring", "endringer")).toBe("1 endring");
    expect(plural(3, "endring", "endringer")).toBe("3 endringer");
  });
});
