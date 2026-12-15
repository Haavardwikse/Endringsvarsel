"use client";

import { useActionState, useState, useTransition } from "react";
import { Modal } from "@/components/Modal";
import { answerAsApprover, registerDecision, resendChange } from "../actions";

export function RegisterDecision({ projectId, changeId, people }: { projectId: string; changeId: string; people: { id: string; name: string; approver: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"godkjent" | "avvist">("godkjent");
  const [state, action, pending] = useActionState(async (prev: { error?: string }, form: FormData) => {
    const r = await registerDecision(projectId, changeId, prev, form);
    if (!r.error) setOpen(false);
    return r;
  }, {});
  const first = people.find((p) => p.approver) ?? people[0];
  return (
    <>
      <button className="secondary" data-omvisning="registrer-svar" onClick={() => setOpen(true)}>Registrer svar fra telefon eller møte</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Registrer svar">
        <p className="small muted" style={{ marginTop: 0 }}>Hvis byggherren svarte på telefon eller i møte. Alle i prosjektet får beskjed.</p>
        <form action={action}>
          <input type="hidden" name="status" value={status} />
          <label className="f" htmlFor="rd-who">Hvem svarte?</label>
          <select id="rd-who" name="decided_by" defaultValue={first?.id}>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.approver ? " (godkjenner)" : ""}</option>)}
          </select>
          <label className="f">Svar</label>
          <div className="seg" role="group" aria-label="Svar">
            <button type="button" className={status === "godkjent" ? "on" : ""} aria-pressed={status === "godkjent"} onClick={() => setStatus("godkjent")}>Godkjent</button>
            <button type="button" className={status === "avvist" ? "on" : ""} aria-pressed={status === "avvist"} onClick={() => setStatus("avvist")}>Avvist</button>
          </div>
          <label className="f" htmlFor="rd-comment">Kommentar{status === "avvist" ? "" : " (valgfritt)"}</label>
          <textarea id="rd-comment" name="comment" placeholder="F.eks. Godkjent muntlig på byggemøte 12" required={status === "avvist"} />
          {state.error && <p role="alert" className="small" style={{ color: "var(--red)" }}>{state.error}</p>}
          <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
            <button type="button" className="secondary" onClick={() => setOpen(false)}>Avbryt</button>
            <button disabled={pending}>{pending ? "Lagrer …" : "Lagre"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function ResendButton({ projectId, changeId }: { projectId: string; changeId: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <>
      <button className="secondary" data-omvisning="send-paa-nytt" disabled={pending} onClick={() => {
        if (!confirm("Sende endringsmeldingen på nytt til alle?")) return;
        start(async () => {
          const r = await resendChange(projectId, changeId);
          setMsg(r.ok ? (r.failed.length ? `Sendt til ${r.sent}. Feilet for ${r.failed.join(", ")}.` : `Sendt på nytt til ${r.sent}.`) : r.error);
        });
      }}>{pending ? "Sender …" : "Send på nytt"}</button>
      {msg && <p role="status" className="small" style={{ margin: "8px 0 0" }}>{msg}</p>}
    </>
  );
}

/** Godkjenneren svarer direkte i appen når hen er logget inn. */
export function ApproverAnswer({ projectId, changeId, amountLabel }: { projectId: string; changeId: string; amountLabel: string }) {
  const [state, action, pending] = useActionState(answerAsApprover.bind(null, projectId, changeId), {});
  return (
    <form action={action} data-omvisning="svar">
      <h3 style={{ marginTop: 14 }}>Ditt svar</h3>
      <p className="small muted" style={{ marginTop: 0 }}>Du har fullmakt til å godkjenne. Alle i prosjektet får beskjed, og du får en kvittering på e-post.</p>
      <label className="f" htmlFor="aa-comment">Kommentar <span className="muted" style={{ fontWeight: 400 }}>(må fylles ut ved avvisning)</span></label>
      <textarea id="aa-comment" name="comment" maxLength={2000} placeholder="F.eks. Godkjent under forutsetning av at …" />
      {state.error && <p role="alert" className="small" style={{ color: "var(--red)" }}>{state.error}</p>}
      <div className="row" style={{ marginTop: 12 }}>
        <button className="green" style={{ flex: 1 }} name="status" value="godkjent" disabled={pending}>Godkjenn {amountLabel}</button>
        <button className="red" style={{ flex: 1 }} name="status" value="avvist" disabled={pending}>Avvis</button>
      </div>
    </form>
  );
}
