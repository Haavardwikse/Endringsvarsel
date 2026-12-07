"use client";

import { useActionState, useState } from "react";
import { Modal } from "@/components/Modal";
import { confirmProject, updateProject, type FormState } from "./actions";

const CONTRACTS = ["NS 8405", "NS 8406", "NS 8407", "NS 8415", "NS 8416", "NS 8417", "Annen"];

type P = {
  id: string;
  name: string;
  byggherre: string | null;
  kontrakt: string | null;
  contract_sum: number | null;
  needs_check: boolean;
};

export function EditProjectButton({ p, label = "Rediger", className = "secondary" }: { p: P; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const r = await updateProject(p.id, prev, form);
    if (r.ok) setOpen(false);
    return r;
  }, {});
  return (
    <>
      <button className={className} onClick={() => setOpen(true)}>{label}</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Prosjektopplysninger">
        <form action={action}>
          <label className="f" htmlFor="ep-name">Prosjektnavn</label>
          <input id="ep-name" name="name" defaultValue={p.name} required maxLength={200} />
          <label className="f" htmlFor="ep-bh">Byggherre / oppdragsgiver</label>
          <input id="ep-bh" name="byggherre" defaultValue={p.byggherre ?? ""} maxLength={200} />
          <label className="f" htmlFor="ep-k">Kontrakt</label>
          <select id="ep-k" name="kontrakt" defaultValue={p.kontrakt ?? ""}>
            <option value="">Velg</option>
            {CONTRACTS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <label className="f" htmlFor="ep-sum">Kontraktssum før endringer (kr eks. mva)</label>
          <input id="ep-sum" name="contract_sum" inputMode="decimal" defaultValue={p.contract_sum ?? ""} />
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

export function CheckNotice({ p }: { p: P }) {
  const missing = !p.contract_sum || !p.byggherre || !p.kontrakt;
  return (
    <div className={`notice ${missing ? "warn" : ""}`}>
      Prosjektet ble opprettet fra e-posten din, og opplysningene er hentet fra kontrakten. {missing && <b>Noe mangler. </b>}
      Sjekk at de stemmer. &nbsp;
      <button className="link" onClick={() => confirmProject(p.id)}>Det stemmer</button> &nbsp;·&nbsp;{" "}
      <EditProjectButton p={p} label="Rett opp" className="link" />
    </div>
  );
}
