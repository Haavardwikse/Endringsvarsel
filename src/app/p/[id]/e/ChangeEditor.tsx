"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { Modal } from "@/components/Modal";
import { shrinkImage } from "@/lib/images";
import { changeNr, formatKr } from "@/lib/sums";
import { createClient } from "@/lib/supabase/client";
import { deleteDraft, removePhoto, saveDraft, sendChange, type DraftInput } from "./actions";

type AiMark = "ai" | "missing";
type Field = "title" | "description" | "amount" | "days";

export type EditorProps = {
  project: { id: string; name: string; currentSum: number; contractSum: number; approved: number };
  recipients: { id: string; name: string; approver: boolean }[];
  change: {
    id: string;
    nr: number;
    title: string;
    description: string;
    amount: number | null;
    days: number | null;
    aiFields: Record<string, AiMark>;
    photos: { id: string; url: string | null }[];
  } | null;
  nextNr: number;
};

const MIC = (
  <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);

/** «1 250 000» / «1250000,5» → tall. Tomt → null. */
const parseAmount = (s: string) => {
  const t = s.replace(/\s| |kr/gi, "").replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? Math.abs(n) : NaN;
};

export function ChangeEditor({ project, recipients, change, nextNr }: EditorProps) {
  const router = useRouter();
  const [changeId, setChangeId] = useState(change?.id ?? null);
  const [title, setTitle] = useState(change?.title ?? "");
  const [description, setDescription] = useState(change?.description ?? "");
  const [dir, setDir] = useState<"+" | "-">(change?.amount != null && change.amount < 0 ? "-" : "+");
  const [amountText, setAmountText] = useState(change?.amount == null ? "" : String(Math.abs(change.amount)));
  const [daysText, setDaysText] = useState(change?.days ? String(change.days) : "");
  const [ai, setAi] = useState<Record<string, AiMark>>(change?.aiFields ?? {});
  const [photos, setPhotos] = useState(change?.photos ?? []);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [checkedAi, setCheckedAi] = useState(false);
  const [pending, start] = useTransition();
  const titleRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  const amountAbs = parseAmount(amountText);
  const amount = amountAbs == null || Number.isNaN(amountAbs) ? null : dir === "-" ? -amountAbs : amountAbs;
  const approvers = recipients.filter((r) => r.approver);
  const nr = change?.nr ?? nextNr;

  const clearAi = (f: Field) => setAi((a) => {
    if (!a[f]) return a;
    const { [f]: _removed, ...rest } = a;
    void _removed;
    return rest;
  });
  const cls = (f: Field) => (ai[f] === "missing" || (f === "amount" && error && amount === null) ? "need" : ai[f] ? "ai" : "");
  const tag = (f: Field) =>
    ai[f] === "missing" ? <span className="aitag need">Ikke nevnt i opptaket – fyll inn</span> : ai[f] ? <span className="aitag">Fra talemelding – sjekk</span> : null;

  const input = (): DraftInput => ({
    title: title.trim(),
    description: description.trim(),
    amount,
    days: daysText ? Math.max(0, Math.round(Number(daysText) || 0)) : null,
    aiFields: ai,
  });

  const ensureSaved = async (): Promise<string | null> => {
    const r = await saveDraft(project.id, changeId, input());
    if (!r.ok) {
      setError(r.error);
      return null;
    }
    if (!changeId) setChangeId(r.changeId);
    return r.changeId;
  };

  const onSave = () => start(async () => {
    setError(null);
    if (!title.trim() && !description.trim()) return setError("Skriv litt om endringen først.");
    if (Number.isNaN(amountAbs)) return setError("Skriv beløpet med tall.");
    if (await ensureSaved()) router.push(`/p/${project.id}`);
  });

  const onPreview = () => {
    setError(null);
    if (!title.trim()) {
      titleRef.current?.focus();
      return setError("Skriv kort hva endringen gjelder.");
    }
    if (amount === null) {
      amountRef.current?.focus();
      return setError("Fyll inn beløp (0 hvis det bare gjelder tid).");
    }
    setPreview(true);
  };

  const onSend = () => start(async () => {
    const id = await ensureSaved();
    if (!id) return;
    const r = await sendChange(project.id, id, input(), checkedAi);
    if (r && !r.ok) setError(r.error);
  });

  const onFiles = async (files: File[]) => {
    if (!files.length) return;
    setError(null);
    const id = changeId ?? (await ensureSaved());
    if (!id) return;
    const supabase = createClient();
    for (const file of files) {
      if (file.size > 25 * 1024 * 1024) { setError(`${file.name} er større enn 25 MB.`); continue; }
      setUploading((n) => n + 1);
      try {
        const blob = await shrinkImage(file);
        const ext = blob.type === "image/jpeg" ? "jpg" : (file.name.split(".").pop() ?? "bin").toLowerCase();
        const path = `${project.id}/bilder/${id}/${crypto.randomUUID()}.${ext}`;
        const up = await supabase.storage.from("prosjekter").upload(path, blob, { contentType: blob.type || file.type });
        if (up.error) throw up.error;
        const { data, error: e } = await supabase
          .from("change_photos")
          .insert({ change_id: id, storage_path: path, taken_at: new Date(file.lastModified).toISOString() })
          .select("id")
          .single();
        if (e || !data) throw e;
        setPhotos((p) => [...p, { id: data.id, url: URL.createObjectURL(blob) }]);
      } catch {
        setError(`Kunne ikke laste opp ${file.name}.`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    // Nytt utkast: bytt til utkastets egen adresse, så det ikke lages et nytt ved neste lagring.
    if (!changeId) router.replace(`/p/${project.id}/e/${id}`);
  };

  const calc = useMemo(() => {
    const a = amount ?? 0;
    return (
      <table className="calc">
        <tbody>
          <tr><td>Kontraktssum før endringer</td><td className="num">{formatKr(project.contractSum)}</td></tr>
          <tr><td>Godkjente endringer så langt</td><td className={`num ${project.approved < 0 ? "minus" : "plus"}`}>{formatKr(project.approved, { sign: true })}</td></tr>
          <tr><td><b>Nå</b></td><td className="num"><b>{formatKr(project.currentSum)}</b></td></tr>
          <tr><td>Denne endringen</td><td className={`num ${a < 0 ? "minus" : "plus"}`}>{formatKr(a, { sign: true })}</td></tr>
          <tr className="tot"><td>Etter denne endringen</td><td className="num" style={{ color: "var(--green)" }}>{formatKr(project.currentSum + a)}</td></tr>
        </tbody>
      </table>
    );
  }, [amount, project]);

  const aiLeft = Object.keys(ai).length > 0;

  return (
    <>
      <div className="row" style={{ alignItems: "baseline" }}>
        <h1 className="grow">{change ? "Utkast" : "Ny endringsmelding"} <span className="muted" style={{ fontWeight: 400 }}>{changeNr(nr)}</span></h1>
        {change && <span className="chip s-utkast">Utkast</span>}
      </div>
      {aiLeft && (
        <div className="notice" style={{ margin: "0 0 18px" }}>
          Feltene med oransje kant er fylt ut fra talemeldingen. Sjekk dem før du sender. Varselvakt fyller aldri inn beløp som ikke ble sagt.
        </div>
      )}
      <div className="form2">
        <div className="card">
          <label className="f" htmlFor="c-title" style={{ marginTop: 0 }}>Hva gjelder endringen? {tag("title")}</label>
          <input id="c-title" ref={titleRef} className={cls("title")} placeholder="F.eks. Fjell i stedet for løsmasser, akse C4" maxLength={200}
            value={title} onChange={(e) => { setTitle(e.target.value); clearAi("title"); }} />

          <label className="f" htmlFor="c-desc">Beskrivelse {tag("description")}</label>
          <div className="microw">
            <button type="button" className="mic" aria-label="Snakk inn (kommer)" disabled title="Snakk inn kommer i neste versjon">{MIC}</button>
            <span className="small muted">Snakk inn med hurtigopptaket på mobilen, eller skriv her.</span>
          </div>
          <textarea id="c-desc" className={cls("description")} placeholder="Hva skjedde, hvor, og hva betyr det for arbeidet?"
            value={description} onChange={(e) => { setDescription(e.target.value); clearAi("description"); }} />

          <div className="row" style={{ alignItems: "flex-end", flexWrap: "nowrap", gap: 12 }}>
            <div style={{ flex: 1 }}>
              <label className="f" htmlFor="c-amount">Beløp eks. mva {tag("amount")}</label>
              <div className="seg" role="group" aria-label="Tillegg eller fradrag">
                <button type="button" className={dir === "+" ? "on" : ""} aria-pressed={dir === "+"} onClick={() => setDir("+")}>Tillegg</button>
                <button type="button" className={dir === "-" ? "on" : ""} aria-pressed={dir === "-"} onClick={() => setDir("-")}>Fradrag</button>
              </div>
              <input id="c-amount" ref={amountRef} className={cls("amount")} inputMode="decimal" placeholder="0"
                value={amountText} onChange={(e) => { setAmountText(e.target.value); clearAi("amount"); }} />
            </div>
            <div style={{ width: 150 }}>
              <label className="f" htmlFor="c-days">Ekstra dager {tag("days")}</label>
              <input id="c-days" className={cls("days")} inputMode="numeric" placeholder="Valgfritt"
                value={daysText} onChange={(e) => { setDaysText(e.target.value.replace(/\D/g, "")); clearAi("days"); }} />
            </div>
          </div>

          <label className="f" htmlFor="c-photos">Bilder</label>
          <input id="c-photos" type="file" accept="image/*" multiple onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; void onFiles(files); }} />
          {uploading > 0 && <p className="small muted">Laster opp {uploading} …</p>}
          <div className="thumbs">
            {photos.map((p) => (
              <span key={p.id} style={{ position: "relative" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.url ? <img src={p.url} alt="Bilde til endringen" /> : <span className="small muted">Bilde</span>}
                <button type="button" className="link small" aria-label="Fjern bilde"
                  style={{ position: "absolute", top: 2, right: 4, color: "#fff", textDecoration: "none", textShadow: "0 1px 2px #000" }}
                  onClick={() => start(async () => { await removePhoto(project.id, p.id); setPhotos((x) => x.filter((y) => y.id !== p.id)); })}>✕</button>
              </span>
            ))}
          </div>
        </div>

        <div>
          <div className="card" style={{ marginBottom: 14 }}>
            <h3>Kontraktssum</h3>
            {calc}
          </div>
          <div className="card">
            <h3>Sendes på e-post til</h3>
            <div className="chips">
              {recipients.map((r) => (
                <span key={r.id} className={`pchip ${r.approver ? "appr" : ""}`}>{r.name}{r.approver ? " · godkjenner" : ""}</span>
              ))}
            </div>
            <p className="small muted">
              {approvers.length ? "Godkjennere får en knapp for å svare. De andre får kopi." : <span className="minus">Ingen er merket som godkjenner, så alle får den bare til orientering.</span>}{" "}
              PDF legges ved. <a className="underline" href={`/p/${project.id}`}>Endre deltakere</a>
            </p>
            {error && <p role="alert" className="small" style={{ color: "var(--red)" }}>{error}</p>}
            {info && <p role="status" className="small">{info}</p>}
            <button className="big green" style={{ width: "100%", marginTop: 6 }} onClick={onPreview} disabled={pending || uploading > 0}>Forhåndsvis og send</button>
            <div className="row" style={{ marginTop: 10, justifyContent: "space-between" }}>
              <button className="secondary" onClick={onSave} disabled={pending || uploading > 0}>Lagre utkast</button>
              {changeId && (
                <button className="link small" style={{ color: "var(--red)", textDecoration: "none" }} disabled={pending}
                  onClick={() => { if (confirm("Slette utkastet?")) { setInfo(null); start(() => deleteDraft(project.id, changeId)); } }}>
                  Slett utkast
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <Modal open={preview} onClose={() => setPreview(false)} title="Forhåndsvisning">
        <p className="small muted" style={{ marginTop: 0 }}>Slik ser e-posten ut for mottakerne.</p>
        <div className="mailcompose">
          <div className="hdr">
            <span>Til</span><b>{recipients.map((r) => r.name).join(", ")}</b>
            <span>Emne</span><b>Endringsmelding {changeNr(nr)}: {title} – {project.name}</b>
            <span>Vedlegg</span><span className="attach-inline"><span className="ft pdf" style={{ width: 22, height: 26, fontSize: 6, paddingBottom: 3 }}>PDF</span>Endringsmelding {changeNr(nr)}.pdf</span>
          </div>
        </div>
        <div className="prevbox">
          <b>{title}</b>
          {description && <p className="small muted" style={{ margin: "6px 0 10px" }}>{description.length > 180 ? `${description.slice(0, 180)}…` : description}</p>}
          <table className="calc" style={{ maxWidth: 420 }}>
            <tbody>
              <tr><td>Kontraktssum før denne endringen</td><td className="num">{formatKr(project.currentSum)}</td></tr>
              <tr><td>Denne endringen</td><td className={`num ${(amount ?? 0) < 0 ? "minus" : "plus"}`}>{formatKr(amount ?? 0, { sign: true })}</td></tr>
              <tr className="tot"><td>Kontraktssum etter endringen</td><td className="num">{formatKr(project.currentSum + (amount ?? 0))}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="small" style={{ margin: "14px 0 0" }}>
          {approvers.length ? <><b>{approvers.map((a) => a.name).join(", ")}</b> kan godkjenne. De andre får kopi.</> : <span className="minus">Ingen har fullmakt til å godkjenne. Alle får den til orientering.</span>}
        </p>
        {aiLeft && (
          <label className="chk">
            <input type="checkbox" checked={checkedAi} onChange={(e) => setCheckedAi(e.target.checked)} />
            Jeg har sjekket feltene som ble fylt ut fra talemeldingen
          </label>
        )}
        {error && <p role="alert" className="small" style={{ color: "var(--red)" }}>{error}</p>}
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 18 }}>
          <button className="secondary" onClick={() => setPreview(false)}>Tilbake</button>
          <button className="green" onClick={onSend} disabled={pending || (aiLeft && !checkedAi)}>{pending ? "Sender …" : "Send nå"}</button>
        </div>
      </Modal>
    </>
  );
}
