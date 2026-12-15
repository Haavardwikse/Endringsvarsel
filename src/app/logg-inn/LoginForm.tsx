"use client";

import { useActionState } from "react";
import { sendLoginEmail, verifyLoginCode, type LoginState } from "./actions";

const MicrosoftIcon = () => (
  <svg viewBox="0 0 21 21" width="18" height="18" aria-hidden="true">
    <rect width="10" height="10" fill="#f25022" />
    <rect x="11" width="10" height="10" fill="#7fba00" />
    <rect y="11" width="10" height="10" fill="#00a4ef" />
    <rect x="11" y="11" width="10" height="10" fill="#ffb900" />
  </svg>
);

export function LoginForm({
  next,
  microsoftAction,
  microsoftError,
}: {
  next: string;
  /** null når Microsoft-innlogging ikke er satt opp. Da vises ikke knappen. */
  microsoftAction: ((form: FormData) => Promise<void>) | null;
  microsoftError: boolean;
}) {
  const [state, action, pending] = useActionState<LoginState, FormData>(
    async (prev, form) => (prev.step === "code" && form.has("code") ? verifyLoginCode(prev, form) : sendLoginEmail(prev, form)),
    { step: "email" },
  );

  if (state.step === "code") {
    return (
      <>
        <h2 style={{ fontSize: 26 }}>Sjekk e-posten din</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Hvis <b>{state.email}</b> har en bruker, har vi sendt en innloggingslenke og en kode. Trykk på lenken, eller skriv inn koden her.
        </p>
        <form action={action}>
          <input type="hidden" name="neste" value={next} />
          <label className="f" htmlFor="code" style={{ marginTop: 0 }}>Kode fra e-posten</label>
          <input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            placeholder="123456"
            required
            autoFocus
            aria-describedby={state.error ? "code-error" : undefined}
          />
          {state.error && <p id="code-error" role="alert" className="small" style={{ color: "var(--red)" }}>{state.error}</p>}
          <button className="big" style={{ width: "100%", marginTop: 12 }} disabled={pending}>
            {pending ? "Logger inn …" : "Logg inn"}
          </button>
        </form>
        <p className="small muted" style={{ marginBottom: 0 }}>
          Fikk du ingen e-post? Vent et minutt og sjekk søppelpost. Kommer den ikke, er adressen ikke registrert. Be den som bruker
          Varselvakt i firmaet ditt om en invitasjon, eller <a href="/registrer" className="underline">registrer firmaet</a>.{" "}
          <a href="/logg-inn" className="underline">Prøv en annen adresse</a>
        </p>
      </>
    );
  }

  return (
    <>
      <h2 style={{ fontSize: 26 }}>Logg inn</h2>
      <p className="muted" style={{ marginTop: 0 }}>
        {microsoftAction ? "Bruk jobbkontoen din." : "Skriv inn jobb-e-posten din, så sender vi deg en lenke og en kode. Ingen passord."}
      </p>
      {microsoftAction && (
        <>
          <form action={microsoftAction}>
            <input type="hidden" name="neste" value={next} />
            <button className="ms" type="submit">
              <MicrosoftIcon />
              <span>Fortsett med Microsoft</span>
            </button>
          </form>
          <div className="or"><span>eller</span></div>
        </>
      )}
      {microsoftError && (
        <p role="alert" className="small" style={{ color: "var(--red)" }}>
          Innlogging med Microsoft virker ikke akkurat nå. Bruk e-post i stedet.
        </p>
      )}
      <form action={action} noValidate>
        <label className="f" htmlFor="email" style={{ marginTop: 0 }}>E-post</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={state.email}
          required
          aria-describedby={state.error ? "email-error" : undefined}
        />
        {state.error && <p id="email-error" role="alert" className="small" style={{ color: "var(--red)" }}>{state.error}</p>}
        <button className="big" style={{ width: "100%", marginTop: 12 }} disabled={pending}>
          {pending ? "Sender …" : "Send innloggingslenke"}
        </button>
      </form>
    </>
  );
}
