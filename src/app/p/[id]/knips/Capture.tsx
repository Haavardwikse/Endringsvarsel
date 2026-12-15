"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { uploadAudio, uploadPhoto } from "@/lib/uploads";
import { saveDraft, suggestDraft } from "../e/actions";

const MAX_SECONDS = 180;

type Photo = { key: string; file: File; url: string; uploaded: boolean };

/** Velger et lydformat nettleseren kan ta opp i (Chrome/Android: webm, iPhone: mp4). */
function pickMime() {
  if (typeof MediaRecorder === "undefined") return null;
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function Capture({ projectId, voice }: { projectId: string; voice: boolean }) {
  const router = useRouter();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [audio, setAudio] = useState<{ blob: Blob; url: string; seconds: number } | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [text, setText] = useState("");
  const [showText, setShowText] = useState(!voice);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const changeId = useRef<string | null>(null);
  const audioPath = useRef<string | null>(null);
  const rec = useRef<{ mr: MediaRecorder; stream: MediaStream; timer: ReturnType<typeof setInterval>; started: number } | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  // Slå av mikrofonen hvis man går fra siden midt i et opptak.
  useEffect(() => () => {
    if (rec.current) {
      clearInterval(rec.current.timer);
      rec.current.stream.getTracks().forEach((t) => t.stop());
    }
  }, []);

  const addFiles = (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    setPhotos((p) => [...p, ...imgs.map((file) => ({ key: crypto.randomUUID(), file, url: URL.createObjectURL(file), uploaded: false }))].slice(0, 10));
  };

  const stopRecording = () => {
    const r = rec.current;
    if (!r) return;
    clearInterval(r.timer);
    if (r.mr.state !== "inactive") r.mr.stop();
  };

  const startRecording = async () => {
    setError(null);
    const mime = pickMime();
    if (mime === null || !navigator.mediaDevices?.getUserMedia) {
      setShowText(true);
      return setError("Denne nettleseren kan ikke ta opp lyd. Skriv noen ord i stedet.");
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setShowText(true);
      return setError("Fikk ikke bruke mikrofonen. Tillat mikrofon for denne siden i innstillingene, eller skriv noen ord i stedet.");
    }
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    const started = Date.now();
    mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      rec.current = null;
      setRecording(false);
      const blob = new Blob(chunks, { type: mr.mimeType || mime || "audio/webm" });
      const secs = Math.max(1, Math.round((Date.now() - started) / 1000));
      if (blob.size < 1000) return setError("Opptaket ble tomt. Prøv igjen.");
      audioPath.current = null;
      setAudio({ blob, url: URL.createObjectURL(blob), seconds: secs });
    };
    const timer = setInterval(() => {
      const s = Math.round((Date.now() - started) / 1000);
      setSeconds(s);
      if (s >= MAX_SECONDS) stopRecording();
    }, 250);
    rec.current = { mr, stream, timer, started };
    setSeconds(0);
    setAudio(null);
    setRecording(true);
    mr.start(1000);
  };

  const ready = !recording && (photos.length > 0 || audio !== null || text.trim().length > 0);

  const submit = async () => {
    setError(null);
    if (!navigator.onLine) return setError("Ingen dekning akkurat nå. Bildene og opptaket ligger her til du prøver igjen.");
    try {
      if (!changeId.current) {
        setStep("Lagrer …");
        const r = await saveDraft(projectId, null, { title: "", description: "", amount: null, days: null, aiFields: {} });
        if (!r.ok) throw new Error(r.error);
        changeId.current = r.changeId;
      }
      const id = changeId.current;
      const left = photos.filter((p) => !p.uploaded);
      for (const [i, p] of left.entries()) {
        setStep(left.length > 1 ? `Laster opp bilde ${i + 1} av ${left.length} …` : "Laster opp bildet …");
        await uploadPhoto(projectId, id, p.file);
        setPhotos((all) => all.map((x) => (x.key === p.key ? { ...x, uploaded: true } : x)));
      }
      if (audio && !audioPath.current) {
        setStep("Laster opp opptaket …");
        audioPath.current = await uploadAudio(projectId, id, audio.blob);
      }
      setStep(audio ? "Lytter og skriver forslag …" : "Ser på bildene og skriver forslag …");
      const r = await suggestDraft(projectId, id, audioPath.current, text);
      // Lyden slettes på serveren når den er lest, så neste forsøk må laste den opp på nytt.
      audioPath.current = null;
      if (!r.ok) throw new Error(r.error);
      router.push(`/p/${projectId}/e/${id}${r.warning ? `?ki=${r.warning}` : ""}`);
    } catch (e) {
      setStep(null);
      setError(e instanceof Error && e.message ? e.message : "Noe gikk galt. Prøv igjen.");
    }
  };

  const busy = step !== null;

  return (
    <div className="knips">
      <h1 style={{ marginBottom: 4 }}>Knips og snakk</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        Ta bilde av det som avviker, og si med egne ord hva som skjedde. Varselvakt skriver forslaget. Du sjekker før noe sendes.
      </p>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>1. Bilder</h3>
        <div className="knips-row">
          <button type="button" className="big" disabled={busy} onClick={() => camera.current?.click()}>📷 Ta bilde</button>
          <button type="button" className="big secondary" disabled={busy} onClick={() => gallery.current?.click()}>🖼 Fra bilder</button>
        </div>
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label="Ta bilde"
          onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
        <input ref={gallery} type="file" accept="image/*" multiple hidden aria-label="Velg bilder"
          onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
        {photos.length > 0 && (
          <div className="thumbs">
            {photos.map((p) => (
              <span key={p.key} style={{ position: "relative" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="Valgt bilde" />
                {!p.uploaded && !busy && (
                  <button type="button" className="link small" aria-label="Fjern bilde"
                    style={{ position: "absolute", top: 2, right: 4, color: "#fff", textDecoration: "none", textShadow: "0 1px 2px #000" }}
                    onClick={() => setPhotos((x) => x.filter((y) => y.key !== p.key))}>✕</button>
                )}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h3 style={{ marginTop: 0 }}>2. Si hva som skjedde</h3>
        {voice && (
          <>
            <p className="small muted" style={{ marginTop: 0 }}>
              Hva er det, hvor er det, hvem ga beskjed, og hva betyr det for tid, folk og maskiner? Nevn pris hvis du vet den.
            </p>
            <button type="button" className={`talk ${recording ? "on" : ""}`} disabled={busy}
              aria-pressed={recording} onClick={() => (recording ? stopRecording() : void startRecording())}>
              <span className="dot" aria-hidden />
              {recording ? `Stopp · ${mmss(seconds)}` : audio ? "Ta opp på nytt" : "Trykk og snakk"}
            </button>
            {audio && !recording && (
              <div className="row" style={{ marginTop: 10 }}>
                <audio controls src={audio.url} style={{ flex: 1, minWidth: 0, height: 40 }} />
                <button type="button" className="link small" disabled={busy} onClick={() => { setAudio(null); audioPath.current = null; }}>Slett</button>
              </div>
            )}
            {!showText && (
              <p className="small" style={{ marginBottom: 0 }}>
                <button type="button" className="link small" onClick={() => setShowText(true)}>Vil heller skrive</button>
              </p>
            )}
          </>
        )}
        {showText && (
          <textarea aria-label="Skriv hva som skjedde" placeholder="F.eks. Fant gammel kum ved akse C4, ikke på tegning. Per hos byggherren sa fjern den. Ca. en dag med gravemaskin og to mann."
            value={text} maxLength={5000} onChange={(e) => setText(e.target.value)} disabled={busy} style={{ marginTop: voice ? 12 : 0 }} />
        )}
      </div>

      {error && <p role="alert" className="small" style={{ color: "var(--red)" }}>{error}</p>}
      <button type="button" className="big green" style={{ width: "100%", marginTop: 16 }} disabled={!ready || busy} onClick={() => void submit()}>
        {step ?? "Lag forslag"}
      </button>
      {busy && <p className="small muted" role="status" style={{ textAlign: "center" }}>Dette tar vanligvis 10–30 sekunder.</p>}
    </div>
  );
}
