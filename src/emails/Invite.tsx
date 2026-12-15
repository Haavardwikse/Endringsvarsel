import { Button, Text } from "@react-email/components";
import { Layout, s } from "./Layout";

export type InviteProps = {
  inviterName: string;
  projectName: string;
  byggherre?: string | null;
  isApprover: boolean;
  /** Ny bruker: lenke til «Bli med». Eksisterende bruker: lenke til prosjektet. */
  url: string;
  isNewUser: boolean;
};

export function inviteSubject(p: InviteProps) {
  return p.isNewUser ? `${p.inviterName} har lagt deg til i ${p.projectName}` : `Du er lagt til i ${p.projectName}`;
}

/** E-posttypene «invite» (ny bruker) og «added» (har bruker fra før). */
export default function Invite(p: InviteProps) {
  return (
    <Layout preview={inviteSubject(p)} why={`Du får denne e-posten fordi du er med i prosjektet ${p.projectName}.`}>
      <Text style={s.h1}>{inviteSubject(p)}</Text>
      <Text style={s.p}>
        {p.inviterName} bruker Varselvakt til endringsmeldinger i {p.projectName}
        {p.byggherre ? ` for ${p.byggherre}` : ""}. Du får hver endringsmelding på e-post med PDF.
      </Text>
      <Text style={s.p}>
        {p.isApprover ? (
          <>Du er satt opp som <b>godkjenner</b>, så du kan godkjenne eller avvise endringene.</>
        ) : (
          <>Du får endringene <b>til orientering</b> (kopi).</>
        )}
      </Text>
      <Button href={p.url} style={s.button}>{p.isNewUser ? "Bli med i prosjektet" : "Åpne prosjektet"}</Button>
      <Text style={{ ...s.p, ...s.muted, marginTop: 18, fontSize: 13 }}>
        {p.isNewUser ? "Ingen passord og ingen app å laste ned. Lenken gjelder i 30 dager." : "Du trenger ikke gjøre noe nå."}
      </Text>
    </Layout>
  );
}
