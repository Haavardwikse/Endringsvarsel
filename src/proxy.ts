import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Sider som kan åpnes uten innlogging.
const PUBLIC_PATHS = [/^\/logg-inn$/, /^\/registrer$/, /^\/auth\//, /^\/sikkerhet$/, /^\/svar\//, /^\/bli-med\//, /^\/api\/(inbound|webhooks)\//];

/**
 * Kjører før hver side: fornyer Supabase-økten (slik at brukeren ikke blir logget ut på mobilen)
 * og sender ikke-innloggede til /logg-inn. Selve tilgangskontrollen skjer i databasen (RLS).
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet, headers) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
        },
      },
    },
  );

  // Må kalles før noe annet, så et utløpt token fornyes.
  const { data } = await supabase.auth.getClaims();
  const loggedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;

  // Innloggingslenker som havner på forsiden med ?code= (f.eks. når Supabase faller tilbake til
  // hovedadressen) sendes videre til /auth/callback, som fullfører innloggingen.
  if (path === "/" && request.nextUrl.searchParams.has("code")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url);
  }

  if (!loggedIn && !PUBLIC_PATHS.some((re) => re.test(path))) {
    const url = request.nextUrl.clone();
    url.pathname = "/logg-inn";
    url.search = path === "/" ? "" : `?neste=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  // Ikke for statiske filer, bilder, manifest og service worker.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|icons/|manifest.webmanifest|sw.js|.*\\.(?:png|svg|jpg|jpeg|webp|ico)$).*)"],
};
