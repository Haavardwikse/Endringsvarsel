"use client";

import { useActionState, useState } from "react";
import { Modal } from "@/components/Modal";
import { createProject, type CreateState } from "@/app/prosjekt/actions";

const CONTRACTS = ["NS 8405", "NS 8406", "NS 8407", "NS 8415", "NS 8416", "NS 8417", "Annen"];

/** address: prosjektadressen for kontrakter på e-post, eller null når innkommende e-post ikke er satt opp. */
export function NewProjectCard({ address }: { address: string | null }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<CreateState, FormData>(createProject, {});
  return (
    <div className="card newp" data-omvisning="nytt-prosjekt">
      <h3>Nytt prosjekt</h3>
      {address ? (
        <>
          <p className="muted small" style={{ margin: "0 0 10px" }}>Videresend den signerte kontrakten til</p>
          <div><span className="addr">{address}</span></div>
          <p className="muted small" style={{ margin: "10px 0" }}>
            Vi oppretter prosjektet og henter navn, byggherre, kontraktstype og kontraktssum fra kontrakten.
          </p>
        </>
      ) : (
        <p className="muted small" style={{ margin: "0 0 12px" }}>
          Fyll inn prosjektnavn, byggherre og kontraktssum. Det tar under ett minutt.
        </p>
      )}
      <div className="row">
        <button className={address ? "secondary" : ""} onClick={() => setOpen(true)}>{address ? "Fyll inn selv" : "Lag nytt prosjekt"}</button>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Nytt prosjekt">
        <form action={action}>
          <label className="f" htmlFor="np-name">Prosjektnavn</label>
          <input id="np-name" name="name" required maxLength={200} placeholder="Fjordby skole – grunnarbeider" />
          <label className="f" htmlFor="np-bh">Byggherre / oppdragsgiver</label>
          <input id="np-bh" name="byggherre" maxLength={200} />
          <label className="f" htmlFor="np-k">Kontrakt</label>
          <select id="np-k" name="kontrakt" defaultValue="">
            <option value="">Velg</option>
            {CONTRACTS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <label className="f" htmlFor="np-sum">Kontraktssum før endringer (kr eks. mva)</label>
          <input id="np-sum" name="contract_sum" inputMode="decimal" placeholder="4 250 000" />
          {state.error && <p role="alert" className="small" style={{ color: "var(--red)" }}>{state.error}</p>}
          <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
            <button type="button" className="secondary" onClick={() => setOpen(false)}>Avbryt</button>
            <button disabled={pending}>{pending ? "Oppretter …" : "Opprett prosjekt"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
