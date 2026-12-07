"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { notifyDecision, sendReceipt } from "@/lib/changes";
import { lookupReplyToken } from "@/lib/reply";
import { createAdminClient } from "@/lib/supabase/admin";

export type ReplyState = { error?: string; done?: boolean };

const schema = z.object({
  status: z.enum(["godkjent", "avvist"]),
  comment: z.string().trim().max(2000),
});

/**
 * Registrerer svaret fra bekreftelsessiden. Kjøres bare som POST (server action, med Next sin
 * opprinnelseskontroll mot CSRF). Tokenet sjekkes på nytt her. Første svar gjelder.
 */
export async function answer(token: string, _prev: ReplyState, form: FormData): Promise<ReplyState> {
  const d = schema.safeParse({ status: form.get("status"), comment: form.get("comment") ?? "" });
  if (!d.success) return { error: "Velg godkjenn eller avvis." };
  if (d.data.status === "avvist" && !d.data.comment) return { error: "Skriv kort hvorfor endringen avvises." };

  const r = await lookupReplyToken(token);
  if (!r || r.expired || !r.isApprover) return { error: "Lenken er ikke gyldig lenger." };
  if (r.change.status !== "sendt") {
    refresh();
    return { done: true };
  }

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || h.get("x-real-ip") || null;
  const ua = h.get("user-agent")?.slice(0, 500) ?? null;

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("decide_change", {
    p_change: r.change.id,
    p_decided_by: r.user.id,
    p_status: d.data.status,
    p_comment: d.data.comment,
    p_via: "confirm_page",
    p_ip: ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : undefined,
    p_user_agent: ua ?? undefined,
  });
  if (error || !data) return { error: "Kunne ikke registrere svaret. Prøv igjen." };
  const row = Array.isArray(data) ? data[0] : data;
  await admin.from("reply_tokens").update({ used_at: new Date().toISOString() }).eq("id", r.token.id).is("used_at", null);

  // Bare den som faktisk avgjorde, utløser e-poster.
  if (row.decided_by === r.user.id && row.status === d.data.status) {
    await Promise.allSettled([notifyDecision(r.change.id), sendReceipt(r.change.id)]);
  }
  refresh();
  return { done: true };
}
