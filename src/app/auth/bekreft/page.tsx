import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/Logo";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Logg inn", robots: { index: false } };

/**
 * Siden lenken i innloggings-e-posten peker til.
 * GET endrer ingenting: sikkerhetsfiltre som Outlook Safe Links åpner lenker automatisk,
 * og ville ellers brukt opp lenken før brukeren rakk å trykke. Innloggingen skjer først på knappetrykk.
 */
export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string }> }) {
  const { token_hash } = await searchParams;

  async function confirm(form: FormData) {
    "use server";
    const tokenHash = String(form.get("token_hash") ?? "");
    if (!/^[A-Za-z0-9_-]{10,200}$/.test(tokenHash)) redirect("/logg-inn?feil=lenke");
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
    redirect(error ? "/logg-inn?feil=lenke" : "/");
  }

  return (
    <main className="join">
      <div className="card">
        <div style={{ marginBottom: 26 }}><Brand /></div>
        <h2 style={{ fontSize: 26 }}>Logg inn</h2>
        {token_hash ? (
          <form action={confirm}>
            <input type="hidden" name="token_hash" value={token_hash} />
            <p className="muted" style={{ marginTop: 0 }}>Trykk på knappen for å fullføre innloggingen.</p>
            <button className="big" style={{ width: "100%" }}>Logg inn i Varselvakt</button>
          </form>
        ) : (
          <p className="muted">Lenken er ufullstendig. Gå til <a href="/logg-inn" className="underline">innlogging</a> og be om en ny.</p>
        )}
      </div>
    </main>
  );
}
