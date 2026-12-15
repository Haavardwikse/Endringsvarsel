"use client";

import { useActionState, useState, useTransition } from "react";
import { Avatar } from "@/components/Avatar";
import { displayName } from "@/lib/format";
import { addMemberAction, removeMember, setRole, type FormState } from "./actions";

type Member = { id: string; name: string | null; email: string; active: boolean; role: "approver" | "copy"; internal: boolean };

export function MembersCard({ projectId, members, me, canEdit }: { projectId: string; members: Member[]; me: string; canEdit: boolean }) {
  const [pending, start] = useTransition();
  const [state, action, adding] = useActionState<FormState, FormData>(addMemberAction.bind(null, projectId), {});
  const [removeError, setRemoveError] = useState<string | null>(null);
  const approvers = members.filter((m) => m.role === "approver");
  const firstPill = members[0]?.id;

  return (
    <div className="card" data-omvisning="deltakere">
      <h2>Deltakere</h2>
      <p className="small muted" style={{ marginTop: 0 }}>
        Alle får endringsmeldingene på e-post med PDF. Bare <b>godkjennere</b> kan godkjenne.{canEdit && " Trykk på merket for å endre."}
      </p>
      {!approvers.length && (
        <div className="notice warn" style={{ margin: "0 0 8px" }}>
          Ingen har fullmakt til å godkjenne. Merk byggherrens representant som godkjenner.
        </div>
      )}
      {members.map((m) => {
        const name = displayName(m);
        const isApprover = m.role === "approver";
        return (
          <div className="person" key={m.id}>
            <Avatar name={name} email={m.email} />
            <div className="grow" style={{ minWidth: 0 }}>
              <b style={{ fontWeight: 600 }}>{name}</b>
              <div className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                {m.email}{m.internal ? "" : " · ekstern"}
              </div>
            </div>
            {!m.active && <span className="chip s-invitert">Invitert</span>}
            {canEdit ? (
              <button
                className={`rolepill ${isApprover ? "on" : ""}`}
                data-omvisning={m.id === firstPill ? "rolle" : undefined}
                title={isApprover ? "Kan godkjenne. Trykk for å gjøre til kopi." : "Får kopi. Trykk for å gi fullmakt til å godkjenne."}
                disabled={pending}
                aria-label={`${name}: ${isApprover ? "godkjenner" : "kopi"}. Trykk for å bytte.`}
                onClick={() => start(() => setRole(projectId, m.id, isApprover ? "copy" : "approver"))}
              >
                {isApprover ? "Godkjenner" : "Kopi"}
              </button>
            ) : (
              <span className={`rolepill ${isApprover ? "on" : ""}`}>{isApprover ? "Godkjenner" : "Kopi"}</span>
            )}
            {canEdit && m.id !== me && (
              <button
                className="link small"
                style={{ textDecoration: "none", color: "var(--faint)", minWidth: 32, minHeight: 32 }}
                aria-label={`Fjern ${name} fra prosjektet`}
                disabled={pending}
                onClick={() => {
                  if (confirm(`Fjerne ${name} fra prosjektet?`)) {
                    setRemoveError(null);
                    start(async () => {
                      const r = await removeMember(projectId, m.id);
                      if (r.error) setRemoveError(r.error);
                    });
                  }
                }}
              >
                ✕
              </button>
            )}
          </div>
        );
      })}
      {removeError && <p role="alert" className="small" style={{ color: "var(--red)", margin: "6px 0 0" }}>{removeError}</p>}
      {canEdit && (
        <form action={action} style={{ marginTop: 12 }}>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input name="email" type="email" placeholder="navn@firma.no" aria-label="E-post til ny deltaker" required />
            <button disabled={adding}>{adding ? "Legger til …" : "Legg til"}</button>
          </div>
          <div className="row small" style={{ marginTop: 8, gap: 16 }}>
            <label className="row" style={{ gap: 6 }}>
              <input type="checkbox" name="role" value="approver" style={{ width: "auto" }} /> Kan godkjenne
            </label>
            <label className="row" style={{ gap: 6 }}>
              <input type="checkbox" name="internal" style={{ width: "auto" }} /> Kollega i vårt firma
            </label>
          </div>
          {state.error && <p role="alert" className="small" style={{ color: "var(--red)", margin: "6px 0 0" }}>{state.error}</p>}
          {state.message && <p role="status" className="small" style={{ color: "var(--green)", margin: "6px 0 0" }}>{state.message}</p>}
          <p className="small muted" style={{ margin: "6px 0 0" }}>
            Kryss av for «Kan godkjenne» for byggherrens kontaktperson. Kolleger kan også lage og sende endringer.
            Nye får en lenke på e-post for å bli med.
          </p>
        </form>
      )}
    </div>
  );
}
