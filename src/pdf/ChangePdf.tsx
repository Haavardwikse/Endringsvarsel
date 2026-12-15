import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { changeNr, formatKr } from "@/lib/sums";

// Endringsmeldingen som PDF. Samme oppsett som dokumentvisningen i prototypen.
// Helvetica er innebygd i PDF og har æ, ø og å.

const ink = "#0b0b0c", muted = "#6e6e73", line = "#e5e5ea", green = "#13a35a", red = "#e5383b";

const s = StyleSheet.create({
  page: { padding: 48, fontFamily: "Helvetica", fontSize: 10.5, color: ink, lineHeight: 1.45 },
  head: { flexDirection: "row", justifyContent: "space-between", paddingBottom: 14, marginBottom: 16, borderBottom: `1 solid ${line}`, color: muted, fontSize: 9.5 },
  headB: { color: ink, fontFamily: "Helvetica-Bold", fontSize: 11 },
  meta: { color: muted, fontSize: 9.5 },
  title: { fontFamily: "Helvetica-Bold", fontSize: 20, marginTop: 14, marginBottom: 10, letterSpacing: -0.3 },
  body: { fontSize: 11, marginBottom: 16 },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4, width: 300 },
  totRow: { flexDirection: "row", justifyContent: "space-between", paddingTop: 8, marginTop: 4, borderTop: `1 solid ${line}`, width: 300 },
  label: { color: muted },
  tot: { fontFamily: "Helvetica-Bold", fontSize: 13 },
  photos: { flexDirection: "row", flexWrap: "wrap", marginTop: 16, gap: 8 },
  photo: { width: 160, height: 112, objectFit: "cover", borderRadius: 6 },
  reserve: { marginTop: 22, color: muted, fontSize: 9 },
  decided: { marginTop: 18, padding: 10, borderRadius: 6, fontSize: 10 },
  foot: { position: "absolute", bottom: 28, left: 48, right: 48, fontSize: 8, color: muted, flexDirection: "row", justifyContent: "space-between" },
});

export type ChangePdfProps = {
  project: { name: string; kontrakt: string | null; byggherre: string | null };
  change: {
    nr: number;
    title: string;
    description: string;
    amount: number;
    days: number | null;
    beforeSum: number;
    sentAt: string;
    decided?: { status: "godkjent" | "avvist"; by: string; at: string; comment: string | null } | null;
  };
  from: { name: string; company: string | null };
  approvers: string[];
  photos: { data: Buffer; format: "jpg" | "png" }[];
};

const date = (t: string) => new Date(t).toLocaleDateString("nb-NO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" });
const time = (t: string) => new Date(t).toLocaleString("nb-NO", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });

export function ChangePdf({ project, change, from, approvers, photos }: ChangePdfProps) {
  const after = change.beforeSum + change.amount;
  return (
    <Document title={`Endringsmelding ${changeNr(change.nr)}: ${change.title}`} author={from.name} creator="Varselvakt" producer="Varselvakt" language="nb">
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <View>
            <Text style={s.headB}>Endringsmelding {changeNr(change.nr)}</Text>
            <Text>{project.name}</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text>{date(change.sentAt)}</Text>
            {project.kontrakt ? <Text>{project.kontrakt}</Text> : null}
          </View>
        </View>
        <Text style={s.meta}>
          Fra: {from.name}{from.company ? `, ${from.company}` : ""} · Til: {project.byggherre ?? ""}
          {approvers.length ? ` v/ ${approvers.join(", ")}` : ""}
        </Text>
        <Text style={s.title}>{change.title}</Text>
        {change.description ? <Text style={s.body}>{change.description}</Text> : null}
        {change.days ? <Text style={{ marginBottom: 12 }}>Ekstra tid: {change.days} arbeidsdag{change.days === 1 ? "" : "er"}</Text> : null}
        <View style={s.row}><Text style={s.label}>Kontraktssum før denne endringen</Text><Text>{formatKr(change.beforeSum)}</Text></View>
        <View style={s.row}>
          <Text style={s.label}>Denne endringen (eks. mva)</Text>
          <Text style={{ color: change.amount < 0 ? red : green }}>{formatKr(change.amount, { sign: true })}</Text>
        </View>
        <View style={s.totRow}><Text style={s.tot}>Kontraktssum etter endringen</Text><Text style={s.tot}>{formatKr(after)}</Text></View>
        {photos.length ? (
          <View style={s.photos}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf har ikke alt */}
            {photos.map((p, i) => <Image key={i} style={s.photo} src={{ data: p.data, format: p.format }} />)}
          </View>
        ) : null}
        <Text style={s.reserve}>Vi tar forbehold om vederlagsjustering og fristforlengelse.</Text>
        {change.decided ? (
          <View style={[s.decided, { backgroundColor: change.decided.status === "godkjent" ? "#e8f7ef" : "#fdecec" }]}>
            <Text>{change.decided.status === "godkjent" ? "Godkjent" : "Avvist"} av {change.decided.by}, {time(change.decided.at)}</Text>
            {change.decided.comment ? <Text>«{change.decided.comment}»</Text> : null}
          </View>
        ) : null}
        <View style={s.foot} fixed>
          <Text>Sendt med Varselvakt {time(change.sentAt)}</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
