/** Bare interne stier er lov som «neste»-side etter innlogging. Hindrer åpne videresendinger. */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
