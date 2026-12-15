import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Logger inn en bruker vi allerede har bekreftet på annen måte (gyldig invitasjon, nettopp registrert).
 * Lager en engangslenke på serveren og bruker den straks, uten å sende e-post.
 */
export async function signInVerifiedEmail(email: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) return false;
  const supabase = await createClient();
  const { error: verifyError } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
  return !verifyError;
}
