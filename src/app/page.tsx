import { redirect } from "next/navigation";
import { TopBar } from "@/components/TopBar";
import { getCurrentUser } from "@/lib/supabase/server";

/** Forsiden. Verditall og prosjektkort kommer i steg 2. */
export default async function Home() {
  const user = await getCurrentUser();
  if (!user) redirect("/logg-inn");
  const name = user.name || user.email;

  return (
    <>
      <TopBar name={name} />
      <main className="wrap">
        <h1>Hei, {name.split(" ")[0]}</h1>
        <p className="muted">Du er logget inn som {user.email}.</p>
        <div className="card" style={{ marginTop: 24 }}>
          <h3>Prosjektene dine kommer her</h3>
          <p className="muted" style={{ marginBottom: 0 }}>
            {user.company_id
              ? "Prosjektlisten med verditall bygges i neste steg."
              : "Du er ikke knyttet til et firma ennå. Du ser prosjekter du blir invitert til."}
          </p>
        </div>
      </main>
    </>
  );
}
