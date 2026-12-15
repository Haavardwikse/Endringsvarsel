import { Button, Text } from "@react-email/components";
import { changeNr } from "@/lib/sums";
import { Layout, s } from "./Layout";

export type BounceProps = { projectName: string; nr: number; title: string; email: string; reason: string | null; url: string };

export const bounceSubject = (p: { nr: number; email: string }) => `${changeNr(p.nr)} kom ikke frem til ${p.email}`;

/** E-posttypen «bounce»: til den som sendte, når en endringsmelding ikke kom frem. */
export default function Bounce(p: BounceProps) {
  return (
    <Layout preview={bounceSubject(p)} why={`Du får denne e-posten fordi du sendte en endringsmelding i prosjektet ${p.projectName}.`}>
      <Text style={s.h1}>{changeNr(p.nr)} kom ikke frem</Text>
      <Text style={s.p}>
        Endringsmeldingen <b>{p.title}</b> kunne ikke leveres til <b>{p.email}</b>.
        {p.reason ? ` Mottakerens e-postsystem svarte: «${p.reason}».` : ""}
      </Text>
      <Text style={s.p}>Sjekk at adressen er riktig, eller send endringen på en annen måte og registrer svaret manuelt.</Text>
      <Button href={p.url} style={s.button}>Åpne endringen</Button>
    </Layout>
  );
}
