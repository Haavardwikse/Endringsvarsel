import "server-only";
import { createElement } from "react";
import Invite, { inviteSubject } from "@/emails/Invite";
import { publicEnv } from "@/lib/env";
import { displayName } from "@/lib/format";
import { renderMail } from "@/lib/mail/render";
import { replyAddress, sendMail } from "@/lib/mail/send";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { newToken } from "@/lib/tokens";

const INVITE_DAYS = 30;

export type AddMemberInput = {
  projectId: string;
  email: string;
  name?: string;
  role: "approver" | "copy";
  /** Personen hører til vårt firma (kan lage og sende endringer). */
  internal: boolean;
};

export type AddMemberResult =
  | { ok: true; message: string }
  | { ok: false; error: string };

/**
 * Legger til en deltaker. Nye brukere får en invitasjon med «Bli med»-lenke,
 * de som har bruker fra før får bare beskjed.
 *
 * Tilgang sjekkes eksplisitt før admin-klienten brukes: den innloggede må være intern deltaker i prosjektet.
 */
export async function addMember(input: AddMemberInput): Promise<AddMemberResult> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const me = claims?.claims?.sub;
  if (!me) return { ok: false, error: "Du er ikke logget inn." };

  const { data: allowed } = await supabase.rpc("is_internal_member", { p_project: input.projectId });
  if (!allowed) return { ok: false, error: "Du har ikke tilgang til å legge til deltakere her." };

  const { data: project } = await supabase
    .from("projects")
    .select("id, name, code, byggherre, company_id")
    .eq("id", input.projectId)
    .single();
  const { data: inviter } = await supabase.from("users").select("name, email").eq("id", me).single();
  if (!project || !inviter) return { ok: false, error: "Fant ikke prosjektet." };

  const admin = createAdminClient();
  const email = input.email.trim().toLowerCase();

  // Finn eller opprett brukeren.
  let { data: user } = await admin.from("users").select("id, name, email, active, company_id").eq("email", email).maybeSingle();
  let isNew = false;
  if (!user) {
    const { data: created, error } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: input.name ? { name: input.name } : {},
    });
    if (error || !created.user) return { ok: false, error: "Kunne ikke opprette brukeren. Prøv igjen." };
    const { data: row } = await admin.from("users").select("id, name, email, active, company_id").eq("id", created.user.id).single();
    user = row;
    isNew = true;
  }
  if (!user) return { ok: false, error: "Kunne ikke opprette brukeren. Prøv igjen." };

  // «Fra vårt firma»: knytt til firmaet hvis personen ikke allerede hører til et annet.
  if (input.internal && !user.company_id) {
    await admin.from("users").update({ company_id: project.company_id }).eq("id", user.id);
  }
  if (input.name && !user.name) {
    await admin.from("users").update({ name: input.name }).eq("id", user.id);
  }

  // Selve medlemskapet skrives som den innloggede, så RLS og loggen gjelder.
  const { error: memberError } = await supabase
    .from("project_members")
    .insert({ project_id: project.id, user_id: user.id, role: input.role, added_by: me });
  if (memberError) {
    if (memberError.code === "23505") return { ok: false, error: "Personen er allerede med i prosjektet." };
    return { ok: false, error: "Kunne ikke legge til personen." };
  }

  const inviterName = displayName(inviter);
  const needsInvite = isNew || !user.active;
  let url = `${publicEnv.NEXT_PUBLIC_APP_URL}/p/${project.id}`;
  if (needsInvite) {
    const { token, hash } = newToken();
    await admin.from("invite_tokens").insert({
      project_id: project.id,
      user_id: user.id,
      invited_by: me,
      token_hash: hash,
      expires_at: new Date(Date.now() + INVITE_DAYS * 864e5).toISOString(),
    });
    url = `${publicEnv.NEXT_PUBLIC_APP_URL}/bli-med/${token}`;
  }

  const props = {
    inviterName,
    projectName: project.name,
    byggherre: project.byggherre,
    isApprover: input.role === "approver",
    url,
    isNewUser: needsInvite,
  };
  const { html, text } = await renderMail(createElement(Invite, props));
  try {
    await sendMail({
      to: email,
      subject: inviteSubject(props),
      html,
      text,
      fromName: inviterName,
      replyTo: replyAddress(project.code, inviter.email),
    });
  } catch {
    return { ok: true, message: `${displayName(user)} er lagt til, men e-posten kunne ikke sendes. Prøv igjen senere.` };
  }

  return {
    ok: true,
    message: needsInvite ? `Invitasjon sendt til ${email}` : `${displayName(user)} er lagt til og har fått e-post`,
  };
}
