import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken, isTokenShape } from "@/lib/tokens";

/**
 * Slår opp en svar-lenke. Bruker admin-klienten, men bare ut fra et gyldig token:
 * tokenet er knyttet til én endring og én mottaker.
 */
export async function lookupReplyToken(token: string) {
  if (!isTokenShape(token)) return null;
  const admin = createAdminClient();
  const { data: t } = await admin
    .from("reply_tokens")
    .select("id, change_id, user_id, expires_at, used_at")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (!t) return null;
  const { data: c } = await admin
    .from("changes")
    .select("id, nr, title, description, amount, days, before_sum, status, sent_at, sent_by, created_by, decided_at, decided_by, decision_comment, decision_via, pdf_path, project_id, change_photos(storage_path)")
    .eq("id", t.change_id)
    .single();
  if (!c) return null;
  const [{ data: project }, { data: member }, { data: users }] = await Promise.all([
    admin.from("projects").select("id, name, byggherre, kontrakt").eq("id", c.project_id).single(),
    admin.from("project_members").select("role").eq("project_id", c.project_id).eq("user_id", t.user_id).maybeSingle(),
    admin.from("users").select("id, name, email").in("id", [t.user_id, c.sent_by, c.created_by, c.decided_by].filter(Boolean) as string[]),
  ]);
  const { data: approvers } = await admin
    .from("project_members")
    .select("users!project_members_user_id_fkey(name, email)")
    .eq("project_id", c.project_id)
    .eq("role", "approver");
  const people = new Map((users ?? []).map((u) => [u.id, u]));
  return {
    token: t,
    change: c,
    project: project!,
    user: people.get(t.user_id)!,
    isApprover: member?.role === "approver",
    stillMember: Boolean(member),
    people,
    approverNames: (approvers ?? []).map((a) => a.users?.name || a.users?.email || "").filter(Boolean),
    expired: new Date(t.expires_at) < new Date(),
  };
}

export async function signedUrls(paths: string[]) {
  if (!paths.length) return [];
  const admin = createAdminClient();
  const { data } = await admin.storage.from("prosjekter").createSignedUrls(paths, 600);
  return (data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[];
}
