// Structure des 4 types de contrats, reprise des onglets Doc_… du classeur Excel.
// Chaque ligne = une clause de la table nexora_clauses, dans l'ordre du document.

export type Style = "title" | "ref" | "sec" | "h" | "p" | "b" | "bold" | "note";

// Cellule d'un tableau : une clause (k), éventuellement conditionnelle (si), éventuellement montant (amt)
export type TCell = { k: string; amt?: boolean };
export type TRow = { si?: string; cells: TCell[] };

export type Item =
  | { k: string; s?: Style; si?: string; sinon?: string; alias?: Record<string, string> }
  | { tbl: { head?: string[]; w?: number[]; rows: TRow[] } }
  | { sig: "nx" | "part" | "part_rep" | "tr" | "liv" };

const PARTIES: Item = {
  tbl: {
    head: ["C_dune", "C_dautre"],
    rows: [{ cells: [{ k: "C_nx_block" }, { k: "C_part_block" }] }],
  },
};
const ENTETE: Item[] = [{ k: "C_ref", s: "ref" }, { k: "C_entre" }, PARTIES, { k: "C_convenu" }];
const DATE_LU: Item[] = [{ k: "C_fin", s: "sec" }, { k: "C_fait" }, { k: "C_lu" }];

const TARIFS = (rows: TRow[]): Item => ({ tbl: { head: ["L_t_h1", "L_t_h2"], w: [3, 2], rows } });

const bonus = (i: number): Item => ({
  k: "LV_bonus", s: "b", si: `BONUS${i}_SEUIL&BONUS${i}_MONTANT`,
  alias: { BS: `BONUS${i}_SEUIL`, BM: `BONUS${i}_MONTANT`, BP: `BONUS${i}_PERIODE` },
});

export const MODELES: Record<string, { label: string; items: Item[] }> = {
  livraison: {
    label: "Contrat livraison",
    items: [
      { k: "L_title", s: "title" }, ...ENTETE,
      { k: "L_secA" },
      { k: "L_a1_h" }, { k: "L_a1_p1" }, { k: "L_a1_p2" }, { k: "L_a1_p3" },
      { k: "L_a1_b1" }, { k: "L_a1_b2" }, { k: "L_a1_b3" },
      { k: "L_prod", s: "note", si: "PROD_EXCL", sinon: "L_prod2" },
      { k: "L_a2_h" }, { k: "L_a2_p1" }, { k: "L_a2_p2" }, { k: "L_a2_p3" },
      { k: "L_a2_conf", si: "CONF=Oui" }, { k: "L_a2_p5" },
      { k: "L_a3_h" }, { k: "L_a3_p1" }, { k: "L_a3_p2" }, { k: "L_a3_p3" }, { k: "L_a3_p4" },
      { k: "L_a4_h" }, { k: "L_a4_p1" },
      TARIFS([
        { cells: [{ k: "L_t_liv" }, { k: "L_t_liv_amt", amt: true }] },
        { si: "CONF=Oui", cells: [{ k: "L_t_conf" }, { k: "L_t_conf_amt", amt: true }] },
      ]),
      { k: "L_a4_p2", si: "CONF=Oui", sinon: "L_a4_p2b" }, { k: "L_a4_p3" },
      { k: "L_a5_h" }, { k: "C_conf1" }, { k: "C_conf2" },
      { k: "L_a6_h" }, { k: "L_a6_r1" }, { k: "L_a6_r2" }, { k: "L_a6_r3" }, { k: "L_a6_r4" },
      { k: "L_a7_h" }, { k: "C_droit" }, { k: "L_a7_d2" }, { k: "L_a7_d3" }, { k: "L_a7_d4" },
      { k: "L_secB" },
      { k: "L_b_h1" }, { k: "L_b_p1" }, { k: "L_b_p2" },
      { k: "L_b_b1" }, { k: "L_b_b2" }, { k: "L_b_b3", si: "CONF=Oui" },
      { k: "L_b_h2" }, { k: "L_b_n1" }, { k: "L_b_n2" }, { k: "L_b_n3" }, { k: "L_b_n4" },
      ...DATE_LU, { sig: "nx" }, { sig: "part_rep" },
    ],
  },
  centre_appels: {
    label: "Contrat centre d’appels",
    items: [
      { k: "CC_title", s: "title" }, ...ENTETE,
      { k: "CC_a1_h" }, { k: "CC_a1_p1" },
      { k: "CC_a1_b1" }, { k: "CC_a1_b2" }, { k: "CC_a1_b3" }, { k: "CC_a1_b4" },
      { k: "CC_a1_p2" },
      { k: "CC_a2_h" }, { k: "CC_a2_p1" },
      TARIFS([{ cells: [{ k: "CC_t_desc" }, { k: "CC_t_amt", amt: true }] }]),
      { k: "CC_a2_p2" },
      { k: "CC_a3_h" }, { k: "CC_a3_p1" }, { k: "CC_a3_p2" }, { k: "CC_a3_p3" },
      { k: "CC_a4_h" }, { k: "CC_a4_p1" },
      { k: "CC_a5_h" }, { k: "CC_a5_p1" }, { k: "CC_a5_p2" },
      { k: "CC_a6_h" }, { k: "CC_a6_p1" }, { k: "CC_a6_p2" }, { k: "CC_a6_p3" }, { k: "CC_a6_p4" },
      // Dans votre Excel, la signature du centre d'appels porte aussi le nom et la fonction du représentant
      ...DATE_LU, { sig: "nx" }, { sig: "part_rep" },
    ],
  },
  transitaire: {
    label: "Engagement transitaire",
    items: [
      { k: "TR_title", s: "title" }, { k: "C_ref", s: "ref" },
      { k: "TR_open" },
      { k: "TR_1", si: "!EQUIV", sinon: "TR_1eq" },
      { k: "TR_2" }, { k: "TR_3" }, { k: "TR_4" },
      { k: "TR_5b", si: "DOCS=Oui", sinon: "TR_5a" },
      { k: "TR_6" }, { k: "TR_7" }, { k: "TR_8" }, { k: "TR_9" },
      { k: "C_fin", s: "sec" }, { sig: "nx" }, { sig: "tr" },
    ],
  },
  livreur: {
    label: "Engagement livreur",
    items: [
      { k: "LV_title", s: "title" }, { k: "C_ref", s: "ref" },
      { k: "LV_open" }, { k: "LV_ponct" }, { k: "LV_dispo" }, { k: "LV_comm" }, { k: "LV_conf" },
      { k: "LV_tarif" }, { k: "LV_disc" }, { k: "LV_nb", s: "bold" },
      bonus(1), bonus(2), bonus(3), bonus(4),
      { k: "LV_pay" }, { k: "LV_fait" }, { sig: "liv" },
    ],
  },
};

export function typeModele(type: string): string | null {
  const t = String(type || "").toLowerCase();
  if (t.includes("livreur")) return "livreur";
  if (t.includes("liv")) return "livraison";
  if (t.includes("appel") || t.includes("centre")) return "centre_appels";
  if (t.includes("transit")) return "transitaire";
  return null;
}

export const LABELS: Record<string, string> = {
  NX: "Nom de la société NEXORA", NX_REPS: "Représentants NEXORA",
  PART: "Nom du partenaire", PART_SIEGE: "Siège social du partenaire", PART_RCCM: "N° RCCM / registre",
  PART_REP: "Représentant du partenaire", PART_FONCTION: "Fonction du représentant",
  VILLE: "Ville", PAYS: "Pays", DATE: "Date de signature", REF: "Référence",
  DEVISE_CODE: "Devise (code)", DEVISE_NOM: "Devise (nom)",
  ESSAI: "Période d’essai", PROD_INCL: "Produits inclus", PROD_EXCL: "Produits exclus",
  TARIF_LIV: "Tarif livraison par commande", TARIF_CONF: "Tarif confirmation par jour",
  DELAI_PAIEMENT: "Délai de paiement des factures",
  ESSAI_MOIS: "Durée d’essai", DATE_DEBUT: "Date de début", TARIF: "Tarif",
  MOYENS: "Moyens de paiement", FREQ_PAIE: "Fréquence de paiement",
  H_DEBUT: "Heure de début", H_FIN: "Heure de fin", HEURES_JOUR: "Heures de service par jour",
  JOURS: "Jours de service", FERIES: "Jours fériés", PREAVIS: "Préavis de résiliation",
  TR_NOM: "Nom du transitaire", TR_SOC: "Société du transitaire", ORIGINE: "Pays d’origine",
  DESTINATION: "Pays de destination", EQUIV: "Équivalent", PRIX_KG: "Prix par kilogramme",
  MODE_PAIEMENT: "Mode de paiement", DELAI: "Délai de livraison", PRODUITS: "Produits expédiés",
  MODE_TRANSPORT: "Mode d’expédition", ADR_ENTREPOT: "Adresse de l’entrepôt", ADR_RECUP: "Adresse de récupération",
  LIV_NOM: "Nom du livreur",
};