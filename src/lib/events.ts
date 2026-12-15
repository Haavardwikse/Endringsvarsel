import { changeNr, displayName, krS } from "./format";

type Ev = { type: string; data: unknown; actor_user_id: string | null };
type Person = { name: string | null; email: string };

const ROLE: Record<string, string> = { approver: "godkjenner", copy: "kopi" };
const FIELD: Record<string, string> = { name: "navn", byggherre: "byggherre", kontrakt: "kontrakt", contract_sum: "kontraktssum" };

/** Gjør en rad i loggen om til en setning på norsk. */
export function describeEvent(e: Ev, people: Map<string, Person>): string {
  const d = (e.data ?? {}) as Record<string, unknown>;
  const actor = e.actor_user_id ? people.get(e.actor_user_id) : undefined;
  const who = actor ? displayName(actor) : "Varselvakt";
  const person = (id: unknown, email: unknown) => {
    const p = typeof id === "string" ? people.get(id) : undefined;
    return p ? displayName(p) : String(email ?? "en deltaker");
  };
  switch (e.type) {
    case "project.created": return `Prosjektet ble opprettet av ${who}`;
    case "project.confirmed": return `${who} bekreftet prosjektopplysningene`;
    case "project.updated": {
      const fields = Object.keys(d).filter((k) => k !== "needs_check").map((k) => FIELD[k] ?? k);
      return `${who} endret ${fields.join(", ") || "prosjektopplysningene"}`;
    }
    case "member.added": return `${person(d.user_id, d.email)} lagt til som ${ROLE[String(d.role)] ?? "deltaker"} av ${who}`;
    case "member.role_changed":
      return d.til === "approver"
        ? `${person(d.user_id, d.email)} fikk fullmakt til å godkjenne (${who})`
        : `${person(d.user_id, d.email)} er ikke lenger godkjenner (${who})`;
    case "member.removed": return `${person(d.user_id, d.email)} fjernet av ${who}`;
    case "member.joined": return `${person(d.user_id, d.email)} ble med i prosjektet`;
    case "change.created": return `${changeNr(Number(d.nr))}: utkast laget av ${who}`;
    case "change.sent": return `${changeNr(Number(d.nr))} sendt av ${who}${typeof d.amount === "number" ? ` (${krS(d.amount)})` : ""}`;
    case "change.delivered":
    case "change.resent": {
      const failed = Array.isArray(d.failed) ? d.failed.length : 0;
      const verb = e.type === "change.resent" ? "Sendt på nytt" : "Sendt på e-post";
      return `${verb} til ${d.sent} ${Number(d.sent) === 1 ? "person" : "personer"} med ${String(d.pdf ?? "PDF")} vedlagt${failed ? `. Feilet for ${failed}` : ""}`;
    }
    case "mail.delivered": return `${changeNr(Number(d.nr))} levert til ${person(d.user_id, d.email)}`;
    case "mail.opened": return `${changeNr(Number(d.nr))} åpnet av ${person(d.user_id, d.email)}`;
    case "mail.bounced": return `${changeNr(Number(d.nr))} kom ikke frem til ${person(d.user_id, d.email)}`;
    case "change.decided": {
      const status = d.status === "godkjent" ? "Godkjent" : "Avvist";
      const by = person(d.decided_by, "");
      const via = d.via === "manual" ? ` (registrert av ${who})` : d.via === "email_reply" ? " (svar på e-post)" : "";
      return `${status} av ${by}${via}${d.comment ? `: «${String(d.comment)}»` : ""}`;
    }
    case "company.registered": return `Firmaet ble registrert av ${who}`;
    default: return e.type;
  }
}
