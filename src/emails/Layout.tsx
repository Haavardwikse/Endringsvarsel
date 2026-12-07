import { Body, Container, Head, Hr, Html, Link, Preview, Section, Text } from "@react-email/components";
import type { ReactNode } from "react";

const appUrl = () => process.env.NEXT_PUBLIC_APP_URL ?? "https://app.varselvakt.no";

export const s = {
  body: { margin: 0, padding: "32px 12px", background: "#f5f5f7", fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif", color: "#0b0b0c" },
  card: { maxWidth: 560, margin: "0 auto", background: "#ffffff", borderRadius: 22, padding: "28px 28px 8px" },
  brand: { margin: "0 0 22px", fontWeight: 700, fontSize: 17 },
  h1: { margin: "0 0 12px", fontSize: 22, letterSpacing: "-0.02em", lineHeight: 1.25 },
  p: { margin: "0 0 14px", fontSize: 15, lineHeight: 1.55 },
  muted: { color: "#6e6e73" },
  button: { display: "inline-block", background: "#0b0b0c", color: "#ffffff", textDecoration: "none", fontWeight: 600, padding: "13px 22px", borderRadius: 999, fontSize: 15 },
  foot: { margin: "0 0 18px", fontSize: 12, color: "#6e6e73", lineHeight: 1.5 },
} as const;

/** Felles ramme for alle e-poster. Bunnteksten sier hvorfor mottakeren får e-posten. */
export function Layout({ preview, why, children }: { preview: string; why: string; children: ReactNode }) {
  return (
    <Html lang="nb">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={s.body}>
        <Container style={s.card}>
          <Text style={s.brand}>Varselvakt</Text>
          {children}
          <Hr style={{ borderColor: "rgba(0,0,0,.08)", margin: "24px 0 16px" }} />
          <Section>
            <Text style={s.foot}>
              {why} <Link href={`${appUrl()}/sikkerhet`} style={{ color: "#6e6e73" }}>Sikkerhet og personvern</Link>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
