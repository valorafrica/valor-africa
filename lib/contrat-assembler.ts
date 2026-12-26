import { supabaseAdmin } from "./supabase-admin";
import { MODELES, LABELS, typeModele } from "./contrat-modeles";
import type { Item, Style } from "./contrat-modeles";

// Une cellule de tableau : texte + sa nature (p = texte, amt = montant, cachet = cadre du cachet)
export type Cell = { t: string; s?: "p" | "amt" | "cachet" };
export type Tbl = { head?: string[]; w?: number[]; rows: Cell[][] };
export type Bloc = { s: Style; t?: string; tbl?: Tbl };
export type Manquant = { cle: string; label: string };

type Params = {
  partenaireId: string;
  langue?: string;            // "fr" | "en" | "pt" | "auto"
  ref?: string;               // sinon calculée comme dans Excel : NX-<ID>-<année de signature>
  extra?: Record<string, string>;
};

// ───────── utilitaires ─────────
const n = (x: any) =>
  String(x ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Cherche une valeur dans `donnees` : insensible aux accents, majuscules et ponctuation,
// et accepte un début de nom (« Siège social » ou « siege »).
function get(d: Record<string, any>, ...noms: string[]): string {
  for (const nom of noms) {
    const q = n(nom);
    for (const [k, v] of Object.entries(d)) {
      if (v !== null && v !== undefined && String(v).trim() !== "" && n(k).startsWith(q)) return String(v).trim();
    }
  }
  return "";
}

const LANGUES: Record<string, string> = { francais: "fr", english: "en", portugues: "pt", fr: "fr", en: "en", pt: "pt" };
const codeLangue = (x: string) => LANGUES[n(x)] || "";

const ET: any = { fr: " et ", en: " and ", pt: " e " };
const SEP_MILLIERS: any = { fr: " ", en: ",", pt: " " };

function nombre(v: string, lang: string): string {
  if (v === "") return "";
  const x = parseFloat(String(v).replace(/\s/g, "").replace(",", "."));
  if (isNaN(x)) return v;
  const [ent, dec] = String(Math.abs(x)).split(".");
  const milliers = ent.replace(/\B(?=(\d{3})+(?!\d))/g, SEP_MILLIERS[lang] || " ");
  return (x < 0 ? "-" : "") + milliers + (dec ? "," + dec.slice(0, 2) : "");
}

function dateTxt(v: string): string {
  if (!v) return "";
  const d = new Date(v);
  if (isNaN(d.getTime())) return v;
  const p = (z: number) => String(z).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

function heure(v: string, lang: string): string {
  const m = String(v || "").match(/(\d{1,2}):(\d{2})/);
  if (!m) return v || "";
  const h = m[1].padStart(2, "0");
  return lang === "en" ? `${h}:${m[2]}` : `${h}h${m[2]}`;
}

function minutes(v: string): number | null {
  const m = String(v || "").match(/(\d{1,2}):(\d{2})/);
  return m ? parseInt(m[1]) * 60 + parseInt(m[2]) : null;
}

const UNITES: any = {
  semaine: { fr: ["semaine", "semaines"], en: ["week", "weeks"], pt: ["semana", "semanas"] },
  mois: { fr: ["mois", "mois"], en: ["month", "months"], pt: ["mês", "meses"] },
  heure: { fr: ["heure", "heures"], en: ["hour", "hours"], pt: ["hora", "horas"] },
  jour: { fr: ["jour", "jours"], en: ["day", "days"], pt: ["dia", "dias"] },
};
function avecUnite(v: string, unite: string, lang: string): string {
  if (v === "") return "";
  const x = parseFloat(String(v).replace(",", "."));
  const u = UNITES[unite][lang] || UNITES[unite].fr;
  return `${nombre(v, lang)} ${x === 1 ? u[0] : u[1]}`;
}

// ───────── lecture de nexora_parametres (société + représentants) ─────────
// Les clés exactes de votre table ne sont pas connues : on les reconnaît par leur sens,
// et on ignore les lignes d'en-tête (« Valeur », « Langue »…) qui auraient été importées.
export function lireParametres(params: any[]) {
  const lignes = (params || [])
    .map((x: any) => ({ cle: String(x.cle ?? ""), k: n(x.cle), v: String(x.valeur ?? "").trim() }))
    .filter((x) => x.v && n(x.v) !== "valeur");

  const estRep = (x: { k: string }) => /^rep/.test(x.k);
  const repLignes = lignes.filter(estRep).sort((a, b) => a.k.localeCompare(b.k, "fr", { numeric: true }));
  const reps = repLignes.map((x) => x.v).slice(0, 3);

  const autres = lignes.filter((x) => !estRep(x));
  const nxLigne =
    autres.find((x) => /nomimprime/.test(x.k)) ||
    autres.find((x) => /^(societe|entreprise|nx|nom)/.test(x.k));

  const avertissements: string[] = [];
  if (!nxLigne) avertissements.push("Nom de la société introuvable : « NEXORA » est utilisé par défaut.");
  if (reps.length === 0) avertissements.push("Aucun représentant trouvé : les 3 noms par défaut sont utilisés.");

  return {
    nx: nxLigne?.v || "NEXORA",
    nxCle: nxLigne?.cle || null,
    reps: reps.length ? reps : ["Safae EL YAMANI", "Fouad MAAROUFI", "Yassin FAOUZI"],
    repsCles: repLignes.slice(0, 3).map((x) => x.cle),
    avertissements,
  };
}

// ───────── cachet : image dans le bucket « contrats », dossier « cachets » ─────────
export async function chargerCachet(candidats: string[]): Promise<{ buffer: Buffer | null; chemin: string | null }> {
  for (const chemin of candidats) {
    try {
      const { data, error } = await supabaseAdmin.storage.from("contrats").download(chemin);
      if (!error && data) return { buffer: Buffer.from(await data.arrayBuffer()), chemin };
    } catch { /* on essaie le suivant */ }
  }
  return { buffer: null, chemin: null };
}

// ───────── assemblage ─────────
export async function assemblerContrat({ partenaireId, langue, ref, extra }: Params) {
  const { data: p, error: e1 } = await supabaseAdmin.from("nexora_partenaires").select("*").eq("id", partenaireId).single();
  if (e1 || !p) throw new Error("Partenaire introuvable");

  const modeleCle = typeModele(p.type);
  if (!modeleCle) throw new Error(`Type de partenaire non géré : « ${p.type} »`);
  const modele = MODELES[modeleCle];

  const [{ data: params }, { data: paysAll }, { data: listes }] = await Promise.all([
    supabaseAdmin.from("nexora_parametres").select("*"),
    supabaseAdmin.from("nexora_pays").select("*"),
    supabaseAdmin.from("nexora_listes").select("*"),
  ]);

  const d: Record<string, any> = p.donnees && typeof p.donnees === "object" ? p.donnees : {};

  // Pays
  const trouverPays = (nom: string) => (paysAll || []).find((x: any) => n(x.nom_fr) === n(nom) || n(x.code) === n(nom) || n(x.nom_en) === n(nom));
  const paysPart = trouverPays(p.pays || get(d, "pays"));

  // Langue
  let lang = codeLangue(langue || "");
  if (!lang) lang = codeLangue(get(d, "langue")) || codeLangue(String(paysPart?.[Object.keys(paysPart || {}).find((k) => k.startsWith("langue")) || ""] || "")) || "fr";
  if (lang !== "fr" && lang !== "en" && lang !== "pt") throw new Error("Cette langue n’est pas encore disponible (français, English, Português seulement).");

  const nomPays = (nom: string) => {
    const r = trouverPays(nom);
    return r ? r[`nom_${lang}`] || r.nom_fr : nom;
  };
  const liste = (cat: string, valeur: string) => {
    if (!valeur) return "";
    const r = (listes || []).find((x: any) => x.categorie === cat && n(x.valeur) === n(valeur));
    return r ? r[lang] || "" : "";
  };

  // Société NEXORA et représentants (nexora_parametres)
  const { nx, reps } = lireParametres(params || []);

  // Référence : comme dans Excel, NX-<ID du partenaire>-<année de signature>
  const idPart = get(d, "id");
  const dSign = get(d, "date de signature");
  const dateSign = dSign ? new Date(dSign) : null;
  const refCalculee = "NX-" + (idPart || String(p.id).slice(0, 8).toUpperCase()) +
    (dateSign && !isNaN(dateSign.getTime()) ? "-" + dateSign.getUTCFullYear() : "");

  // Valeurs communes
  const V: Record<string, string> = {};
  V.NX = nx;
  V.NX_REPS = reps.join("\n");
  V.REF = ref || refCalculee;
  V.PART = p.nom || "";
  V.PART_SIEGE = get(d, "siège social", "siege");
  V.PART_RCCM = get(d, "n° rccm", "rccm");
  V.PART_REP = get(d, "représentant", "representant");
  V.PART_FONCTION = get(d, "fonction");
  V.PAYS = nomPays(p.pays || get(d, "pays"));
  V.VILLE = get(d, "ville") || paysPart?.ville_defaut || "";
  V.DATE = dateTxt(dSign) || "........../........../................";

  const codeDevise = (...autres: string[]) => get(d, "devise") || autres.find(Boolean) || paysPart?.devise || "";
  const setDevise = (code: string) => { V.DEVISE_CODE = code; V.DEVISE_NOM = liste("DEVISES", code); };

  let paysCachet = paysPart;

  if (modeleCle === "livraison") {
    setDevise(codeDevise());
    V.ESSAI = avecUnite(get(d, "période d’essai", "periode dessai", "essai"), "semaine", lang);
    const inc = [get(d, "produit inclus 1"), get(d, "produit inclus 2")].map((x) => liste("PRODUITS", x)).filter(Boolean);
    const exc = [get(d, "produit exclu 1"), get(d, "produit exclu 2")].map((x) => liste("PRODUITS", x)).filter(Boolean);
    V.PROD_INCL = inc.join(ET[lang]);
    V.PROD_EXCL = exc.join(ET[lang]);
    V.TARIF_LIV = nombre(get(d, "tarif livraison"), lang);
    V.CONF = get(d, "confirmation");
    V.TARIF_CONF = V.CONF === "Oui" ? nombre(get(d, "tarif confirmation"), lang) : "";
    V.DELAI_PAIEMENT = avecUnite(get(d, "délai de paiement", "delai de paiement"), "heure", lang);
  }

  if (modeleCle === "centre_appels") {
    setDevise(codeDevise());
    V.ESSAI_MOIS = avecUnite(get(d, "durée d’essai", "duree dessai"), "mois", lang);
    V.DATE_DEBUT = dateTxt(get(d, "date de début", "date de debut"));
    V.TARIF = nombre(get(d, "tarif par commande"), lang);
    const mo = [get(d, "moyen de paiement 1"), get(d, "moyen de paiement 2"), get(d, "moyen de paiement 3")].map((x) => liste("MOYENS", x)).filter(Boolean);
    V.MOYENS = mo.length > 1 ? mo.slice(0, -1).join(", ") + ET[lang] + mo[mo.length - 1] : mo[0] || "";
    V.FREQ_PAIE = liste("FREQ_ADV", get(d, "fréquence", "frequence"));
    const hd = get(d, "heure de début", "heure de debut"), hf = get(d, "heure de fin");
    V.H_DEBUT = heure(hd, lang);
    V.H_FIN = heure(hf, lang);
    const a = minutes(hd), b = minutes(hf);
    V.HEURES_JOUR = a !== null && b !== null ? String(Math.round(((b - a) / 60) * 10) / 10).replace(".", lang === "en" ? "." : ",") : "";
    V.JOURS = liste("JOURS", get(d, "jours de service"));
    V.FERIES = liste("FERIES", get(d, "jours fériés", "jours feries"));
    V.PREAVIS = avecUnite(get(d, "préavis", "preavis"), "heure", lang);
  }

  if (modeleCle === "transitaire") {
    const dest = get(d, "pays de destination");
    const paysDest = trouverPays(dest);
    paysCachet = paysDest || paysPart;
    setDevise(get(d, "devise") || paysDest?.devise || "");
    V.TR_NOM = p.nom || "";
    V.TR_SOC = get(d, "société", "societe");
    V.ORIGINE = nomPays(get(d, "pays d’origine", "pays dorigine"));
    V.DESTINATION = nomPays(dest);
    V.PRIX_KG = nombre(get(d, "prix par kilogramme"), lang);
    V.EQUIV = get(d, "équivalent", "equivalent");
    V.DELAI = avecUnite(get(d, "délai de livraison", "delai de livraison"), "jour", lang);
    V.MODE_TRANSPORT = liste("TRANSPORT", get(d, "mode d’expédition", "mode dexpedition"));
    V.MODE_PAIEMENT = liste("MOYENS", get(d, "mode de paiement"));
    const pr = [get(d, "produit expédié 1", "produit expedie 1"), get(d, "produit expédié 2", "produit expedie 2")].map((x) => liste("PRODUITS", x)).filter(Boolean);
    V.PRODUITS = pr.join(ET[lang]);
    V.DOCS = get(d, "documents requis");
    V.ADR_RECUP = get(d, "adresse de récupération", "adresse de recuperation");
    V.ADR_ENTREPOT = get(d, "adresse de l’entrepôt", "adresse de lentrepot");
    V.VILLE = get(d, "ville") || paysDest?.ville_defaut || "";
  }

  if (modeleCle === "livreur") {
    setDevise(codeDevise());
    V.LIV_NOM = p.nom || "";
    V.H_DEBUT = heure(get(d, "heure de début", "heure de debut"), lang);
    V.H_FIN = heure(get(d, "heure de fin"), lang);
    V.JOURS = liste("JOURS", get(d, "jours de travail"));
    V.FERIES = liste("FERIES", get(d, "jours fériés", "jours feries"));
    V.TARIF = nombre(get(d, "rémunération", "remuneration"), lang);
    V.FREQ_PAIE = liste("FREQ_PAIE", get(d, "paiement de la"));
    for (let i = 1; i <= 4; i++) {
      V[`BONUS${i}_SEUIL`] = nombre(get(d, `bonus ${i} : seuil`, `bonus${i}seuil`), lang);
      V[`BONUS${i}_MONTANT`] = nombre(get(d, `bonus ${i} : montant`, `bonus${i}montant`), lang);
      V[`BONUS${i}_PERIODE`] = liste("PERIODE", get(d, `bonus ${i} : période`, `bonus ${i} : periode`, `bonus${i}periode`));
    }
  }

  // Ce que la personne a saisi à la main a priorité
  for (const [k, v] of Object.entries(extra || {})) if (v && String(v).trim() !== "") V[k.toUpperCase()] = String(v).trim();

  // Où chercher l'image du cachet (bucket « contrats ») : chemin du pays, sinon cachet_<ville>.png
  const cachetCandidats: string[] = [];
  const cleCachet = Object.keys(paysCachet || {}).find((k) => k.startsWith("cachet"));
  const cheminPays = cleCachet ? String(paysCachet[cleCachet] || "").trim() : "";
  if (cheminPays) cachetCandidats.push(cheminPays.replace(/^\/+/, ""));
  const villeCachet = paysCachet?.ville_defaut || V.VILLE;
  const parVille = villeCachet ? `cachets/cachet_${n(villeCachet)}.png` : "";
  if (parVille && !cachetCandidats.includes(parVille)) cachetCandidats.push(parVille);

  // ── clauses nécessaires ──
  const cles = new Set<string>(["C_rep_nx", "C_sig", "C_cachet", "C_sig_part", "TR_nx_hdr", "TR_sig_hdr", "TR_s1", "TR_s2", "TR_s3"]);
  const collecter = (items: Item[]) => items.forEach((it: any) => {
    if (it.tbl) {
      (it.tbl.head || []).forEach((k: string) => cles.add(k));
      it.tbl.rows.forEach((r: any) => r.cells.forEach((c: any) => cles.add(c.k)));
    } else if (it.k) { cles.add(it.k); if (it.sinon) cles.add(it.sinon); }
  });
  collecter(modele.items);
  const { data: clauses, error: e2 } = await supabaseAdmin.from("nexora_clauses").select("*").in("cle", Array.from(cles));
  if (e2) throw new Error(e2.message);
  const texte: Record<string, string> = {};
  for (const c of clauses || []) texte[c.cle] = c[lang] || "";

  // ── construction ──
  const manquants = new Set<string>();
  const sub = (cle: string, alias: Record<string, string> = {}): string => {
    const brut = texte[cle];
    if (brut === undefined) throw new Error(`Clause introuvable dans la base : ${cle}`);
    if (!brut) throw new Error(`La clause ${cle} n’a pas de texte dans cette langue (${lang}).`);
    return brut.replace(/\{([A-Za-z0-9_]+)\}/g, (m: string, nom: string) => {
      const val = V[(alias[nom] || nom).toUpperCase()];
      if (val === undefined || val === "") { manquants.add((alias[nom] || nom).toUpperCase()); return m; }
      return val;
    });
  };

  const condition = (si?: string): boolean => {
    if (!si) return true;
    return si.split("&").every((part) => {
      const neg = part.startsWith("!");
      const expr = neg ? part.slice(1) : part;
      let ok: boolean;
      if (expr.includes("=")) { const [a, b] = expr.split("="); ok = (V[a] || "") === b; }
      else ok = (V[expr] || "") !== "";
      return neg ? !ok : ok;
    });
  };

  const style = (cle: string, s?: Style): Style => {
    if (s) return s;
    if (/^L_sec/.test(cle)) return "sec";
    if (/_title$/.test(cle)) return "title";
    if (/_h\d?$/.test(cle) && !/^L_t_h/.test(cle)) return "h";
    if (/_[bn]\d$/.test(cle)) return "b";
    return "p";
  };

  const construire = (items: Item[]): Bloc[] => {
    const out: Bloc[] = [];
    for (const it of items as any[]) {
      if (it.tbl) {
        const t = it.tbl;
        const rows: Cell[][] = t.rows
          .filter((r: any) => condition(r.si))
          .map((r: any) => r.cells.map((c: any) => ({ t: sub(c.k), s: c.amt ? "amt" : "p" })));
        out.push({ s: "p", tbl: { head: t.head ? t.head.map((k: string) => sub(k)) : undefined, w: t.w, rows } });
        continue;
      }
      if (it.sig) { out.push(...signature(it.sig)); continue; }
      const cle = condition(it.si) ? it.k : it.sinon;
      if (!cle) continue;
      out.push({ s: style(cle, it.s), t: sub(cle, it.alias) });
    }
    return out;
  };

  const signature = (type: string): Bloc[] => {
    if (type === "nx") {
      const cellules: Cell[] = reps.map((r) => ({ t: `${r}\n${sub("C_rep_nx")}\n\n${sub("C_sig")}`, s: "p" as const }));
      cellules.push({ t: sub("C_cachet"), s: "cachet" });
      return [{ s: "p", tbl: { head: [sub("TR_nx_hdr")], rows: [cellules] } }];
    }
    if (type === "part" || type === "part_rep") {
      if (type === "part_rep") { if (!V.PART_REP) manquants.add("PART_REP"); if (!V.PART_FONCTION) manquants.add("PART_FONCTION"); }
      const t = type === "part_rep" ? `${V.PART_REP}\n${V.PART_FONCTION}\n\n${sub("C_sig")}` : sub("C_sig");
      return [{ s: "p", tbl: { head: [sub("C_sig_part")], rows: [[{ t, s: "p" }]] } }];
    }
    if (type === "tr") {
      const t = `${sub("TR_s1")}\n${sub("TR_s2")}\n${sub("TR_s3")}\n\n${sub("C_sig")}`;
      return [{ s: "p", tbl: { head: [sub("TR_sig_hdr")], rows: [[{ t, s: "p" }]] } }];
    }
    return [{ s: "p", tbl: { rows: [[{ t: `${V.LIV_NOM}\n\n${sub("C_sig")}`, s: "p" }]] } }];
  };

  const blocs = construire(modele.items);
  manquants.delete("REF");
  const missing: Manquant[] = Array.from(manquants).map((cle) => ({ cle, label: LABELS[cle] || cle }));

  return { partenaire: p, modele: modele.label, langue: lang, blocs, missing, ref: V.REF, refCalculee, cachetCandidats };
}