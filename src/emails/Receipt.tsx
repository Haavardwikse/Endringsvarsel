import { Text } from "@react-email/components";
import { changeNr, formatKr } from "@/lib/sums";
import { Layout, s } from "./Layout";

export type ReceiptProps = {
  name: string;
  projectName: string;
  nr: number;
  title: string;
  amount: number;
  status: "godkjent" | "avvist";
  decidedAt: string;
  comment: string | null;
};

export const receiptSubject = (p: { nr: number; status: string }) => `Kvittering: du har ${p.status} ${changeNr(p.nr)}`;

/** E-posttypen «receipt»: til den som svarte. */
export default function Receipt(p: ReceiptProps) {
  const ok = p.status === "godkjent";
  const at = new Date(p.decidedAt).toLocaleString("nb-NO", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
  return (
    <Layout preview={receiptSubject(p)} why={`Du får denne e-posten fordi du svarte på en endringsmelding i prosjektet ${p.projectName}.`}>
      <Text style={s.p}>Hei {p.name},</Text>
      <Text style={s.p}>
        Svaret ditt er registrert: <b style={{ color: ok ? "#13a35a" : "#e5383b" }}>{ok ? "GODKJENT" : "AVVIST"}</b> på{" "}
        <b>{changeNr(p.nr)}: {p.title}</b> ({formatKr(p.amount, { sign: true })}) i {p.projectName}.
      </Text>
      {p.comment ? <Text style={{ ...s.p, background: "#f2f2f4", borderRadius: 12, padding: "12px 14px" }}>«{p.comment}»</Text> : null}
      <Text style={{ ...s.p, ...s.muted, fontSize: 13 }}>
        Registrert {at}. Alle i prosjektet har fått beskjed. Ta vare på denne e-posten som kvittering.
      </Text>
    </Layout>
  );
}
