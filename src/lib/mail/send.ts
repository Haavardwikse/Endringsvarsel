import "server-only";
import { z } from "zod";
import { inboundMailEnabled } from "@/lib/features";

/**
 * Sender én e-post. I produksjon via Mailgun (EU-region), lokalt via Mailpit (http://127.0.0.1:54324).
 * Én e-post per mottaker, slik at lenkene er personlige. Ingen synlige kopimottakere.
 */

/** contentId: vises i selve e-posten med <img src="cid:…"> (små bilder). */
export type Attachment = { filename: string; content: Uint8Array; contentType: string; contentId?: string };

export type OutgoingMail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Vises som «Kari Nilsen via Varselvakt». */
  fromName?: string;
  /** Svar havner på prosjektet, f.eks. fsg@varselvakt.no. */
  replyTo?: string;
  attachments?: Attachment[];
  /** Svarer på en tidligere e-post (In-Reply-To / References). */
  inReplyTo?: string;
  /** Egen merkelapp som kommer tilbake i Mailgun-webhooks (f.eks. endringens id). */
  tags?: Record<string, string>;
};

export type SentMail = { messageId: string };

const FROM_ADDRESS = process.env.MAIL_FROM ?? "varsel@varselvakt.no";
const fromHeader = (name?: string) => {
  const display = name ? `${name.replace(/["<>]/g, "")} via Varselvakt` : "Varselvakt";
  return { display, address: FROM_ADDRESS };
};

const mailgunResponse = z.object({ id: z.string() });

async function sendWithMailgun(m: OutgoingMail): Promise<SentMail> {
  const key = process.env.MAILGUN_API_KEY!;
  const domain = process.env.MAILGUN_DOMAIN;
  if (!domain) throw new Error("MAILGUN_DOMAIN mangler");
  const from = fromHeader(m.fromName);
  const form = new FormData();
  form.set("from", `"${from.display}" <${from.address}>`);
  form.set("to", m.to);
  form.set("subject", m.subject);
  form.set("text", m.text);
  form.set("html", m.html);
  if (m.replyTo) form.set("h:Reply-To", m.replyTo);
  if (m.inReplyTo) {
    form.set("h:In-Reply-To", m.inReplyTo);
    form.set("h:References", m.inReplyTo);
  }
  if (m.tags) form.set("v:varselvakt", JSON.stringify(m.tags));
  for (const a of m.attachments ?? []) {
    // Mailgun bruker filnavnet som Content-ID for «inline».
    form.append(a.contentId ? "inline" : "attachment", new Blob([a.content as BlobPart], { type: a.contentType }), a.contentId ?? a.filename);
  }
  const res = await fetch(`https://api.eu.mailgun.net/v3/${encodeURIComponent(domain)}/messages`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`api:${key}`).toString("base64")}` },
    body: form,
  });
  if (!res.ok) throw new Error(`Mailgun svarte ${res.status}`);
  const { id } = mailgunResponse.parse(await res.json());
  return { messageId: id };
}

async function sendWithMailpit(m: OutgoingMail): Promise<SentMail> {
  const base = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
  const from = fromHeader(m.fromName);
  const messageId = `<${crypto.randomUUID()}@lokal.varselvakt.no>`;
  const res = await fetch(`${base}/api/v1/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      From: { Email: from.address, Name: from.display },
      To: [{ Email: m.to }],
      ReplyTo: m.replyTo ? [{ Email: m.replyTo }] : undefined,
      Subject: m.subject,
      Text: m.text,
      HTML: m.html,
      Headers: {
        "Message-ID": messageId,
        ...(m.inReplyTo ? { "In-Reply-To": m.inReplyTo, References: m.inReplyTo } : {}),
      },
      Attachments: m.attachments?.map((a) => ({
        Filename: a.filename,
        ContentType: a.contentType,
        Content: Buffer.from(a.content).toString("base64"),
        ...(a.contentId ? { ContentID: a.contentId } : {}),
      })),
    }),
  });
  if (!res.ok) throw new Error(`Mailpit svarte ${res.status}`);
  return { messageId };
}

export async function sendMail(m: OutgoingMail): Promise<SentMail> {
  if (process.env.MAILGUN_API_KEY) return sendWithMailgun(m);
  if (process.env.NODE_ENV === "production" && !process.env.MAILPIT_URL) {
    throw new Error("MAILGUN_API_KEY mangler i produksjon");
  }
  return sendWithMailpit(m);
}

/** Prosjektadressen, f.eks. fsg@varselvakt.no. */
export const projectAddress = (code: string) => `${code}@${process.env.PROJECT_MAIL_DOMAIN ?? "varselvakt.no"}`;

/**
 * Hvor svar på e-posten skal havne. Med innkommende e-post: prosjektadressen, så svaret lagres i prosjektet.
 * Uten: rett til personen som sendte, så svaret ikke forsvinner.
 */
export const replyAddress = (code: string, person?: string | null) =>
  inboundMailEnabled() ? projectAddress(code) : (person ?? undefined);
