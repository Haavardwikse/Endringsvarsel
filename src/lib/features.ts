/**
 * Funksjoner som er bygget i appen, men som trenger oppsett utenfor koden før de virker.
 * Så lenge de er av, skal appen ikke love dem til brukerne (ingen adresser å sende til, ingen
 * «svar på e-posten med GODKJENT», ingen Microsoft-knapp som gir feil).
 */

/** Innkommende e-post til prosjektadressene (f.eks. fsg@varselvakt.no): dokumenter, kontrakter og svar på e-post. */
export const inboundMailEnabled = () => process.env.MAIL_INBOUND_ENABLED === "1";

/** «Fortsett med Microsoft». Krever at Azure (Entra ID) er satt opp i Supabase. */
export const microsoftLoginEnabled = () => process.env.MICROSOFT_LOGIN_ENABLED === "1";
