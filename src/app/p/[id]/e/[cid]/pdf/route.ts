import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Åpner PDF-en med en signert lenke som gjelder i 10 minutter. RLS avgjør om brukeren får se den. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string; cid: string }> }) {
  const { id, cid } = await params;
  const supabase = await createClient();
  const { data: c } = await supabase.from("changes").select("pdf_path, project_id").eq("id", cid).maybeSingle();
  if (!c?.pdf_path || c.project_id !== id) return new NextResponse("Fant ikke PDF-en", { status: 404 });
  const { data } = await supabase.storage.from("prosjekter").createSignedUrl(c.pdf_path, 600);
  if (!data?.signedUrl) return new NextResponse("Fant ikke PDF-en", { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
