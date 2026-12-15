"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { GuideDef, GuideStep } from "@/lib/guides";

/** Hva brukeren har sett, lagret på enheten. «av» betyr at brukeren har hoppet over omvisningene. */
const STORAGE_KEY = "varselvakt.omvisning";
/** Hjelpeknappen i toppmenyen sender denne hendelsen for å starte omvisningen for siden på nytt. */
export const GUIDE_EVENT = "varselvakt:omvisning";

type Seen = { av?: boolean; sett: string[] };

function readSeen(): Seen {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<Seen> | null;
    return { av: Boolean(raw?.av), sett: Array.isArray(raw?.sett) ? raw.sett.filter((x) => typeof x === "string") : [] };
  } catch {
    return { sett: [] };
  }
}

function writeSeen(update: (s: Seen) => Seen) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(update(readSeen())));
  } catch {
    // Privat modus eller full lagring: omvisningen vises da bare igjen neste gang.
  }
}

/** Første synlige element for steget. Elementer som er skjult (f.eks. bare for PC eller mobil) hoppes over. */
function findTarget(step: GuideStep): HTMLElement | null {
  if (!step.target) return null;
  const all = document.querySelectorAll<HTMLElement>(`[data-omvisning="${step.target}"]`);
  for (const el of all) if (el.getClientRects().length > 0) return el;
  return null;
}

type Box = { top: number; left: number; width: number; height: number };
const PAD = 6;

/**
 * Omvisning: uthever én knapp eller funksjon om gangen og forklarer den.
 * Vises automatisk første gang brukeren kommer til en side, og kan startes igjen med «?» i toppmenyen.
 * Merk elementene med data-omvisning="navn" og beskriv stegene i src/lib/guides.ts.
 */
export function Guide({ id, steps }: GuideDef) {
  const [active, setActive] = useState<GuideStep[] | null>(null);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [narrow, setNarrow] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const start = useCallback(() => {
    // Ta bare med steg der knappen faktisk finnes på siden (rolle og skjermstørrelse avgjør).
    const visible = steps.filter((s) => !s.target || findTarget(s));
    if (!visible.length) return;
    setI(0);
    setActive(visible);
  }, [steps]);

  const close = useCallback((all = false) => {
    writeSeen((s) => ({ av: s.av || all, sett: [...new Set([...s.sett, id])] }));
    setActive(null);
    setBox(null);
  }, [id]);

  // Automatisk første gang. Litt forsinket, så siden rekker å tegne seg.
  useEffect(() => {
    const seen = readSeen();
    if (seen.av || seen.sett.includes(id)) return;
    const t = window.setTimeout(start, 500);
    return () => window.clearTimeout(t);
  }, [id, start]);

  useEffect(() => {
    window.addEventListener(GUIDE_EVENT, start);
    return () => window.removeEventListener(GUIDE_EVENT, start);
  }, [start]);

  const step = active?.[i];

  // Rull til elementet og følg det hvis siden flytter seg (skjermvending, tastatur, bilder som lastes).
  useLayoutEffect(() => {
    if (!step) return;
    const el = findTarget(step);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    let frame = 0;
    const measure = () => {
      setNarrow(window.innerWidth < 640);
      const target = findTarget(step);
      if (!target) setBox(null);
      else {
        const r = target.getBoundingClientRect();
        setBox((b) =>
          b && b.top === r.top && b.left === r.left && b.width === r.width && b.height === r.height
            ? b
            : { top: r.top, left: r.left, width: r.width, height: r.height },
        );
      }
      frame = requestAnimationFrame(measure);
    };
    measure();
    return () => cancelAnimationFrame(frame);
  }, [step]);

  useEffect(() => {
    if (!step) return;
    nextRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") setI((n) => Math.min(n + 1, (active?.length ?? 1) - 1));
      else if (e.key === "ArrowLeft") setI((n) => Math.max(n - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, active, close]);

  if (!active || !step) return null;

  const last = i === active.length - 1;
  const spot = box && { top: box.top - PAD, left: box.left - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 };

  // Plassering av forklaringen: under eller over elementet på PC, som et ark nederst (eller øverst) på mobil.
  let cardStyle: React.CSSProperties;
  if (!spot) {
    cardStyle = { top: "22vh", left: 0, right: 0, margin: "0 auto" };
  } else if (narrow) {
    const targetLow = spot.top + spot.height / 2 > window.innerHeight * 0.55;
    cardStyle = targetLow ? { top: 12, left: 12, right: 12 } : { bottom: 12, left: 12, right: 12 };
  } else {
    const w = 360;
    const left = Math.min(Math.max(12, spot.left + spot.width / 2 - w / 2), window.innerWidth - w - 12);
    const below = spot.top + spot.height + 14;
    const fitsBelow = below + 230 < window.innerHeight;
    cardStyle = fitsBelow
      ? { top: below, left, width: w }
      : { bottom: Math.max(12, window.innerHeight - spot.top + 14), left, width: w };
  }

  return createPortal(
    <div className="guide" data-testid="omvisning">
      {spot ? (
        <div className="guide-spot" style={spot} aria-hidden="true" />
      ) : (
        <div className="guide-dim" aria-hidden="true" />
      )}
      <div className="guide-card" style={cardStyle} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={cardRef}>
        <div className="guide-count">
          Omvisning · {i + 1} av {active.length}
        </div>
        <h3 id={titleId}>{step.title}</h3>
        <p>{step.body}</p>
        <div className="guide-dots" aria-hidden="true">
          {active.map((_, n) => <span key={n} className={n === i ? "on" : ""} />)}
        </div>
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap", gap: 8 }}>
          <button type="button" className="link small" onClick={() => close(true)}>Hopp over</button>
          <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
            {i > 0 && <button type="button" className="secondary" onClick={() => setI(i - 1)}>Tilbake</button>}
            <button type="button" ref={nextRef} onClick={() => (last ? close() : setI(i + 1))}>
              {last ? "Ferdig" : "Neste"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** «?» i toppmenyen: viser omvisningen for siden du er på. */
export function GuideButton() {
  return (
    <button
      type="button"
      className="secondary help"
      data-omvisning="hjelp"
      aria-label="Vis omvisning for denne siden"
      title="Vis omvisning"
      onClick={() => window.dispatchEvent(new Event(GUIDE_EVENT))}
    >
      ?
    </button>
  );
}
