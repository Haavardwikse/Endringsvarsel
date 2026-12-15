import { Button, Text } from "@react-email/components";
import { changeNr, formatKr } from "@/lib/sums";
import { Layout, s } from "./Layout";

export type DecisionMailProps = {
  projectName: string;
  nr: number;
  title: string;
  status: "godkjent" | "avvist";
  byName: string;
  comment: string | null;
  contractSumBefore: number;
  contractSumAfter: number;
  projectUrl: string;
};

export const decisionSubject = (p: { nr: number; status: string; projectName: string }) =>
  `${changeNr(p.nr)} er ${p.status} – ${p.projectName}`;

/** E-posttypen «decision»: til alle deltakere når en endring er besvart. */
export default function DecisionMail(p: DecisionMailProps) {
  const ok = p.status === "godkjent";
  return (
    <Layout preview={decisionSubject(p)} why={`Du får denne e-posten fordi du er med i prosjektet ${p.projectName}.`}>
      <Text style={s.p}>
        <b>{changeNr(p.nr)}: {p.title}</b> er <b style={{ color: ok ? "#13a35a" : "#e5383b" }}>{p.status}</b> av {p.byName}.
      </Text>
      {p.comment ? <Text style={{ ...s.p, background: "#f2f2f4", borderRadius: 12, padding: "12px 14px" }}>«{p.comment}»</Text> : null}
      <Text style={{ ...s.p, ...s.muted, margin: 0 }}>Kontraktssum før endringer: {formatKr(p.contractSumBefore)}</Text>
      <Text style={{ ...s.p, fontWeight: 700 }}>Kontraktssum etter godkjente endringer: {formatKr(p.contractSumAfter)}</Text>
      <Button href={p.projectUrl} style={s.button}>Åpne prosjektet</Button>
    </Layout>
  );
}
