import "server-only";
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { projectSums, type ChangeStatus } from "@/lib/sums";

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/logg-inn");
  return user;
}

/** Forsiden: alle prosjekter brukeren er med i, med summer og verditall. RLS avgjør hva som vises. */
export async function getOverview() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select("id, code, name, byggherre, kontrakt, contract_sum, needs_check, created_at, changes(id, nr, title, status, amount, decided_at), project_members(user_id)")
    .order("created_at", { ascending: false });
  if (error) throw error;

  const year = Number(new Date().toLocaleDateString("en-CA", { year: "numeric", timeZone: "Europe/Oslo" }));
  let won = 0, wonCount = 0, pending = 0;
  const drafts: { projectId: string; changeId: string }[] = [];
  const projects = (data ?? []).map((p) => {
    const changes = p.changes.map((c) => ({ ...c, status: c.status as ChangeStatus }));
    const sums = projectSums({ contractSum: p.contract_sum, changes });
    for (const c of changes) {
      if (c.status === "godkjent" && c.decided_at && new Date(c.decided_at).getFullYear() === year) {
        won += Number(c.amount ?? 0);
        wonCount++;
      }
      if (c.status === "utkast") drafts.push({ projectId: p.id, changeId: c.id });
    }
    pending += sums.pending;
    return {
      ...p,
      sums,
      pendingCount: sums.pendingCount,
      draftCount: changes.filter((c) => c.status === "utkast").length,
      changeCount: changes.length,
      memberCount: p.project_members.length,
    };
  });
  return { year, won, wonCount, pending, drafts, projects };
}

export type ProjectPageData = NonNullable<Awaited<ReturnType<typeof getProject>>>;

/** Prosjektsiden. Returnerer null hvis prosjektet ikke finnes eller brukeren ikke er med. */
export async function getProject(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const supabase = await createClient();
  const [{ data: p }, { data: isInternal }] = await Promise.all([
    supabase
      .from("projects")
      .select(`id, code, name, byggherre, kontrakt, contract_sum, needs_check, company_id, created_by,
        changes(id, nr, title, status, amount, created_at, created_by, decided_at),
        project_members(user_id, role, added_at, users!project_members_user_id_fkey(id, name, email, active, company_id)),
        project_words(word, created_at),
        documents(id, filename, mime, size, received_at, from_user_id, source)`)
      .eq("id", id)
      .maybeSingle(),
    supabase.rpc("is_internal_member", { p_project: id }),
  ]);
  if (!p) return null;

  const { data: events } = await supabase
    .from("events")
    .select("id, at, type, data, actor_user_id, change_id")
    .eq("project_id", id)
    .order("at", { ascending: false })
    .limit(100);

  const changes = [...p.changes]
    .map((c) => ({ ...c, status: c.status as ChangeStatus }))
    .sort((a, b) => a.nr - b.nr);
  const members = p.project_members
    .filter((m) => m.users)
    .map((m) => ({ role: m.role, addedAt: m.added_at, ...m.users!, internal: m.users!.company_id === p.company_id }))
    .sort((a, b) => Number(b.internal) - Number(a.internal) || a.email.localeCompare(b.email));
  const people = new Map(members.map((m) => [m.id, m]));

  return {
    ...p,
    changes,
    members,
    people,
    words: [...p.project_words].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((w) => w.word),
    documents: [...p.documents].sort((a, b) => b.received_at.localeCompare(a.received_at)),
    events: events ?? [],
    sums: projectSums({ contractSum: p.contract_sum, changes }),
    canEdit: Boolean(isInternal),
  };
}
