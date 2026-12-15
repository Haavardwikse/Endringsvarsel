# Varselvakt – regler for koding

Les også AGENTS.md (Next.js 16 har endringer: les dokumentasjonen i node_modules/next/dist/docs/ før du skriver Next-kode).

- All tekst i grensesnittet er på norsk bokmål, kort og uten IT-sjargong.
- Velg den enkleste løsningen som er trygg. Ingen nye avhengigheter uten god grunn.
- Tilgang håndheves i databasen med RLS. Klienten bruker bare den offentlige nøkkelen.
  `createAdminClient()` (secret key) går forbi RLS: bruk den bare på serveren, og sjekk tilgang eksplisitt først.
- `events` kan bare få nye rader. Ikke prøv å endre eller slette der.
- Status på endringer (sendt, godkjent, avvist) settes bare på serveren. Klienten kan bare redigere utkast.
- Summer regnes alltid med `projectSums` / `changeSums` i `src/lib/sums.ts`.
- GET-forespørsler endrer aldri noe (sikkerhetsfiltre i e-post åpner lenker automatisk).
- Valider alle inndata med Zod.
- Nye tabeller: migrering i `supabase/migrations/`, RLS på, test i `tests/db/`.
- Kjør `npm run lint && npm run typecheck && npm test && npm run test:db` før du er ferdig.
- Utseendet følger prototypen. Bruk klassene i `src/styles/varselvakt.css` og Tailwind til layout.
