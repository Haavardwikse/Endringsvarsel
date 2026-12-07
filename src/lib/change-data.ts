import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getProject } from "@/lib/data";
import type { EditorProps } from "@/app/p/[id]/e/ChangeEditor";

export async function getChange(projectId: string, changeId: string) {
  if (!/^[0-9a-f-]{36}$/.test(changeId)) return null;
  const p = await getProject(projectId);
  if (!p) return null;
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("changes")
    .select("*, change_photos(id, storage_path, taken_at), change_recipients(user_id, email, role_at_send, delivered_at, opened_at, bounced_at)")
    .eq("id", changeId)
    .eq("project_id", projectId)
    .maybeSingle();
  if (!c) return null;
  const paths = c.change_photos.map((x) => x.storage_path);
  const { data: signed } = paths.length
    ? await supabase.storage.from("prosjekter").createSignedUrls(paths, 600)
    : { data: [] as { path: string | null; signedUrl: string }[] };
  const urlOf = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const photos = c.change_photos.map((x) => ({ id: x.id, url: urlOf.get(x.storage_path) ?? null }));
  const { data: events } = await supabase
    .from("events")
    .select("id, at, type, data, actor_user_id, change_id")
    .eq("change_id", changeId)
    .order("at", { ascending: true });
  return { p, c, photos, events: events ?? [] };
}

export function editorProps(p: NonNullable<Awaited<ReturnType<typeof getProject>>>, c: EditorProps["change"]): EditorProps {
  return {
    project: {
      id: p.id,
      name: p.name,
      currentSum: p.sums.after,
      contractSum: p.sums.before,
      approved: p.sums.approved,
    },
    recipients: p.members.map((m) => ({ id: m.id, name: m.name || m.email, approver: m.role === "approver" })),
    change: c,
    nextNr: (p.changes.reduce((n, x) => Math.max(n, x.nr), 0) || 0) + 1,
  };
}
