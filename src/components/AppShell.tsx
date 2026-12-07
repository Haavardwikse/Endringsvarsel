import Link from "next/link";
import type { ReactNode } from "react";
import { TopBar } from "./TopBar";

/** Toppmeny, innhold og bunntekst for innloggede sider. */
export function AppShell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <TopBar name={name} />
      <main className="wrap">{children}</main>
      <footer className="appfoot">
        <Link href="/sikkerhet">Sikkerhet og personvern</Link>
        <span>Data lagres i EU/EØS</span>
      </footer>
    </>
  );
}
