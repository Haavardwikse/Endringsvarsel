import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { StatusChip } from "@/components/StatusChip";
import { getProject, requireUser } from "@/lib/data";
import { describeEvent } from "@/lib/events";
import { changeNr, displayName, dt, dtt, kr, krS, signClass } from "@/lib/format";
import { projectAddress } from "@/lib/mail/send";
import { runningAfter } from "@/lib/sums";
import { CheckNotice, EditProjectButton } from "./ProjectHeader";
import { MembersCard } from "./MembersCard";
import { WordsCard } from "./WordsCard";
import { Guide } from "@/components/Guide";
import { inboundMailEnabled } from "@/lib/features";
import { aiSuggestEnabled, transcribeEnabled } from "@/lib/ai";
import { projectGuide } from "@/lib/guides";

export const metadata: Metadata = { title: "Prosjekt" };

const fileType = (name: string) =>
  /\.xlsx?$/i.test(name) ? ["xls", "XLS"] : /\.(jpe?g|png|heic|webp)$/i.test(name) ? ["img", "IMG"] : /\.docx?$/i.test(name) ? ["", "DOC"] : ["pdf", "PDF"];

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const p = await getProject(id);
  if (!p) notFound();

  const s = p.sums;
  const address = inboundMailEnabled() ? projectAddress(p.code) : null;
  const amount = (c: { amount: number | null }) => (c.amount == null ? <span className="muted">Ikke satt</span> : krS(c.amount));
  const byName = (uid: string | null) => {
    const m = uid ? p.people.get(uid) : undefined;
    return m ? displayName(m) : "";
  };
  const rows = runningAfter(p.contract_sum, p.changes).map(({ change, after }) => ({ c: change, after }));
  const editable = {
    id: p.id,
    name: p.name,
    byggherre: p.byggherre,
    kontrakt: p.kontrakt,
    contract_sum: p.contract_sum == null ? null : Number(p.contract_sum),
    needs_check: p.needs_check,
  };

  return (
    <AppShell name={displayName(user)}>
      <div className="crumb"><Link href="/">← Prosjekter</Link></div>
      <div className="row">
        <h1 className="grow" style={{ margin: 0 }}>{p.name}</h1>
        {p.canEdit && <span data-omvisning="rediger"><EditProjectButton p={editable} /></span>}
      </div>
      <div className="muted">
        {p.byggherre || "Byggherre ikke satt"}
        {p.kontrakt ? ` · ${p.kontrakt}` : ""}
        {address && <span className="desk"> · Dokumenter kan sendes til <span className="addr" style={{ fontSize: 13 }}>{address}</span></span>}
      </div>
      {p.needs_check && p.canEdit && <CheckNotice p={editable} />}

      <div className="sumstrip desk" data-omvisning="summer">
        <div className="sumbox">
          <div className="l">Kontraktssum før endringer</div>
          <div className="n">{p.contract_sum != null ? kr(s.before) : <span className="muted" style={{ fontSize: 16 }}>Ikke satt</span>}</div>
        </div>
        <div className="op">{s.approved < 0 ? "−" : "+"}</div>
        <div className="sumbox">
          <div className="l">Godkjente endringer</div>
          <div className={`n ${signClass(s.approved)}`}>{krS(s.approved)}</div>
        </div>
        <div className="op">=</div>
        <div className="sumbox after">
          <div className="l">Kontraktssum etter endringer</div>
          <div className="n">{kr(s.after)}</div>
        </div>
      </div>
      <div className="pending desk">
        {s.pending ? (
          <>Til behandling: <b>{krS(s.pending)}</b> · hvis alt godkjennes, blir summen <b>{kr(s.possible)}</b></>
        ) : (
          "Ingen endringer til behandling."
        )}
      </div>
      <div className="mob msum" data-omvisning="summer">
        <div><span className="l">Kontraktssum nå</span><b>{kr(s.after)}</b></div>
        {s.pending !== 0 && <div><span className="l">Til behandling</span><b>{krS(s.pending)}</b></div>}
      </div>

      <div className="card" data-omvisning="endringer">
        <div className="row" style={{ marginBottom: 6 }}>
          <h2 className="grow" style={{ margin: 0 }}>Endringer</h2>
          <div className="new-change">
          {p.canEdit && aiSuggestEnabled() && (
            <Link href={`/p/${p.id}/knips`} data-omvisning="knips"><button className="big green">📷 Knips og snakk</button></Link>
          )}
          {p.canEdit && (
            <Link href={`/p/${p.id}/ny`} data-omvisning="ny-endring">
              <button className={aiSuggestEnabled() ? "big secondary" : "big"}>{aiSuggestEnabled() ? "Skriv selv" : "+ Ny endringsmelding"}</button>
            </Link>
          )}
          </div>
        </div>
        {p.changes.length ? (
          <>
            <table className="desk">
              <thead>
                <tr><th>Nr</th><th>Endring</th><th className="num">Beløp</th><th>Status</th><th className="num">Kontraktssum etter</th></tr>
              </thead>
              <tbody>
                {rows.map(({ c, after }) => (
                  <tr key={c.id}>
                    <td style={{ whiteSpace: "nowrap" }}><b>{changeNr(c.nr)}</b></td>
                    <td>
                      <Link href={`/p/${p.id}/e/${c.id}`}>{c.title || "Uten tittel"}</Link>
                      <div className="small muted">{dt(c.created_at)}{byName(c.created_by) && ` · ${byName(c.created_by)}`}</div>
                    </td>
                    <td className={`num ${c.amount == null ? "" : signClass(Number(c.amount))}`}>{amount(c)}</td>
                    <td><StatusChip status={c.status} /></td>
                    <td className="num">{after != null ? kr(after) : <span className="muted">–</span>}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><td /><td>Kontraktssum før endringer</td><td /><td /><td className="num">{kr(s.before)}</td></tr>
                <tr>
                  <td /><td>Kontraktssum etter godkjente endringer</td>
                  <td className={`num ${signClass(s.approved)}`}>{krS(s.approved)}</td><td />
                  <td className="num" style={{ color: "var(--green)" }}>{kr(s.after)}</td>
                </tr>
              </tfoot>
            </table>
            <div className="mob clist">
              {[...p.changes].reverse().map((c) => (
                <Link className="citem" key={c.id} href={`/p/${p.id}/e/${c.id}`}>
                  <div><b>{c.title || "Uten tittel"}</b><div className="small muted">{changeNr(c.nr)} · {dt(c.created_at)}</div></div>
                  <div className="cr">
                    <span className={c.amount == null ? "" : signClass(Number(c.amount))}>{amount(c)}</span>
                    <StatusChip status={c.status} />
                  </div>
                </Link>
              ))}
            </div>
          </>
        ) : (
          <p className="muted">
            {p.canEdit
              ? aiSuggestEnabled()
                ? "Ingen endringer ennå. Når noe avviker fra kontrakten: trykk «Knips og snakk», ta et bilde og si hva som skjedde. Alle deltakerne får endringsmeldingen på e-post med PDF."
                : "Ingen endringer ennå. Trykk «+ Ny endringsmelding» når noe avviker fra kontrakten. Alle deltakerne får den på e-post med PDF."
              : "Ingen endringer ennå. Når det kommer en endringsmelding, får du den på e-post, og den dukker opp her."}
          </p>
        )}
      </div>

      <div className="cols">
        <MembersCard projectId={p.id} members={p.members} me={user.id} canEdit={p.canEdit} />
        {(address || p.documents.length > 0) && <div className="card">
          <h2>Dokumenter</h2>
          {address && (
            <p className="small muted" style={{ marginTop: 0 }}>
              Send til <span className="addr" style={{ fontSize: 12 }}>{address}</span>, så lagres det her.
            </p>
          )}
          {p.documents.length ? (
            p.documents.map((d) => {
              const [cls, label] = fileType(d.filename);
              return (
                <div className="doc" key={d.id}>
                  <span className={`ft ${cls}`}>{label}</span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <b style={{ fontSize: 14, fontWeight: 600, wordBreak: "break-all" }}>{d.filename}</b>
                    <div className="small muted">{byName(d.from_user_id) ? `Fra ${byName(d.from_user_id)} · ` : ""}{dt(d.received_at)}</div>
                  </div>
                </div>
              );
            })
          ) : (
            <p className="small muted">Ingen dokumenter ennå.</p>
          )}
        </div>}
        <WordsCard projectId={p.id} words={p.words} canEdit={p.canEdit} voice={aiSuggestEnabled() && transcribeEnabled()} />
      </div>

      <details style={{ marginTop: 18 }} className="small" data-omvisning="logg">
        <summary className="muted">Logg</summary>
        <ul className="hist" style={{ marginTop: 8 }}>
          {p.events.map((e) => (
            <li key={e.id}><time>{dtt(e.at)}</time>{describeEvent(e, p.people)}</li>
          ))}
        </ul>
      </details>
      <Guide {...projectGuide({ canEdit: p.canEdit, ai: aiSuggestEnabled() })} />
    </AppShell>
  );
}
