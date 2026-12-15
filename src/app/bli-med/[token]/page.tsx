import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Brand } from "@/components/Logo";
import { signInWithMicrosoft } from "@/app/logg-inn/actions";
import { microsoftLoginEnabled } from "@/lib/features";
import { displayName } from "@/lib/format";
import { signInVerifiedEmail } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken, isTokenShape } from "@/lib/tokens";

export const metadata: Metadata = { title: "Bli med", robots: { index: false } };

/** Slår opp invitasjonen. Kjører på serveren med admin-klient, men bare ut fra et gyldig token. */
async function lookup(token: string) {
  if (!isTokenShape(token)) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from("invite_tokens")
    .select("id, expires_at, used_at, project_id, user_id, projects(id, name), users!invite_tokens_user_id_fkey(id, email, name, active)")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (!data || !data.projects || !data.users) return null;
  const { data: member } = await admin
    .from("project_members")
    .select("role")
    .eq("project_id", data.project_id)
    .eq("user_id", data.user_id)
    .maybeSingle();
  return { ...data, project: data.projects, user: data.users, role: member?.role ?? null };
}

/**
 * «Bli med i prosjektet». GET viser bare siden (sikkerhetsfiltre åpner lenker automatisk).
 * Først når personen trykker «Bli med», lagres navnet og personen logges inn.
 */
export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await lookup(token);

  async function join(form: FormData) {
    "use server";
    const current = await lookup(token);
    if (!current || !current.role || current.used_at || new Date(current.expires_at) < new Date()) redirect(`/bli-med/${token}`);
    const name = z.string().trim().min(1).max(200).safeParse(form.get("name"));
    const admin = createAdminClient();
    // Bare marker som brukt hvis ingen andre rakk det først.
    const { count } = await admin
      .from("invite_tokens")
      .update({ used_at: new Date().toISOString() }, { count: "exact" })
      .eq("id", current.id)
      .is("used_at", null);
    if (!count) redirect(`/bli-med/${token}`);
    if (name.success) await admin.from("users").update({ name: name.data }).eq("id", current.user.id);
    await admin.from("events").insert({
      project_id: current.project_id,
      company_id: (await admin.from("projects").select("company_id").eq("id", current.project_id).single()).data?.company_id,
      actor_user_id: current.user.id,
      type: "member.joined",
      data: { user_id: current.user.id, email: current.user.email },
    });
    const ok = await signInVerifiedEmail(current.user.email);
    redirect(ok ? `/p/${current.project_id}` : "/logg-inn");
  }

  const box = (body: React.ReactNode) => (
    <main className="join">
      <div className="card">
        <div style={{ marginBottom: 22 }}><Brand /></div>
        {body}
      </div>
    </main>
  );

  if (!inv || !inv.role) {
    return box(
      <>
        <h2>Lenken virker ikke</h2>
        <p className="muted">Invitasjonen finnes ikke lenger, eller du er fjernet fra prosjektet. Spør den som inviterte deg om en ny.</p>
        <Link href="/logg-inn"><button className="secondary">Logg inn</button></Link>
      </>,
    );
  }
  if (inv.used_at || inv.user.active) {
    return box(
      <>
        <h2>Du er allerede med</h2>
        <p className="muted">Du er med i {inv.project.name}. Logg inn for å åpne prosjektet.</p>
        <Link href={`/logg-inn?neste=${encodeURIComponent(`/p/${inv.project.id}`)}`}><button>Logg inn</button></Link>
      </>,
    );
  }
  if (new Date(inv.expires_at) < new Date()) {
    return box(
      <>
        <h2>Lenken er utløpt</h2>
        <p className="muted">Invitasjoner gjelder i 30 dager. Spør den som inviterte deg om en ny.</p>
      </>,
    );
  }

  return box(
    <>
      <h2>Bli med i {inv.project.name}</h2>
      <p className="muted">
        Du er invitert som <b>{inv.user.email}</b>. Du får endringsmeldinger på e-post med PDF
        {inv.role === "approver" ? ", og kan godkjenne dem" : ""}.
      </p>
      {microsoftLoginEnabled() && <><form action={signInWithMicrosoft}>
        <input type="hidden" name="neste" value={`/p/${inv.project.id}`} />
        <button className="ms" type="submit">
          <svg viewBox="0 0 21 21" width="18" height="18" aria-hidden="true">
            <rect width="10" height="10" fill="#f25022" /><rect x="11" width="10" height="10" fill="#7fba00" />
            <rect y="11" width="10" height="10" fill="#00a4ef" /><rect x="11" y="11" width="10" height="10" fill="#ffb900" />
          </svg>
          <span>Fortsett med Microsoft</span>
        </button>
      </form>
      <div className="or"><span>eller</span></div></>}
      <form action={join}>
        <label className="f" htmlFor="join-name" style={{ marginTop: 0 }}>Navnet ditt</label>
        <input id="join-name" name="name" defaultValue={displayName(inv.user)} required maxLength={200} autoComplete="name" />
        <button className="big" style={{ width: "100%", marginTop: 16 }}>Bli med</button>
      </form>
      <p className="small muted" style={{ marginBottom: 0 }}>
        Ingen passord. Neste gang logger du inn med en lenke på e-post. <Link href="/sikkerhet">Sikkerhet og personvern</Link>
      </p>
    </>,
  );
}
