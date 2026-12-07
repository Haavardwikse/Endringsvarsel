"use client";

import { useActionState } from "react";
import { answer, type ReplyState } from "./actions";

export function AnswerForm({ token, amountLabel }: { token: string; amountLabel: string }) {
  const [state, action, pending] = useActionState<ReplyState, FormData>(answer.bind(null, token), {});
  return (
    <form action={action}>
      <h2>Ditt svar</h2>
      <label className="f" htmlFor="sv-comment">Kommentar <span className="muted" style={{ fontWeight: 400 }}>(må fylles ut ved avvisning)</span></label>
      <textarea id="sv-comment" name="comment" maxLength={2000} placeholder="F.eks. Godkjent under forutsetning av at …" />
      {state.error && <p role="alert" className="small" style={{ color: "var(--red)" }}>{state.error}</p>}
      <div className="row" style={{ marginTop: 16, flexWrap: "nowrap" }}>
        <button className="big green" style={{ flex: 1 }} name="status" value="godkjent" disabled={pending}>Godkjenn {amountLabel}</button>
        <button className="big red" style={{ flex: 1 }} name="status" value="avvist" disabled={pending}>Avvis</button>
      </div>
    </form>
  );
}
