import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { editorProps } from "@/lib/change-data";
import { getProject, requireUser } from "@/lib/data";
import { displayName } from "@/lib/format";
import { ChangeEditor } from "../e/ChangeEditor";

export const metadata: Metadata = { title: "Ny endringsmelding" };

/** Tomt skjema. Utkastet lagres først når brukeren lagrer, legger til bilde eller sender. */
export default async function NewChangePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const p = await getProject(id);
  if (!p || !p.canEdit) notFound();
  return (
    <AppShell name={displayName(user)}>
      <div className="crumb"><Link href={`/p/${p.id}`}>← {p.name}</Link></div>
      <ChangeEditor {...editorProps(p, null)} />
    </AppShell>
  );
}
