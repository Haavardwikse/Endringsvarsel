import { publicEnv } from "@/lib/env";

/**
 * Hvor lenken i innloggings-e-posten sender brukeren etterpå.
 * Med vår egen e-postmal går lenken til /auth/bekreft. Med Supabase sin standardmal går den via
 * Supabase og hit med en engangskode (?code=), som /auth/callback bytter mot en økt.
 */
export const emailRedirectUrl = (next: string) =>
  `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/callback?neste=${encodeURIComponent(next)}`;
