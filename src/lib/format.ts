// Formatering som i prototypen.
export { formatKr, changeNr } from "./sums";
import { formatKr } from "./sums";

export const kr = (n: number | null | undefined) => (n == null ? "–" : formatKr(n));
export const krS = (n: number) => formatKr(n, { sign: true });
export const signClass = (n: number) => (n < 0 ? "minus" : "plus");

const TZ = "Europe/Oslo";
export const dt = (t: string | Date) =>
  new Date(t).toLocaleDateString("nb-NO", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
export const dtt = (t: string | Date) =>
  new Date(t).toLocaleString("nb-NO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ });

export const initials = (n: string | null | undefined) =>
  (n || "?").split(/\s+/).filter(Boolean).map((w) => w[0]!).slice(0, 2).join("").toUpperCase() || "?";

/** Fast farge per person, laget av e-postadressen. */
export const avatarBackground = (s: string) => {
  let h = 0;
  for (const ch of s || "") h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `linear-gradient(135deg,hsl(${h},70%,58%),hsl(${(h + 40) % 360},75%,48%))`;
};

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Navn, eller et forslag laget av e-postadressen (kari.nilsen@… → Kari Nilsen). */
export const displayName = (u: { name?: string | null; email: string }) =>
  u.name?.trim() ||
  u.email.split("@")[0]!.split(/[._-]+/).filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join(" ");
