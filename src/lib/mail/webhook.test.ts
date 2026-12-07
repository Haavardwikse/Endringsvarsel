import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { classify, messageIdVariants, readTags, verifyMailgunSignature } from "./webhook";

const key = "test-nokkel";
const sign = (timestamp: string, token: string) => createHmac("sha256", key).update(timestamp + token).digest("hex");
const now = 1_765_000_000_000;
const ts = String(now / 1000);

describe("verifyMailgunSignature", () => {
  it("godtar riktig signatur", () => {
    expect(verifyMailgunSignature({ timestamp: ts, token: "abc", signature: sign(ts, "abc") }, key, now)).toBe(true);
  });
  it("avviser feil nøkkel, endret token og tom nøkkel", () => {
    const s = sign(ts, "abc");
    expect(verifyMailgunSignature({ timestamp: ts, token: "abd", signature: s }, key, now)).toBe(false);
    expect(verifyMailgunSignature({ timestamp: ts, token: "abc", signature: s }, "annen", now)).toBe(false);
    expect(verifyMailgunSignature({ timestamp: ts, token: "abc", signature: s }, "", now)).toBe(false);
  });
  it("avviser gamle kall", () => {
    const old = String(now / 1000 - 3600);
    expect(verifyMailgunSignature({ timestamp: old, token: "abc", signature: sign(old, "abc") }, key, now)).toBe(false);
  });
});

describe("readTags", () => {
  const tags = { change_id: "6f1c1f6e-6d7e-4a43-9c7f-1d2b3c4d5e6f", user_id: "0b9a8c7d-1e2f-4a3b-8c4d-5e6f7a8b9c0d" };
  it("leser tekst og objekt", () => {
    expect(readTags({ varselvakt: JSON.stringify(tags) })).toEqual(tags);
    expect(readTags({ varselvakt: tags })).toEqual(tags);
  });
  it("gir null for søppel", () => {
    expect(readTags(undefined)).toBeNull();
    expect(readTags({ varselvakt: "{ikke json" })).toBeNull();
    expect(readTags({ varselvakt: { change_id: "x", user_id: "y" } })).toBeNull();
  });
});

describe("classify og messageIdVariants", () => {
  it("bare permanente feil er bounce", () => {
    expect(classify("failed", "temporary")).toBeNull();
    expect(classify("failed", "permanent")).toBe("bounced");
    expect(classify("delivered")).toBe("delivered");
    expect(classify("clicked")).toBeNull();
  });
  it("håndterer <>", () => {
    expect(messageIdVariants("<a@b>")).toEqual(["a@b", "<a@b>"]);
    expect(messageIdVariants("a@b")).toEqual(["a@b", "<a@b>"]);
  });
});
