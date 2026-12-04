# Varselvakt

Meld endringer på byggeplassen og få dem godkjent, så tilleggsarbeid blir betalt.
Nettapp (PWA) for entreprenører og underentreprenører i bygg og anlegg.

**Teknikk:** Next.js 16 (App Router) + TypeScript + Tailwind · Supabase (Postgres, Auth, Storage) i EU · Vercel (fra1).

## Kom i gang lokalt

Du trenger **Node 20.9+** og **Docker Desktop** (Supabase kjører i Docker på maskinen din).

```bash
npm install
npm run db:start          # starter Supabase lokalt og kjører migreringene (første gang tar det noen minutter)
cp .env.example .env.local
npx supabase status -o env   # kopier API_URL, PUBLISHABLE_KEY og SECRET_KEY inn i .env.local
npm run dev               # http://localhost:3000
```

I `.env.local`:

```
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY>
SUPABASE_SECRET_KEY=<SECRET_KEY>
```

### Logge inn lokalt

Varselvakt oppretter aldri brukere ved innlogging. Lag en testbruker først:

```bash
curl -s -X POST http://127.0.0.1:54321/auth/v1/admin/users \
  -H "apikey: <SECRET_KEY>" -H "Authorization: Bearer <SECRET_KEY>" -H "Content-Type: application/json" \
  -d '{"email":"kari@test.no","email_confirm":true,"user_metadata":{"name":"Kari Nilsen"}}'
```

Gå til http://localhost:3000, skriv inn `kari@test.no` og trykk «Send innloggingslenke».
E-posten havner i **Mailpit** på http://127.0.0.1:54324. Trykk på lenken, eller skriv inn koden.

## Tester

| Kommando | Hva | Trenger |
|---|---|---|
| `npm test` | Enhetstester (summer, hjelpefunksjoner) | ingenting |
| `npm run test:db` | Tilgangsregler (RLS): firmaene holdes adskilt, loggen kan ikke endres osv. | `npm run db:start` |
| `npx playwright test` | Ende til ende i nettleser, mobil og PC | `npm run db:start` og `.env.local` (kjør `set -a; . ./.env.local; set +a` først). Første gang: `npx playwright install chromium` |
| `npm run lint` / `npm run typecheck` | Kodekvalitet | ingenting |

Alt kjører også automatisk på GitHub for hver pull request.

## Mappestruktur

```
src/app/            sider og ruter (norske navn, som i prototypen: /logg-inn, /p/[id], /svar/[token] …)
src/components/     felles UI (logo, toppmeny, statusmerker)
src/lib/            logikk uten UI (summer, Supabase-klienter, validering)
src/styles/         designsystemet fra prototypen
src/proxy.ts        fornyer innloggingen og sender ikke-innloggede til /logg-inn
supabase/migrations databaseskjema, tilgangsregler og triggere
supabase/templates  e-postmaler for innlogging
tests/db            tester av tilgangsregler mot lokal database
tests/e2e           Playwright-tester
```

## Endre databasen

Lag en ny fil i `supabase/migrations/` (aldri endre en som er kjørt i produksjon), og kjør:

```bash
npm run db:reset     # kjører alle migreringer på nytt lokalt
npm run db:types     # oppdaterer TypeScript-typene
npm run test:db
```
