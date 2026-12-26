// Définition des champs des fiches partenaires (formulaire « Nouveau partenaire »).
// Chaque `cle` = l'en-tête EXACT de la colonne dans vos registres Excel (Partenaires_Livraison,
// Centres_Appels, Transitaires, Livreurs) : c'est aussi la clé enregistrée dans nexora_partenaires.donnees.
// ⚠️ Le contrat retrouve les champs par le DÉBUT du nom (sans accents ni ponctuation).
// Ce fichier est utilisé par la page (navigateur) ET par l'API (serveur) : n'y mettez rien de secret.

export type ChampType = "text" | "number" | "date" | "time" | "oui_non" | "liste" | "pays" | "langue" | "textarea";

export type Champ = {
  cle: string;
  type: ChampType;
  liste?: string;                              // catégorie de nexora_listes (PRODUITS, JOURS…)
  requis?: boolean;
  aide?: string;
  groupe?: string;
  visibleSi?: { cle: string; valeur: string }; // champ affiché seulement si un autre champ vaut…
};

export type TypePartenaire = {
  label: string;
  prefixe: string;   // préfixe de l'ID automatique : LIV-001, CC-001…
  nomCle: string;    // en-tête du champ « nom »
  paysCle: string;   // champ qui alimente la colonne `pays`
  champs: Champ[];
};

export const ID_CLE = "ID (ne jamais réutiliser)";

export const norm = (x: any) =>
  String(x ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Retrouve la clé existante dans `donnees` (identique, sinon qui commence par le libellé)
export function cleExistante(donnees: Record<string, any>, cle: string): string | undefined {
  const q = norm(cle);
  const cles = Object.keys(donnees || {});
  return cles.find((k) => norm(k) === q) || cles.find((k) => norm(k).startsWith(q));
}
export function valeurDe(donnees: Record<string, any>, cle: string): string {
  const k = cleExistante(donnees, cle);
  const v = k ? donnees[k] : "";
  return v === null || v === undefined ? "" : String(v).trim();
}

const LANGUE = (cle: string): Champ => ({ cle, type: "langue", groupe: "Contrat", aide: "Vide = langue du pays" });
const DEVISE: Champ = { cle: "Devise (vide = devise du pays)", type: "liste", liste: "DEVISES", groupe: "Contrat", aide: "Vide = devise du pays" };
const SIGNATURE: Champ = { cle: "Date de signature", type: "date", groupe: "Contrat", aide: "Vide = à remplir à la main sur le PDF" };
const NOTES: Champ = { cle: "Notes", type: "textarea", groupe: "Contrat" };

const IDENTITE = (ville: string): Champ[] => [
  { cle: "Pays", type: "pays", requis: true, groupe: "Identité" },
  { cle: ville, type: "text", groupe: "Identité" },
  { cle: "Siège social", type: "text", requis: true, groupe: "Identité" },
  { cle: "N° RCCM / registre", type: "text", requis: true, groupe: "Identité" },
  { cle: "Représentant", type: "text", requis: true, groupe: "Identité" },
  { cle: "Fonction du représentant", type: "text", requis: true, groupe: "Identité" },
];

const BONUS: Champ[] = [1, 2, 3, 4].flatMap((i) => [
  { cle: i === 1 ? "Bonus 1 : seuil (livraisons)" : `Bonus ${i} : seuil`, type: "number" as const, groupe: "Bonus (facultatif)" },
  { cle: `Bonus ${i} : montant`, type: "number" as const, groupe: "Bonus (facultatif)" },
  { cle: `Bonus ${i} : période`, type: "liste" as const, liste: "PERIODE", groupe: "Bonus (facultatif)" },
]);

export const TYPES_PARTENAIRE: Record<string, TypePartenaire> = {
  livraison: {
    label: "Livraison",
    prefixe: "LIV",
    nomCle: "Nom du partenaire",
    paysCle: "Pays",
    champs: [
      ...IDENTITE("Ville de prestation (vide = ville du pays)"),
      { cle: "Produit inclus 1", type: "liste", liste: "PRODUITS", requis: true, groupe: "Produits" },
      { cle: "Produit inclus 2", type: "liste", liste: "PRODUITS", groupe: "Produits" },
      { cle: "Produit exclu 1", type: "liste", liste: "PRODUITS", groupe: "Produits" },
      { cle: "Produit exclu 2", type: "liste", liste: "PRODUITS", groupe: "Produits" },
      { cle: "Période d’essai (semaines)", type: "number", requis: true, groupe: "Conditions" },
      { cle: "Tarif livraison (par commande livrée)", type: "number", requis: true, groupe: "Conditions" },
      { cle: "Confirmation assurée par le partenaire ?", type: "oui_non", requis: true, groupe: "Conditions" },
      { cle: "Tarif confirmation (par jour)", type: "number", requis: true, groupe: "Conditions",
        visibleSi: { cle: "Confirmation assurée par le partenaire ?", valeur: "Oui" } },
      { cle: "Délai de paiement des factures (heures)", type: "number", requis: true, groupe: "Conditions" },
      LANGUE("Langue du contrat (vide = langue du pays)"), SIGNATURE, DEVISE, NOTES,
    ],
  },
  centre_appels: {
    label: "Centre d’appels",
    prefixe: "CC",
    nomCle: "Nom du partenaire",
    paysCle: "Pays",
    champs: [
      ...IDENTITE("Ville (vide = ville du pays)"),
      { cle: "Durée d’essai (mois)", type: "number", requis: true, groupe: "Conditions" },
      { cle: "Date de début", type: "date", requis: true, groupe: "Conditions" },
      { cle: "Tarif par commande confirmée et livrée", type: "number", requis: true, groupe: "Conditions" },
      { cle: "Moyen de paiement 1", type: "liste", liste: "MOYENS", requis: true, groupe: "Paiement" },
      { cle: "Moyen de paiement 2", type: "liste", liste: "MOYENS", groupe: "Paiement" },
      { cle: "Moyen de paiement 3", type: "liste", liste: "MOYENS", groupe: "Paiement" },
      { cle: "Fréquence d’envoi des paiements", type: "liste", liste: "FREQ_ADV", requis: true, groupe: "Paiement" },
      { cle: "Heure de début", type: "time", requis: true, groupe: "Horaires" },
      { cle: "Heure de fin", type: "time", requis: true, groupe: "Horaires" },
      { cle: "Jours de service", type: "liste", liste: "JOURS", requis: true, groupe: "Horaires" },
      { cle: "Jours fériés inclus ?", type: "liste", liste: "FERIES", requis: true, groupe: "Horaires" },
      { cle: "Préavis de résiliation (heures)", type: "number", requis: true, groupe: "Horaires" },
      LANGUE("Langue du contrat (vide = langue du pays)"), SIGNATURE, DEVISE, NOTES,
    ],
  },
  transitaire: {
    label: "Transitaire",
    prefixe: "TR",
    nomCle: "Nom du transitaire (signataire)",
    paysCle: "Pays de destination (entrepôt)",
    champs: [
      { cle: "Société", type: "text", requis: true, groupe: "Identité" },
      { cle: "Pays d’origine (récupération)", type: "pays", requis: true, groupe: "Identité" },
      { cle: "Pays de destination (entrepôt)", type: "pays", requis: true, groupe: "Identité" },
      { cle: "Mode d’expédition", type: "liste", liste: "TRANSPORT", requis: true, groupe: "Conditions" },
      { cle: "Prix par kilogramme", type: "number", requis: true, groupe: "Conditions" },
      { cle: "Devise (vide = devise du pays de destination)", type: "liste", liste: "DEVISES", groupe: "Conditions", aide: "Vide = devise du pays de destination" },
      { cle: "Équivalent (texte libre, facultatif)", type: "text", groupe: "Conditions", aide: "Facultatif" },
      { cle: "Délai de livraison (jours)", type: "number", requis: true, groupe: "Conditions" },
      { cle: "Mode de paiement", type: "liste", liste: "MOYENS", requis: true, groupe: "Conditions" },
      { cle: "Produit expédié 1", type: "liste", liste: "PRODUITS", requis: true, groupe: "Produits" },
      { cle: "Produit expédié 2", type: "liste", liste: "PRODUITS", groupe: "Produits" },
      { cle: "Documents requis ?", type: "oui_non", requis: true, groupe: "Produits" },
      { cle: "Adresse de récupération (pays d’origine)", type: "text", requis: true, groupe: "Adresses" },
      { cle: "Adresse de l’entrepôt (pays de destination)", type: "text", requis: true, groupe: "Adresses" },
      LANGUE("Langue (vide = langue du pays de destination)"), SIGNATURE, NOTES,
    ],
  },
  livreur: {
    label: "Livreur",
    prefixe: "LV",
    nomCle: "Nom du livreur",
    paysCle: "Pays",
    champs: [
      { cle: "Pays", type: "pays", requis: true, groupe: "Identité" },
      { cle: "Ville (vide = ville du pays)", type: "text", groupe: "Identité" },
      { cle: "Heure de début", type: "time", requis: true, groupe: "Horaires" },
      { cle: "Heure de fin", type: "time", requis: true, groupe: "Horaires" },
      { cle: "Jours de travail", type: "liste", liste: "JOURS", requis: true, groupe: "Horaires" },
      { cle: "Jours fériés inclus ?", type: "liste", liste: "FERIES", requis: true, groupe: "Horaires" },
      { cle: "Rémunération par livraison", type: "number", requis: true, groupe: "Rémunération" },
      { cle: "Paiement de la rémunération", type: "liste", liste: "FREQ_PAIE", requis: true, groupe: "Rémunération" },
      ...BONUS,
      LANGUE("Langue (vide = langue du pays)"), SIGNATURE, DEVISE, NOTES,
    ],
  },
};

export function champVisible(c: Champ, v: Record<string, string>): boolean {
  return !c.visibleSi || (v[c.visibleSi.cle] || "") === c.visibleSi.valeur;
}

export function paysDuPartenaire(type: string, v: Record<string, string>): string {
  const t = TYPES_PARTENAIRE[type];
  return t ? (v[t.paysCle] || "").trim() : "";
}

// Renvoie la liste des problèmes (vide = tout est bon)
export function validerChamps(type: string, nom: string, v: Record<string, string>): string[] {
  const t = TYPES_PARTENAIRE[type];
  if (!t) return ["Type de partenaire inconnu"];
  const err: string[] = [];
  if (!String(nom || "").trim()) err.push(`« ${t.nomCle} » est obligatoire`);
  for (const c of t.champs) {
    const val = (v[c.cle] || "").trim();
    if (c.requis && champVisible(c, v) && !val) err.push(`« ${c.cle} » est obligatoire`);
    if (c.type === "number" && val && isNaN(parseFloat(val.replace(/\s/g, "").replace(",", ".")))) err.push(`« ${c.cle} » doit être un nombre`);
  }
  if (type === "livreur") {
    const cles = (i: number) => BONUS.filter((c) => c.cle.startsWith(`Bonus ${i} :`));
    for (let i = 1; i <= 4; i++) {
      const [cs, cm] = cles(i);
      const s = (v[cs.cle] || "").trim(), m = (v[cm.cle] || "").trim();
      if ((s && !m) || (!s && m)) err.push(`Bonus ${i} : indiquez à la fois le seuil et le montant (ou aucun des deux)`);
    }
  }
  return err;
}