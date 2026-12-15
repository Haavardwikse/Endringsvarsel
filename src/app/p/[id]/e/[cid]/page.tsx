import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { StatusChip } from "@/components/StatusChip";
import { editorProps, getChange } from "@/lib/change-data";
import { pdfFilename } from "@/lib/changes";
import { requireUser } from "@/lib/data";
import { describeEvent } from "@/lib/events";
import { changeNr, displayName, dt, dtt, kr, krS, plural, signClass } from "@/lib/format";
import { ChangeEditor } from "../ChangeEditor";
import { ApproverAnswer, RegisterDecision, ResendButton } from "./ChangeSide";
import { Guide } from "@/components/Guide";
import { changeGuide } from "@/lib/guides";

export const metadata: Metadata = { title: "Endring" };

const KI_NOTICE: Record<string, string> = {
  tale: "Opptaket kunne ikke gjøres om til tekst. Forslaget er laget fra bildene. Legg til det viktigste selv.",
  ki: "Fikk ikke laget forslag nå. Det du sa står i beskrivelsen, så du kan skrive ferdig selv.",
};

const STATUS = { godkjent: "Godkjent", avvist: "Avvist", sendt: "Til behandling", utkast: "Utkast" } as const;

export default async function ChangePage({ params, searchParams }: { params: Promise<{ id: string; cid: string }>; searchParams: Promise<{ sendt?: string; feilet?: string; ki?: string }> }) {
  const { id, cid } = await params;
  const { sendt, feilet, ki } = await searchParams;
  const user = await requireUser();
  const data = await getChange(id, cid);
  if (!data) notFound();
  const { p, c, photos, events } = data;
  const nameOf = (uid: string | null) => {
    const m = uid ? p.people.get(uid) : undefined;
    return m ? displayName(m) : "";
  };

  if (c.status === "utkast") {
    if (!p.canEdit) notFound();
    return (
      <AppShell name={displayName(user)}>
        <div className="crumb"><Link href={`/p/${p.id}`}>← {p.name}</Link></div>
        <ChangeEditor
          {...editorProps(p, {
            id: c.id,
            nr: c.nr,
            title: c.title,
            description: c.description,
            amount: c.amount == null ? null : Number(c.amount),
            days: c.days,
            aiFields: (c.ai_fields ?? {}) as Record<string, "ai" | "missing">,
            transcript: c.transcript,
            photos,
          })}
          notice={KI_NOTICE[ki ?? ""]}
        />
      </AppShell>
    );
  }

  const amount = Number(c.amount);
  const before = Number(c.before_sum);
  const approvers = c.change_recipients.filter((r) => r.role_at_send === "approver");
  const recipientsSorted = [...c.change_recipients].sort((a, b) => a.email.localeCompare(b.email));
  const isApprover = p.members.some((m) => m.id === user.id && m.role === "approver");

  return (
    <AppShell name={displayName(user)}>
      <div className="crumb noprint"><Link href={`/p/${p.id}`}>← {p.name}</Link></div>
      {sendt && !feilet && (
        <div className="notice noprint" style={{ margin: "0 0 18px", borderLeftColor: "var(--green)" }} role="status">
          {changeNr(c.nr)} er sendt til {plural(c.change_recipients.length, "person", "personer")} med PDF.
        </div>
      )}
      {sendt && feilet && (
        <div className="notice warn noprint" style={{ margin: "0 0 18px", borderLeftColor: "var(--red)" }} role="alert">
          <b>{changeNr(c.nr)} er låst og lagret, men {Number(feilet) > 0 ? `e-posten kom ikke frem til ${plural(Number(feilet), "mottaker", "mottakere")}` : "e-postene kunne ikke sendes"}.</b>{" "}
          Prøv «Send på nytt» om litt. Virker det fortsatt ikke, kan du laste ned PDF-en og sende den selv.
        </div>
      )}
      <div className="side2">
        <div className="docview" data-omvisning="dokument">
          <div className="dh">
            <div><b>Endringsmelding {changeNr(c.nr)}</b><br />{p.name}</div>
            <div style={{ textAlign: "right" }}>{dt(c.sent_at ?? c.created_at)}<br />{p.kontrakt ?? ""}</div>
          </div>
          <div className="small muted">
            Fra: {nameOf(c.sent_by ?? c.created_by)} · Til: {p.byggherre ?? ""}
            {approvers.length ? ` v/ ${approvers.map((a) => nameOf(a.user_id) || a.email).join(", ")}` : ""}
          </div>
          <h2 style={{ marginTop: 14 }}>{c.title}</h2>
          {c.description && <div className="body">{c.description}</div>}
          {c.days ? <p><b>Ekstra tid:</b> {c.days} arbeidsdag{c.days === 1 ? "" : "er"}</p> : null}
          <table className="calc" style={{ maxWidth: 420 }}>
            <tbody>
              <tr><td>Kontraktssum før denne endringen</td><td className="num">{kr(before)}</td></tr>
              <tr><td>Denne endringen</td><td className={`num ${signClass(amount)}`}>{krS(amount)}</td></tr>
              <tr className="tot"><td>Kontraktssum etter endringen</td><td className="num">{kr(before + amount)}</td></tr>
            </tbody>
          </table>
          {photos.length > 0 && (
            <div className="thumbs" style={{ marginTop: 14 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {photos.map((ph) => ph.url && <a key={ph.id} href={ph.url} target="_blank" rel="noreferrer"><img src={ph.url} alt="Bilde til endringen" style={{ width: 150, height: 105 }} /></a>)}
            </div>
          )}
          <p className="small muted" style={{ marginTop: 20 }}>Vi tar forbehold om vederlagsjustering og fristforlengelse.</p>
          {c.decided_by && (c.status === "godkjent" || c.status === "avvist") && (
            <div className={`decided ${c.status}`}>
              <b>{STATUS[c.status]}</b> av {nameOf(c.decided_by)}, {dtt(c.decided_at!)}
              {c.decision_via === "manual" ? " (registrert manuelt)" : c.decision_via === "email_reply" ? " (svar på e-post)" : ""}
              {c.decision_comment && <div>«{c.decision_comment}»</div>}
            </div>
          )}
        </div>

        <div className="noprint">
          <div className="card" data-omvisning="status">
            <div className="row"><h3 className="grow" style={{ margin: 0 }}>Status</h3><StatusChip status={c.status} /></div>
            {c.decided_by ? (
              <p className="small muted">{STATUS[c.status]} av {nameOf(c.decided_by)}, {dtt(c.decided_at!)}</p>
            ) : (
              <p className="small muted">
                Venter på svar fra {approvers.length ? approvers.map((a) => nameOf(a.user_id) || a.email).join(", ") : "byggherren"}.
              </p>
            )}
            {c.status === "sendt" && isApprover && <ApproverAnswer projectId={p.id} changeId={c.id} amountLabel={krS(amount)} />}
            {c.status === "sendt" && p.canEdit && (
              <RegisterDecision projectId={p.id} changeId={c.id}
                people={p.members.filter((m) => m.id !== user.id).map((m) => ({ id: m.id, name: displayName(m), approver: m.role === "approver" }))} />
            )}
          </div>
          {c.pdf_path && (
            <div className="card" data-omvisning="pdf">
              <h3>Vedlegg</h3>
              <a className="attach" href={`/p/${p.id}/e/${c.id}/pdf`} target="_blank" rel="noreferrer">
                <span className="ft pdf">PDF</span>
                <span className="grow"><b>{pdfFilename(c.nr, c.title)}</b><span className="small muted">Sendt med e-posten</span></span>
              </a>
              {c.pdf_sha256 && <p className="small muted" style={{ wordBreak: "break-all", margin: 0 }}>Kontrollsum (SHA-256): {c.pdf_sha256}</p>}
            </div>
          )}
          <div className="card" data-omvisning="mottakere">
            <h3>Sendt på e-post til</h3>
            {recipientsSorted.map((r) => (
              <div key={r.user_id} className="small" style={{ padding: "4px 0", display: "flex", gap: 8, alignItems: "center" }}>
                <span className="grow" style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{r.email}</span>
                {r.bounced_at ? <span className="chip s-avvist" style={{ fontSize: 11 }}>Kom ikke frem</span>
                  : r.opened_at ? <span className="muted" style={{ fontSize: 11 }}>Åpnet</span>
                  : r.delivered_at ? <span className="muted" style={{ fontSize: 11 }}>Levert</span> : null}
                {r.role_at_send === "approver" && <span className="chip s-godkjent" style={{ fontSize: 11 }}>Godkjenner</span>}
              </div>
            ))}
            {p.canEdit && <div style={{ marginTop: 12 }}><ResendButton projectId={p.id} changeId={c.id} /></div>}
          </div>
          <div className="card" data-omvisning="historikk">
            <h3>Historikk</h3>
            <ul className="hist">
              {events.map((e) => <li key={e.id}><time>{dtt(e.at)}</time>{describeEvent(e, p.people)}</li>)}
            </ul>
          </div>
        </div>
      </div>
      <Guide {...changeGuide({ canEdit: p.canEdit, isApprover, pending: c.status === "sendt" })} />
    </AppShell>
  );
}
