import Link from "next/link";

export default function NotFound() {
  return (
    <main className="join">
      <div className="card">
        <h2>Fant ikke siden</h2>
        <p className="muted">Den finnes ikke, eller du har ikke tilgang til den.</p>
        <Link href="/"><button>Til prosjektene</button></Link>
      </div>
    </main>
  );
}
