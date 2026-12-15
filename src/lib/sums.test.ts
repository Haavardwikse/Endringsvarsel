import { describe, expect, it } from "vitest";
import { changeNr, changeSums, formatKr, projectSums } from "./sums";

describe("projectSums", () => {
  it("uten endringer er alt lik kontraktssummen", () => {
    expect(projectSums({ contractSum: 1_000_000, changes: [] })).toEqual({
      before: 1_000_000, approved: 0, pending: 0, after: 1_000_000, possible: 1_000_000, approvedCount: 0, pendingCount: 0,
    });
  });

  it("teller godkjente og til behandling, ikke utkast og avviste", () => {
    const s = projectSums({
      contractSum: 1_000_000,
      changes: [
        { status: "godkjent", amount: 43_000 },
        { status: "godkjent", amount: 12_500 },
        { status: "sendt", amount: 80_000 },
        { status: "avvist", amount: 999_999 },
        { status: "utkast", amount: 555_555 },
        { status: "utkast", amount: null },
      ],
    });
    expect(s.approved).toBe(55_500);
    expect(s.after).toBe(1_055_500);
    expect(s.pending).toBe(80_000);
    expect(s.possible).toBe(1_135_500);
    expect(s.approvedCount).toBe(2);
    expect(s.pendingCount).toBe(1);
  });

  it("fradrag (negative beløp) trekker fra", () => {
    const s = projectSums({
      contractSum: 500_000,
      changes: [
        { status: "godkjent", amount: 20_000 },
        { status: "godkjent", amount: -35_000 },
        { status: "sendt", amount: -5_000 },
      ],
    });
    expect(s.approved).toBe(-15_000);
    expect(s.after).toBe(485_000);
    expect(s.pending).toBe(-5_000);
    expect(s.possible).toBe(480_000);
  });

  it("tåler beløp som tekst fra databasen (numeric) og øre uten avrundingsfeil", () => {
    const s = projectSums({
      contractSum: "1000000.10",
      changes: [
        { status: "godkjent", amount: "0.10" },
        { status: "godkjent", amount: "0.20" },
      ],
    });
    expect(s.after).toBe(1_000_000.4);
  });

  it("prosjekt uten kontraktssum regnes fra 0", () => {
    expect(projectSums({ contractSum: null, changes: [{ status: "godkjent", amount: 10 }] }).after).toBe(10);
  });

  it("ugyldig beløp gir feil i stedet for feil sum", () => {
    expect(() => projectSums({ contractSum: "abc", changes: [] })).toThrow();
  });
});

describe("changeSums", () => {
  it("viser før, denne og etter", () => {
    expect(changeSums(1_055_500, -12_000)).toEqual({ before: 1_055_500, change: -12_000, after: 1_043_500 });
  });
});

describe("formatering", () => {
  it("formaterer kroner på norsk", () => {
    expect(formatKr(1_234_567).replace(/\s/g, " ")).toBe("1 234 567 kr");
    expect(formatKr(43_000, { sign: true }).replace(/\s/g, " ")).toBe("+43 000 kr");
    expect(formatKr(-12_000, { sign: true }).replace(/\s/g, " ")).toBe("−12 000 kr");
  });
  it("nummererer endringer", () => {
    expect(changeNr(5)).toBe("E-05");
    expect(changeNr(123)).toBe("E-123");
  });
});

describe("runningAfter", () => {
  it("viser kontraktssum etter hver godkjent endring, ikke for andre", async () => {
    const { runningAfter } = await import("./sums");
    const r = runningAfter(1_000_000, [
      { status: "godkjent" as const, amount: 43_000 },
      { status: "sendt" as const, amount: 10_000 },
      { status: "avvist" as const, amount: 5_000 },
      { status: "godkjent" as const, amount: -3_000 },
    ]);
    expect(r.map((x) => x.after)).toEqual([1_043_000, null, null, 1_040_000]);
  });
});
