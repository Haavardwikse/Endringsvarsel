import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/Logo";
import { pdfFilename } from "@/lib/changes";
import { inboundMailEnabled } from "@/lib/features";
import { changeNr, displayName, dt, dtt, kr, krS, signClass } from "@/lib/format";
import { lookupReplyToken, signedUrls } from "@/lib/reply";
import { AnswerForm } from "./AnswerForm";

export const metadata: Metadata = { title: "Svar på endringsmelding", robots: { index: false, follow: false }, referrer: "no-referrer" };

/**
 * Bekreftelsessiden. GET endrer aldri noe: sikkerhetsfiltre som Outlook Safe Links åpner lenker automatisk.
 * Svaret registreres først når mottakeren trykker Godkjenn eller Avvis.
 */
export default async function ReplyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await lookupReplyToken(token);

  if (!r || !r.stillMember) {
    return (
      <main className="join">
        <div className="card">
          <div style={{ marginBottom: 22 }}><Brand /></div>
          <h2>Lenken er ikke gyldig</h2>
          <p className="muted">Lenken kan være feil kopiert, eller du er ikke lenger med i prosjektet.</p>
        </div>
      </main>
    );
  }

  const { change: c, project: p, user: u } = r;
  const name = (id: string | null) => {
    const x = id ? r.people.get(id) : undefined;
    return x ? displayName(x) : "";
  };
  const amount = Number(c.amount);
  const before = Number(c.before_sum);
  const [pdfUrl] = c.pdf_path ? await signedUrls([c.pdf_path]) : [];
  const photos = await signedUrls(c.change_photos.map((x) => x.storage_path));
  const decided = c.status === "godkjent" || c.status === "avvist";

  let box;
  if (decided) {
    const mine = c.decided_by === u.id;
    const verb = c.status === "godkjent" ? "godkjent" : "avvist";
    box = (
      <div className={`done ${c.status}`}>
        <div className="big-ic" aria-hidden="true">{c.status === "godkjent" ? "✓" : "✕"}</div>
        <h2>{mine ? `Du har ${verb} endringen` : `${name(c.decided_by)} har allerede ${verb} endringen`}</h2>
        <p className="muted">{c.decided_at && dtt(c.decided_at)}{c.decision_comment ? ` · «${c.decision_comment}»` : ""}</p>
        {mine && <p className="small muted" style={{ margin: 0 }}>Alle i prosjektet har fått beskjed, og du har fått en kvittering på e-post.</p>}
      </div>
    );
  } else if (!r.isApprover) {
    box = (
      <>
        <h2>Du får denne til orientering</h2>
        <p className="muted" style={{ margin: 0 }}>
          Du har ikke fullmakt til å godkjenne i dette prosjektet.{r.approverNames.length ? ` Det kan ${r.approverNames.join(", ")}.` : ""}
        </p>
      </>
    );
  } else if (r.expired) {
    box = (
      <>
        <h2>Lenken er utløpt</h2>
        <p className="muted" style={{ margin: 0 }}>
          {inboundMailEnabled()
            ? "Svar på e-posten med GODKJENT eller AVVIST, eller be avsenderen sende endringen på nytt."
            : `Be ${name(c.sent_by ?? c.created_by) || "avsenderen"} sende endringen på nytt. Da får du en ny lenke på e-post.`}
        </p>
      </>
    );
  } else {
    box = <AnswerForm token={token} amountLabel={krS(amount)} />;
  }

  return (
    <main className="svar">
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 22 }}><Brand /></div>
      <div className="card">
        <div className="small muted">Endringsmelding {changeNr(c.nr)} · {p.name}</div>
        <h1 style={{ fontSize: 30, margin: "8px 0 4px" }}>{c.title}</h1>
        <div className="small muted">Fra {name(c.sent_by ?? c.created_by)} · sendt {c.sent_at && dtt(c.sent_at)}</div>
        {c.description && <div className="quote" style={{ margin: "16px 0" }}>{c.description}</div>}
        {c.days ? <p>Ekstra tid: <b>{c.days} arbeidsdag{c.days === 1 ? "" : "er"}</b></p> : null}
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
            {photos.map((src, i) => <a key={i} href={src} target="_blank" rel="noreferrer"><img src={src} alt={`Bilde ${i + 1}`} /></a>)}
          </div>
        )}
        {pdfUrl && (
          <a className="attach" href={pdfUrl} target="_blank" rel="noreferrer" style={{ marginTop: 16 }}>
            <span className="ft pdf">PDF</span>
            <span className="grow"><b>{pdfFilename(c.nr, c.title)}</b><span className="small muted">Åpne endringsmeldingen</span></span>
          </a>
        )}
      </div>
      <div className="card" style={{ marginTop: 14 }}>{box}</div>
      <p className="small muted" style={{ textAlign: "center", marginTop: 18 }}>
        Du svarer som <b>{displayName(u)}</b> ({u.email}). Lenken er personlig og gjelder til {dt(r.token.expires_at)}.
        <br />Svaret lagres med tidspunkt. <Link href="/sikkerhet">Sikkerhet og personvern</Link>
      </p>
    </main>
  );
}
