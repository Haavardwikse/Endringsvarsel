import { Button, Img, Section, Text } from "@react-email/components";
import { changeNr, formatKr } from "@/lib/sums";
import { Layout, s } from "./Layout";

export type ChangeMailProps = {
  projectName: string;
  senderName: string;
  nr: number;
  title: string;
  description: string;
  days: number | null;
  amount: number;
  beforeSum: number;
  /** Små bilder lagt ved som inline-vedlegg: cid:… */
  photoUrls: string[];
  /** Godkjenner: personlig lenke til bekreftelsessiden. Kopi: null. */
  replyUrl: string | null;
  approverNames: string[];
  projectUrl: string;
  resend?: boolean;
  /** Svar på e-post (GODKJENT/AVVIST) registreres bare når innkommende e-post er satt opp. */
  replyByMail?: boolean;
};

export const changeSubject = (p: { nr: number; title: string; projectName: string }) =>
  `Endringsmelding ${changeNr(p.nr)}: ${p.title} – ${p.projectName}`;

const td = { padding: "6px 0", fontSize: 14 } as const;

/** E-posttypen «change»: til alle deltakere, med PDF vedlagt. */
export default function ChangeMail(p: ChangeMailProps) {
  const after = p.beforeSum + p.amount;
  return (
    <Layout preview={`${p.senderName} har sendt ${changeNr(p.nr)}: ${p.title}`} why={`Du får denne e-posten fordi du er med i prosjektet ${p.projectName}. Svar på e-posten for å kommentere.`}>
      <Text style={s.p}>Hei,</Text>
      <Text style={s.p}>
        <b>{p.senderName}</b> har {p.resend ? "sendt på nytt" : "sendt"} en endringsmelding i <b>{p.projectName}</b>.
      </Text>
      <Text style={{ ...s.h1, fontSize: 20 }}>{changeNr(p.nr)}: {p.title}</Text>
      {p.description ? (
        <Text style={{ ...s.p, background: "#f2f2f4", borderRadius: 12, padding: "12px 14px", whiteSpace: "pre-wrap" }}>{p.description}</Text>
      ) : null}
      {p.days ? <Text style={s.p}>Ekstra tid: <b>{p.days} arbeidsdag{p.days === 1 ? "" : "er"}</b></Text> : null}
      <table role="presentation" style={{ width: "100%", maxWidth: 420, borderCollapse: "collapse", margin: "6px 0 14px" }}>
        <tbody>
          <tr><td style={{ ...td, color: "#6e6e73" }}>Kontraktssum før denne endringen</td><td style={{ ...td, textAlign: "right" }}>{formatKr(p.beforeSum)}</td></tr>
          <tr><td style={{ ...td, color: "#6e6e73" }}>Denne endringen (eks. mva)</td><td style={{ ...td, textAlign: "right", color: p.amount < 0 ? "#e5383b" : "#13a35a" }}>{formatKr(p.amount, { sign: true })}</td></tr>
          <tr><td style={{ ...td, fontWeight: 700, borderTop: "1px solid #e5e5ea", fontSize: 16 }}>Kontraktssum etter endringen</td><td style={{ ...td, fontWeight: 700, borderTop: "1px solid #e5e5ea", fontSize: 16, textAlign: "right" }}>{formatKr(after)}</td></tr>
        </tbody>
      </table>
      {p.photoUrls.length ? (
        <Section>
          {p.photoUrls.map((u, i) => <Img key={i} src={u} width="120" height="90" alt={`Bilde ${i + 1}`} style={{ display: "inline-block", borderRadius: 10, marginRight: 6, objectFit: "cover" }} />)}
        </Section>
      ) : null}
      <Text style={{ ...s.p, ...s.muted, fontSize: 13 }}>Endringsmeldingen er vedlagt som PDF.</Text>
      {p.replyUrl ? (
        <>
          <Button href={p.replyUrl} style={{ ...s.button, background: "#13a35a" }}>Se over og svar</Button>
          <Text style={{ ...s.p, ...s.muted, fontSize: 13, marginTop: 12 }}>
            Du har fullmakt til å godkjenne. Knappen åpner en side der du bekrefter svaret. Ingen innlogging trengs. Lenken er personlig.
          </Text>
          <Text style={{ ...s.p, fontSize: 13, background: "#f2f2f4", borderRadius: 12, padding: "10px 12px" }}>
            {p.replyByMail ? (
              <><b>Kan du ikke trykke på knappen?</b> Svar på denne e-posten med <b>GODKJENT</b> eller <b>AVVIST</b>, så registrerer vi det.</>
            ) : (
              <><b>Kan du ikke trykke på knappen?</b> Kopier lenken inn i nettleseren: {p.replyUrl}. Har du spørsmål, svar på denne e-posten, så går svaret til {p.senderName}.</>
            )}
          </Text>
        </>
      ) : (
        <>
          <Text style={{ ...s.p, ...s.muted, fontSize: 13 }}>
            Du får denne til orientering.{p.approverNames.length ? ` ${p.approverNames.join(", ")} kan godkjenne.` : ""}
          </Text>
          <Button href={p.projectUrl} style={{ ...s.button, background: "#ffffff", color: "#0b0b0c", border: "1px solid rgba(0,0,0,.15)" }}>Åpne prosjektet</Button>
        </>
      )}
    </Layout>
  );
}
