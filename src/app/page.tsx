import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { getOverview, requireUser } from "@/lib/data";
import { displayName, kr, krS, plural, signClass } from "@/lib/format";
import { Guide } from "@/components/Guide";
import { inboundMailEnabled } from "@/lib/features";
import { homeGuide } from "@/lib/guides";
import { NewProjectCard } from "./_home/NewProjectCard";

const INTAKE_ADDRESS = `prosjekt@${process.env.PROJECT_MAIL_DOMAIN ?? "varselvakt.no"}`;

/** Forsiden: verditall og prosjektkort. */
export default async function Home() {
  const user = await requireUser();
  const o = await getOverview();
  const firstDraft = o.drafts[0];

  return (
    <AppShell name={displayName(user)}>
      <div style={{ marginBottom: 22 }}>
        <h1 style={{ margin: 0 }}>Prosjekter</h1>
        <p className="muted" style={{ margin: "6px 0 0", fontSize: 17 }}>Alle endringer, og hva kontraktene er verdt nå.</p>
      </div>

      <div className="hero" data-omvisning="verdi">
        <div className="hero-main">
          <div className="l">Godkjent via Varselvakt i {o.year}</div>
          <div className="n">{kr(o.won)}</div>
          <div className="s">
            {plural(o.wonCount, "endring", "endringer")} i {plural(o.projects.length, "prosjekt", "prosjekter")}
          </div>
        </div>
        <div className="hero-side">
          <div>
            <div className="l">Til behandling</div>
            <div className="n2">{kr(o.pending)}</div>
          </div>
          <div>
            <div className="l">Utkast som ikke er sendt</div>
            <div className="n2">{o.drafts.length}</div>
            {firstDraft && (
              <Link className="small" href={`/p/${firstDraft.projectId}/e/${firstDraft.changeId}`}>Fortsett →</Link>
            )}
          </div>
        </div>
      </div>

      {!user.company_id && (
        <div className="notice" style={{ marginBottom: 18 }} data-omvisning="kom-i-gang">
          Du ser prosjektene du er invitert til. Vil firmaet ditt bruke Varselvakt selv? <Link className="underline" href="/registrer">Kom i gang</Link>
        </div>
      )}

      <div className="grid">
        {o.projects.map((p) => (
          <Link key={p.id} href={`/p/${p.id}`} className="card pcard" style={{ display: "block" }} data-omvisning="prosjektkort">
            <div className="row"><b className="grow">{p.name}</b></div>
            <div className="small muted">
              {p.byggherre || "Byggherre ikke satt"}
              {p.kontrakt ? ` · ${p.kontrakt}` : ""}
            </div>
            <div className="sums"><b>{kr(p.sums.after)}</b></div>
            <div className="small muted">
              Fra {kr(p.sums.before)} · <span className={signClass(p.sums.approved)}>{krS(p.sums.approved)}</span> i endringer
            </div>
            <div className="row" style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--line)", gap: 6 }}>
              {p.pendingCount > 0 && <span className="chip s-sendt">{p.pendingCount} til behandling</span>}
              {p.draftCount > 0 && <span className="chip s-utkast">{plural(p.draftCount, "utkast", "utkast")}</span>}
              {!p.pendingCount && !p.draftCount && (
                <span className="small muted">
                  {plural(p.changeCount, "endring", "endringer")} · {plural(p.memberCount, "deltaker", "deltakere")}
                </span>
              )}
            </div>
          </Link>
        ))}
        {user.company_id && <NewProjectCard address={inboundMailEnabled() ? INTAKE_ADDRESS : null} />}
      </div>
      {!user.company_id && !o.projects.length && (
        <p className="muted">Du er ikke med i noen prosjekter ennå. Når noen legger deg til, får du en e-post, og prosjektet dukker opp her.</p>
      )}
      <Guide {...homeGuide({ canCreate: Boolean(user.company_id) })} />
    </AppShell>
  );
}
