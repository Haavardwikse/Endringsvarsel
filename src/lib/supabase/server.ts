import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Supabase-klient for serverkomponenter, server actions og route handlers.
 * Kjører som den innloggede brukeren, så RLS gjelder fullt ut.
 */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient<Database>(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Serverkomponenter kan ikke sette cookies. proxy.ts fornyer økten i stedet.
        }
      },
    },
  });
}

/** Innlogget bruker fra databasen, eller null. Bruker getClaims(), som sjekker signaturen på tokenet. */
export async function getCurrentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) return null;
  const { data: user } = await supabase
    .from("users")
    .select("id, email, name, company_id, is_admin")
    .eq("id", uid)
    .single();
  return user;
}
