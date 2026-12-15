"use client";

import { useActionState, useRef, useTransition } from "react";
import { addWords, removeWord, type FormState } from "./actions";

export function WordsCard({ projectId, words, canEdit, voice }: { projectId: string; words: string[]; canEdit: boolean; voice: boolean }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [state, action, adding] = useActionState<FormState, FormData>(async (prev, form) => {
    const r = await addWords(projectId, prev, form);
    if (r.ok) formRef.current?.reset();
    return r;
  }, {});
  return (
    <div className="card">
      <h2>Ord appen bør kjenne</h2>
      <p className="small muted" style={{ marginTop: 0 }}>
        Akser, kummer, stedsnavn og fagord i dette prosjektet. {voice ? "Gjør at det du snakker inn blir skrevet riktig." : "Brukes når du snakker inn endringer, som kommer snart."}
      </p>
      <div className="chips">
        {words.length ? (
          words.map((w) => (
            <span className="pchip wchip" key={w}>
              {w}
              {canEdit && (
                <button aria-label={`Fjern ${w}`} disabled={pending} onClick={() => start(() => removeWord(projectId, w))}>✕</button>
              )}
            </span>
          ))
        ) : (
          <span className="small muted">Ingen ord ennå.</span>
        )}
      </div>
      {canEdit && (
        <form action={action} ref={formRef} className="row" style={{ marginTop: 12, flexWrap: "nowrap" }}>
          <input name="words" placeholder="F.eks. akse D2, pigging" aria-label="Nye ord, skilt med komma" />
          <button className="secondary" disabled={adding}>Legg til</button>
        </form>
      )}
      {state.error && <p role="alert" className="small" style={{ color: "var(--red)" }}>{state.error}</p>}
    </div>
  );
}
