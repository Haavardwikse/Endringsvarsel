import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-redirect";

/**
 * Hit kommer brukeren etter innlogging med Microsoft, og etter lenken i Supabase sin
 * standard innloggings-e-post. Begge gir en engangskode (?code=) som byttes mot en økt.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("neste"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  // ?error=… uten kode betyr at Microsoft-innloggingen feilet. Ellers er e-postlenken brukt eller utløpt.
  const microsoftFailed = !code && url.searchParams.has("error") && url.searchParams.get("error_code") !== "otp_expired";
  const feil = microsoftFailed ? "microsoft" : "lenke";
  return NextResponse.redirect(new URL(`/logg-inn?feil=${feil}`, url.origin));
}
