import { createHash, randomBytes } from "node:crypto";

/** Tilfeldig token (32 byte, URL-sikkert). Bare hashen lagres i databasen. */
export function newToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export const hashToken = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");

export const isTokenShape = (t: string) => /^[A-Za-z0-9_-]{43}$/.test(t);
