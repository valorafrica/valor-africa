import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "../../../lib/supabase-admin";
import { assemblerContrat, chargerCachet, lireParametres } from "../../../lib/contrat-assembler";
import { genererPdf } from "../../../lib/contrat-pdf";
import { TYPES_PARTENAIRE, ID_CLE, cleExistante, validerChamps, paysDuPartenaire, norm } from "../../../lib/contrat-champs";

export const runtime = "nodejs";

async function verifierManager(req: NextRequest) {
  const token = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return null;
  const { data: { user } } = await supabaseAdmin.auth.getUser(token);
  if (!user?.email) return null;
  const { data: profile } = await supabaseAdmin
    .from("Profiles").select("role, nom").eq("email", user.email).single();
  if (profile?.role !== "manager") return null;
  return { email: user.email, nom: profile.nom || user.email };
}

// Prochain ID libre : LIV-001, LIV-002… (on ne réutilise jamais un numéro, même d'un partenaire désactivé)
async function prochainId(type: string, prefixe: string) {
  const { data } = await supabaseAdmin.from("nexora_partenaires").select("donnees").eq("type", type);
  let max = 0;
  for (const r of data || []) {
    const k = cleExistante(r.donnees || {}, ID_CLE);
    const m = String(k ? r.donnees[k] : "").match(new RegExp("^" + prefixe + "-(\\d+)$", "i"));
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `${prefixe}-${String(max + 1).padStart(3, "0")}`;
}

export async function POST(req: NextRequest) {
  const agent = await verifierManager(req);
  if (!agent) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  try {
    const body = await req.json();

    // ───── Liste des partenaires + listes déroulantes ─────
    if (body.action === "init") {
      const [{ data: partenaires }, { data: listes }, { data: pays }] = await Promise.all([
        supabaseAdmin.from("nexora_partenaires").select("id, type, nom, pays, actif, donnees").order("nom"),
        supabaseAdmin.from("nexora_listes").select("categorie, valeur, fr"),
        supabaseAdmin.from("nexora_pays").select("nom_fr").order("nom_fr"),
      ]);
      const { data: contrats } = await supabaseAdmin.from("nexora_contrats").select("partenaire_id");
      const nb: Record<string, number> = {};
      (contrats || []).forEach((c: any) => (nb[c.partenaire_id] = (nb[c.partenaire_id] || 0) + 1));
      return NextResponse.json({
        partenaires: (partenaires || []).map((p: any) => ({ ...p, nb_contrats: nb[p.id] || 0 })),
        listes: listes || [],
        pays: (pays || []).map((p: any) => p.nom_fr).filter(Boolean),
      });
    }

    // ───── Historique ─────
    if (body.action === "list") {
      const { data: contrats } = await supabaseAdmin
        .from("nexora_contrats").select("*").order("created_at", { ascending: false }).limit(50);
      const { data: parts } = await supabaseAdmin.from("nexora_partenaires").select("id, nom");
      const noms: any = {};
      (parts || []).forEach((p: any) => (noms[p.id] = p.nom));
      const paths = (contrats || []).map((c: any) => c.pdf_path).filter(Boolean);
      const { data: urls } = paths.length
        ? await supabaseAdmin.storage.from("contrats").createSignedUrls(paths, 3600)
        : { data: [] as any[] };
      const urlMap: any = {};
      (urls || []).forEach((u: any) => (urlMap[u.path] = u.signedUrl));
      return NextResponse.json({
        contrats: (contrats || []).map((c: any) => ({
          ...c, partenaire_nom: noms[c.partenaire_id] || "—", url: urlMap[c.pdf_path] || null,
        })),
      });
    }

    // ───── Vérification de nexora_parametres et du cachet ─────
    if (body.action === "diag") {
      const { data: params, error } = await supabaseAdmin.from("nexora_parametres").select("*");
      if (error) throw new Error(error.message);
      const r = lireParametres(params || []);
      const { data: pays } = await supabaseAdmin.from("nexora_pays").select("*");
      const { data: fichiers } = await supabaseAdmin.storage.from("contrats").list("cachets");
      const presents = (fichiers || []).map((f: any) => f.name);
      return NextResponse.json({
        lignes: (params || []).map((x: any) => ({ cle: x.cle, valeur: x.valeur })),
        societe: r.nx, societe_cle: r.nxCle, representants: r.reps, representants_cles: r.repsCles,
        avertissements: r.avertissements,
        cachets_presents: presents,
        cachets_attendus: (pays || []).map((p: any) => {
          const k = Object.keys(p).find((c) => c.startsWith("cachet"));
          const chemin = (k && p[k] ? String(p[k]).replace(/^cachets\//, "") : `cachet_${norm(p.ville_defaut)}.png`);
          return { pays: p.nom_fr, fichier: chemin, present: presents.includes(chemin) };
        }),
      });
    }

    // ───── Créer / modifier un partenaire ─────
    if (body.action === "save_partner") {
      const { type, nom, valeurs } = body;
      const def = TYPES_PARTENAIRE[type];
      if (!def) return NextResponse.json({ error: "Type de partenaire inconnu" }, { status: 400 });
      const v: Record<string, string> = {};
      for (const [k, x] of Object.entries(valeurs || {})) v[k] = String(x ?? "").trim();
      const erreurs = validerChamps(type, nom, v);
      if (erreurs.length) return NextResponse.json({ error: erreurs.join(" · ") }, { status: 400 });

      let ancien: any = null;
      if (body.id) {
        const { data } = await supabaseAdmin.from("nexora_partenaires").select("*").eq("id", body.id).single();
        if (!data) return NextResponse.json({ error: "Partenaire introuvable" }, { status: 404 });
        if (data.type !== type) return NextResponse.json({ error: "Le type d’un partenaire ne peut pas changer" }, { status: 400 });
        ancien = data;
      }

      // On part des données existantes (pour ne rien perdre) puis on applique le formulaire
      const donnees: Record<string, any> = ancien?.donnees && typeof ancien.donnees === "object" ? { ...ancien.donnees } : {};
      const poser = (cle: string, valeur: string) => {
        const k = cleExistante(donnees, cle) || cle;
        if (valeur === "") delete donnees[k]; else donnees[k] = valeur;
      };
      for (const c of def.champs) poser(c.cle, v[c.cle] || "");
      poser(def.nomCle, String(nom).trim());
      const kId = cleExistante(donnees, ID_CLE);
      const id = kId ? String(donnees[kId]) : await prochainId(type, def.prefixe);
      donnees[kId || ID_CLE] = id;

      const ligne = { type, nom: String(nom).trim(), pays: paysDuPartenaire(type, v), donnees };
      if (ancien) {
        const { error } = await supabaseAdmin.from("nexora_partenaires").update(ligne).eq("id", ancien.id);
        if (error) throw new Error(error.message);
        return NextResponse.json({ id: ancien.id, code: id });
      }
      const { data: cree, error } = await supabaseAdmin
        .from("nexora_partenaires").insert([{ ...ligne, actif: true }]).select("id").single();
      if (error) throw new Error(error.message);
      return NextResponse.json({ id: cree.id, code: id });
    }

    // ───── Activer / désactiver ─────
    if (body.action === "set_actif") {
      const { error } = await supabaseAdmin.from("nexora_partenaires").update({ actif: !!body.actif }).eq("id", body.id);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true });
    }

    // ───── Supprimer (refusé si un contrat existe) ─────
    if (body.action === "delete_partner") {
      const { count } = await supabaseAdmin
        .from("nexora_contrats").select("id", { count: "exact", head: true }).eq("partenaire_id", body.id);
      if ((count || 0) > 0)
        return NextResponse.json({ error: `Suppression impossible : ${count} contrat(s) existent pour ce partenaire. Désactivez-le plutôt.` }, { status: 400 });
      const { error } = await supabaseAdmin.from("nexora_partenaires").delete().eq("id", body.id);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true });
    }

    // ───── Aperçu / génération ─────
    const { partenaire_id, langue, extra } = body;
    if (!partenaire_id) return NextResponse.json({ error: "Partenaire requis" }, { status: 400 });

    if (body.action === "preview") {
      const r = await assemblerContrat({ partenaireId: partenaire_id, langue, extra });
      const c = await chargerCachet(r.cachetCandidats);
      return NextResponse.json({
        blocs: r.blocs, missing: r.missing, modele: r.modele, langue: r.langue, ref: r.ref,
        cachet: { trouve: !!c.buffer, chemin: c.chemin || r.cachetCandidats[0] || null },
      });
    }

    if (body.action === "generate") {
      let r = await assemblerContrat({ partenaireId: partenaire_id, langue, extra });
      if (r.missing.length > 0)
        return NextResponse.json({ error: "Champs manquants : " + r.missing.map((m) => m.label).join(", ") }, { status: 400 });

      // Même référence que dans Excel (NX-<ID>-<année>). Si elle existe déjà : -2, -3…
      const base = r.refCalculee;
      const { data: deja } = await supabaseAdmin.from("nexora_contrats").select("numero").like("numero", base + "%");
      const pris = new Set((deja || []).map((x: any) => x.numero));
      let numero = base, i = 1;
      while (pris.has(numero)) numero = `${base}-${++i}`;
      if (numero !== r.ref) r = await assemblerContrat({ partenaireId: partenaire_id, langue, extra, ref: numero });

      const cachet = await chargerCachet(r.cachetCandidats);
      const pdf = await genererPdf(numero, r.blocs, cachet.buffer);
      const path = `${numero}.pdf`;
      const { error: eUp } = await supabaseAdmin.storage
        .from("contrats").upload(path, pdf, { contentType: "application/pdf", upsert: true });
      if (eUp) throw new Error("Upload : " + eUp.message);

      const { error: eIns } = await supabaseAdmin.from("nexora_contrats").insert([{
        numero, type: r.modele, partenaire_id, langue: r.langue, pdf_path: path, genere_par: agent.email,
      }]);
      if (eIns) throw new Error("Enregistrement : " + eIns.message);

      const { data: signed } = await supabaseAdmin.storage.from("contrats").createSignedUrl(path, 3600);
      return NextResponse.json({ numero, url: signed?.signedUrl, cachet: !!cachet.buffer });
    }

    return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Erreur serveur" }, { status: 500 });
  }
}