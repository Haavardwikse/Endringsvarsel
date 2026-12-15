import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/Logo";
import { microsoftLoginEnabled } from "@/lib/features";
import { safeNext } from "@/lib/safe-redirect";
import { signInWithMicrosoft } from "./actions";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Logg inn" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ neste?: string; feil?: string }> }) {
  const { neste, feil } = await searchParams;
  return (
    <main className="join">
      <div className="card">
        <div style={{ marginBottom: 26 }}><Brand /></div>
        <LoginForm next={safeNext(neste)} microsoftAction={microsoftLoginEnabled() ? signInWithMicrosoft : null} microsoftError={feil === "microsoft"} />
        <p className="small muted" style={{ marginBottom: 0 }}>
          Ingen passord å huske. Du forblir innlogget på telefonen. <Link href="/sikkerhet">Sikkerhet og personvern</Link>
        </p>
        <p className="small muted" style={{ marginBottom: 0 }}>
          Nytt firma? <Link className="underline" href="/registrer">Kom i gang</Link>
        </p>
        {feil === "lenke" && (
          <p role="alert" className="small" style={{ color: "var(--red)" }}>
            Innloggingslenken er brukt eller utløpt. Be om en ny.
          </p>
        )}
      </div>
    </main>
  );
}
