"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const CONTRACTS = ["NS 8405", "NS 8406", "NS 8407", "NS 8415", "NS 8416", "NS 8417", "Annen"] as const;

const schema = z.object({
  name: z.string().trim().min(1, "Prosjektet må ha et navn").max(200),
  byggherre: z.string().trim().max(200).optional(),
  kontrakt: z.union([z.enum(CONTRACTS), z.literal("")]).optional(),
  contract_sum: z
    .string()
    .trim()
    .transform((s) => s.replace(/\s|kr| /gi, "").replace(",", "."))
    .refine((s) => s === "" || /^\d+(\.\d{1,2})?$/.test(s), "Skriv kontraktssummen med tall")
    .optional(),
});

export type CreateState = { error?: string };

/** Oppretter prosjekt fra skjemaet («Last opp i stedet»). Kontraktslesing med KI kommer i steg 5. */
export async function createProject(_prev: CreateState, form: FormData): Promise<CreateState> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Sjekk feltene" };
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("create_project", {
      p_name: d.name,
      p_byggherre: d.byggherre || undefined,
      p_kontrakt: d.kontrakt || undefined,
      p_contract_sum: d.contract_sum ? Number(d.contract_sum) : undefined,
    });
  if (error || !data) return { error: error?.code === "42501" ? "Du må høre til et firma for å lage prosjekter." : "Kunne ikke opprette prosjektet." };
  redirect(`/p/${data.id}`);
}
