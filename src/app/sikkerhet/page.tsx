import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/Logo";

export const metadata: Metadata = { title: "Sikkerhet og personvern" };

/** Plassholder. Hele sikkerhetssiden (punkt 11) bygges i steg 7. */
export default function SecurityPage() {
  return (
    <main className="wrap">
      <Link href="/"><Brand /></Link>
      <h1 style={{ marginTop: 32 }}>Sikkerhet og personvern</h1>
      <p className="muted">Alle data lagres og behandles i EU/EØS. Full oversikt over sikkerhet og underleverandører kommer her.</p>
      <p>Spørsmål? <a className="underline" href="mailto:sikkerhet@varselvakt.no">sikkerhet@varselvakt.no</a></p>
    </main>
  );
}
