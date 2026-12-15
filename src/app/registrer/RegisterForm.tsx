"use client";

import Link from "next/link";
import { useActionState } from "react";
import { verifyLoginCode, type LoginState } from "@/app/logg-inn/actions";
import { register, type RegisterState } from "./actions";

export function RegisterForm({ loggedIn }: { loggedIn: boolean }) {
  const [state, action, pending] = useActionState<RegisterState, FormData>(register, {});
  const [codeState, codeAction, verifying] = useActionState<LoginState, FormData>(verifyLoginCode, {
    step: "code",
    email: state.sent ?? "",
  });

  if (state.sent) {
    return (
      <>
        <h2 style={{ fontSize: 26 }}>Sjekk e-posten din</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Vi har sendt en innloggingslenke og en kode til <b>{state.sent}</b>. Trykk på lenken, eller skriv inn koden her.
        </p>
        <form action={(f) => { f.set("email", state.sent!); return codeAction(f); }}>
          <input type="hidden" name="neste" value="/registrer" />
          <label className="f" htmlFor="code" style={{ marginTop: 0 }}>Kode fra e-posten</label>
          <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus />
          {codeState.error && <p role="alert" className="small" style={{ color: "var(--red)" }}>{codeState.error}</p>}
          <button className="big" style={{ width: "100%", marginTop: 12 }} disabled={verifying}>Fortsett</button>
        </form>
      </>
    );
  }

  const v = state.values ?? {};
  return (
    <>
      <h2 style={{ fontSize: 26 }}>Kom i gang med Varselvakt</h2>
      <p className="muted" style={{ marginTop: 0 }}>Gratis prøveperiode. Ingen bindingstid. Byggherrer og alle som bare får e-post, bruker det gratis.</p>
      <form action={action}>
        <label className="f" htmlFor="r-company">Firmanavn</label>
        <input id="r-company" name="company" defaultValue={v.company} required maxLength={200} autoComplete="organization" />
        <label className="f" htmlFor="r-orgnr">Organisasjonsnummer (valgfritt)</label>
        <input id="r-orgnr" name="orgnr" defaultValue={v.orgnr} inputMode="numeric" maxLength={11} />
        <label className="f" htmlFor="r-name">Navnet ditt</label>
        <input id="r-name" name="name" defaultValue={v.name} required maxLength={200} autoComplete="name" />
        {!loggedIn && (
          <>
            <label className="f" htmlFor="r-email">Jobb-e-post</label>
            <input id="r-email" name="email" type="email" defaultValue={v.email} required autoComplete="email" />
          </>
        )}
        <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999, width: 1, height: 1 }} />
        {state.error && <p role="alert" className="small" style={{ color: "var(--red)" }}>{state.error}</p>}
        <button className="big" style={{ width: "100%", marginTop: 16 }} disabled={pending}>{pending ? "Registrerer …" : "Start prøveperioden"}</button>
      </form>
      {!loggedIn && (
        <p className="small muted" style={{ marginBottom: 0 }}>Har du allerede bruker? <Link className="underline" href="/logg-inn">Logg inn</Link></p>
      )}
    </>
  );
}
