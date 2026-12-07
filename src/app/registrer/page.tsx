import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/Logo";
import { getCurrentUser } from "@/lib/supabase/server";
import { RegisterForm } from "./RegisterForm";

export const metadata: Metadata = { title: "Kom i gang" };

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user?.company_id) redirect("/");
  return (
    <main className="join">
      <div className="card">
        <div style={{ marginBottom: 26 }}><Link href="/"><Brand /></Link></div>
        <RegisterForm loggedIn={Boolean(user)} />
        <p className="small muted" style={{ marginBottom: 0 }}><Link href="/sikkerhet">Sikkerhet og personvern</Link></p>
      </div>
    </main>
  );
}
