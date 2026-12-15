// Summene for et prosjekt. Én funksjon, brukt overalt (app, e-post, PDF, eksport).
//
//   before   = kontraktssum før endringer
//   approved = sum av godkjente endringer
//   pending  = sum av endringer til behandling (sendt, ikke besvart)
//   after    = before + approved
//   possible = after + pending
//
// Utkast og avviste endringer teller ikke. Fradrag er negative beløp.
// Alle beløp er eks. mva. Vi regner i øre (heltall) for å unngå avrundingsfeil.

export type ChangeStatus = "utkast" | "sendt" | "godkjent" | "avvist";

export type SumInput = {
  contractSum: number | string | null;
  changes: { status: ChangeStatus; amount: number | string | null }[];
};

export type ProjectSums = {
  before: number;
  approved: number;
  pending: number;
  after: number;
  possible: number;
  approvedCount: number;
  pendingCount: number;
};

const toOre = (v: number | string | null | undefined): number => {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "string" ? Number(v) : v;
  if (!Number.isFinite(n)) throw new Error(`Ugyldig beløp: ${v}`);
  return Math.round(n * 100);
};
const fromOre = (o: number) => o / 100;

export function projectSums({ contractSum, changes }: SumInput): ProjectSums {
  const before = toOre(contractSum);
  let approved = 0, pending = 0, approvedCount = 0, pendingCount = 0;
  for (const c of changes) {
    if (c.status === "godkjent") { approved += toOre(c.amount); approvedCount++; }
    else if (c.status === "sendt") { pending += toOre(c.amount); pendingCount++; }
  }
  return {
    before: fromOre(before),
    approved: fromOre(approved),
    pending: fromOre(pending),
    after: fromOre(before + approved),
    possible: fromOre(before + approved + pending),
    approvedCount,
    pendingCount,
  };
}

/** «Før denne endringen», «denne endringen» og «etter endringen», slik e-posten og PDF-en viser dem. */
export function changeSums(beforeSum: number | string, amount: number | string) {
  const b = toOre(beforeSum), a = toOre(amount);
  return { before: fromOre(b), change: fromOre(a), after: fromOre(b + a) };
}

const nok = new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 0 });

/** 1234567 → «1 234 567 kr». Med fortegn: «+43 000 kr» / «−12 000 kr». */
export function formatKr(n: number, opts: { sign?: boolean } = {}): string {
  const abs = nok.format(Math.abs(Math.round(n)));
  const sign = opts.sign ? (n > 0 ? "+" : n < 0 ? "−" : "") : n < 0 ? "−" : "";
  return `${sign}${abs} kr`;
}

/** 5 → «E-05» */
export const changeNr = (nr: number) => `E-${String(nr).padStart(2, "0")}`;

/** Kontraktssum etter hver godkjent endring, i rekkefølge (tabellen på prosjektsiden og rapporten). */
export function runningAfter<T extends { status: ChangeStatus; amount: number | string | null }>(
  contractSum: number | string | null,
  changes: T[],
): { change: T; after: number | null }[] {
  let run = toOre(contractSum);
  return changes.map((change) => {
    if (change.status !== "godkjent") return { change, after: null };
    run += toOre(change.amount);
    return { change, after: fromOre(run) };
  });
}
