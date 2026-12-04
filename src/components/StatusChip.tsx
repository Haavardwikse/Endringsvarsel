export type Status = "utkast" | "sendt" | "godkjent" | "avvist" | "invitert" | "aktiv";

const LABEL: Record<Status, string> = {
  utkast: "Utkast",
  sendt: "Til behandling",
  godkjent: "Godkjent",
  avvist: "Avvist",
  invitert: "Invitert",
  aktiv: "Aktiv",
};

/** Statusmerke med farget prikk, som i prototypen. */
export function StatusChip({ status }: { status: Status }) {
  return <span className={`chip s-${status}`}>{LABEL[status]}</span>;
}
