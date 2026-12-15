import Link from "next/link";
import { signOut } from "@/app/logg-inn/actions";
import { GuideButton } from "./Guide";
import { Logo } from "./Logo";

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?";

/** Toppmenyen: gjennomsiktig, uskarp bakgrunn, festet øverst. «?» viser omvisningen for siden. */
export function TopBar({ name }: { name: string }) {
  return (
    <header className="top">
      <div className="in">
        <Link className="brand" href="/">
          <Logo />
          Varselvakt
        </Link>
        <Link className="nav on" href="/">Prosjekter</Link>
        <span className="grow" />
        <span className="small hide-m" style={{ color: "var(--muted)", fontWeight: 500 }}>{name}</span>
        <GuideButton />
        <span className="av hide-m" aria-hidden="true">{initials(name)}</span>
        <form action={signOut}>
          <button className="secondary" aria-label="Logg ut">Logg ut</button>
        </form>
      </div>
    </header>
  );
}
