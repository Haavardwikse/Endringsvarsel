import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { aiSuggestEnabled, transcribeEnabled } from "@/lib/ai";
import { getProject, requireUser } from "@/lib/data";
import { displayName } from "@/lib/format";
import { Capture } from "./Capture";

export const metadata: Metadata = { title: "Knips og snakk" };
// Tale til tekst og KI-forslaget kan ta litt tid.
export const maxDuration = 120;

/** Bilde + tale inn, forslag til endringsmelding ut. Formannen trenger ikke skrive. */
export default async function CapturePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const p = await getProject(id);
  if (!p || !p.canEdit) notFound();
  if (!aiSuggestEnabled()) redirect(`/p/${p.id}/ny`);
  return (
    <AppShell name={displayName(user)}>
      <div className="crumb"><Link href={`/p/${p.id}`}>← {p.name}</Link></div>
      <Capture projectId={p.id} voice={transcribeEnabled()} />
    </AppShell>
  );
}
