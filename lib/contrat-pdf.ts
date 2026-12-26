import React from "react";
import { Document, Page, Text, View, Image, StyleSheet, Font, renderToBuffer } from "@react-pdf/renderer";
import type { Bloc, Cell } from "./contrat-assembler";
import { LOGO_DATA, LOGO_RATIO } from "./contrat-logo";

// Couleurs reprises de votre classeur Excel
const MARINE = "#0F1B3D";
const BLEU = "#2563EB";
const GRIS = "#7A8394";
const BORD = "#D5DCEA";
const FOND_ENTETE = "#EAF1FD";
const FOND_NOTE = "#F3F6FD";

const s = StyleSheet.create({
  page:   { paddingTop: 40, paddingBottom: 55, paddingHorizontal: 43, fontSize: 10, fontFamily: "Helvetica", lineHeight: 1.4, color: MARINE },
  logo:   { alignSelf: "center", marginBottom: 6 },
  title:  { fontSize: 18, fontFamily: "Helvetica-Bold", textAlign: "center", marginTop: 4, marginBottom: 4, color: MARINE },
  ref:    { fontSize: 9, textAlign: "right", marginBottom: 12, color: GRIS },
  sec:    { fontSize: 13, fontFamily: "Helvetica-Bold", marginTop: 16, marginBottom: 8, paddingBottom: 3, color: BLEU, borderBottomWidth: 1.5, borderBottomColor: BLEU, borderBottomStyle: "solid" },
  h:      { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 9, marginBottom: 3, color: BLEU },
  p:      { marginBottom: 6 },
  bold:   { fontFamily: "Helvetica-Bold", fontSize: 10.5, marginTop: 4, marginBottom: 4 },
  note:   { marginBottom: 6, padding: 6, backgroundColor: FOND_NOTE },
  puce:   { flexDirection: "row", marginBottom: 4, paddingLeft: 6 },
  puceP:  { width: 14 },
  puceT:  { flex: 1 },
  tbl:    { marginBottom: 8 },
  ligne:  { flexDirection: "row" },
  entete: { padding: 5, backgroundColor: FOND_ENTETE, borderWidth: 0.75, borderColor: BORD, borderStyle: "solid", textAlign: "center", fontFamily: "Helvetica-Bold" },
  cell:   { padding: 6, borderWidth: 0.75, borderColor: BORD, borderStyle: "solid" },
  montant:{ fontFamily: "Helvetica-Bold", fontSize: 11, color: BLEU, textAlign: "center" },
  cachetT:{ fontSize: 9, color: GRIS },
  cachetI:{ marginTop: 4, height: 70, objectFit: "contain" },
  footer: { position: "absolute", bottom: 25, left: 0, right: 0, textAlign: "center", fontSize: 8, color: "#9CA3AF" },
});

// Pas de coupure de mots en fin de ligne (évite « NEXO-RA »)
Font.registerHyphenationCallback((mot) => [mot]);

const e = React.createElement;

function formatImage(buf: Buffer): "png" | "jpg" {
  return buf[0] === 0x89 && buf[1] === 0x50 ? "png" : "jpg";
}

function celluleTableau(c: Cell, i: number, flex: number, cachet: Buffer | null | undefined) {
  const base = [s.cell, { flex }];
  if (c.s === "amt") return e(View, { key: i, style: [...base, { justifyContent: "center" }] }, e(Text, { style: s.montant }, c.t));
  if (c.s === "cachet") {
    return e(View, { key: i, style: base },
      e(Text, { style: s.cachetT }, c.t),
      cachet ? e(Image, { style: s.cachetI, src: { data: cachet, format: formatImage(cachet) } as any }) : null);
  }
  return e(View, { key: i, style: base }, e(Text, null, c.t));
}

function rendu(b: Bloc, i: number, cachet: Buffer | null | undefined): any {
  if (b.tbl) {
    const t = b.tbl;
    const poids = (n: number) => (t.w && t.w.length === n ? t.w : Array(n).fill(1));
    const lignes: any[] = [];
    if (t.head && t.head.length) {
      const w = poids(t.head.length);
      lignes.push(e(View, { key: "h", style: s.ligne, wrap: false },
        ...t.head.map((h, j) => e(View, { key: j, style: [s.entete, { flex: w[j] }] }, e(Text, null, h)))));
    }
    t.rows.forEach((row, r) => {
      const w = poids(row.length);
      lignes.push(e(View, { key: r, style: s.ligne, wrap: false },
        ...row.map((c, j) => celluleTableau(c, j, w[j], cachet))));
    });
    return e(View, { key: i, style: s.tbl }, ...lignes);
  }
  const texte = b.t || "";
  if (b.s === "b") {
    return e(View, { key: i, style: s.puce, wrap: false },
      e(Text, { style: s.puceP }, "•"), e(Text, { style: s.puceT }, texte));
  }
  const extra: any = b.s === "sec" || b.s === "h" ? { minPresenceAhead: 60 } : {};
  return e(Text, { key: i, style: (s as any)[b.s] || s.p, ...extra }, texte);
}

export async function genererPdf(numero: string, blocs: Bloc[], cachet?: Buffer | null) {
  const doc = e(Document, { title: numero },
    e(Page, { size: "A4", style: s.page },
      e(Image, { style: [s.logo, { width: 96, height: Math.round(96 * LOGO_RATIO) }], src: LOGO_DATA }),
      ...blocs.map((b, i) => rendu(b, i, cachet)),
      e(Text, { style: s.footer, fixed: true, render: ({ pageNumber, totalPages }: any) => `${numero}  —  ${pageNumber}/${totalPages}` })
    ));
  return renderToBuffer(doc as any);
}