import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/** Hvor gammel en webhook kan være før vi avviser den (beskytter mot gjentatte, stjålne kall). */
export const MAX_AGE_SECONDS = 15 * 60;

const signature = z.object({ timestamp: z.string().regex(/^\d{1,12}$/), token: z.string().min(1).max(200), signature: z.string().regex(/^[0-9a-f]{64}$/) });

export const mailgunWebhook = z.object({
  signature,
  "event-data": z.object({
    event: z.string(),
    severity: z.string().optional(),
    recipient: z.string().optional(),
    timestamp: z.number().optional(),
    message: z.object({ headers: z.object({ "message-id": z.string().optional() }).partial() }).partial().optional(),
    "user-variables": z.record(z.string(), z.unknown()).optional(),
    "delivery-status": z.object({ message: z.string().optional(), description: z.string().optional() }).partial().optional(),
  }),
});
export type MailgunWebhook = z.infer<typeof mailgunWebhook>;

/** Mailgun signerer timestamp + token med HMAC-SHA256 og webhook-nøkkelen. */
export function verifyMailgunSignature(
  sig: { timestamp: string; token: string; signature: string },
  key: string,
  now = Date.now(),
): boolean {
  if (!key) return false;
  const age = Math.abs(now / 1000 - Number(sig.timestamp));
  if (!Number.isFinite(age) || age > MAX_AGE_SECONDS) return false;
  const expected = createHmac("sha256", key).update(sig.timestamp + sig.token).digest();
  const given = Buffer.from(sig.signature, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const tagsSchema = z.object({ change_id: z.uuid(), user_id: z.uuid() });

/** Henter merkelappen vi la på e-posten (v:varselvakt). Mailgun kan levere den som tekst eller som objekt. */
export function readTags(vars: Record<string, unknown> | undefined) {
  let raw = vars?.varselvakt;
  if (typeof raw === "string") {
    try { raw = JSON.parse(raw); } catch { return null; }
  }
  const r = tagsSchema.safeParse(raw);
  return r.success ? r.data : null;
}

/** Message-ID kan komme med eller uten <>. */
export const messageIdVariants = (id: string) => {
  const bare = id.replace(/^<|>$/g, "");
  return [bare, `<${bare}>`];
};

export type MailKind = "delivered" | "opened" | "bounced";

/** Bare permanente feil regnes som «kom ikke frem». Midlertidige feil prøver Mailgun selv på nytt. */
export function classify(event: string, severity?: string): MailKind | null {
  if (event === "delivered") return "delivered";
  if (event === "opened") return "opened";
  if (event === "failed" && severity === "permanent") return "bounced";
  return null;
}
