import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { requireManager } from "../../../../lib/require-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PLAFOND = 100;
const A_TRAITER = ["Nouveau", "Non confirmé"];

const NOMS: Record<string, string> = {
  "algérie": "DZ", "algerie": "DZ", "maroc": "MA", "tunisie": "TN",
  "côte d'ivoire": "CI", "cote d'ivoire": "CI", "madagascar": "MG",
  "nigeria": "NG", "rdc": "CD", "congo-kinshasa": "CD",
  "congo-brazzaville": "CG", "congo": "CG", "mali": "ML",
};
const code = (m: any) => {
  const v = String(m || "").trim().toLowerCase();
  return NOMS[v] || v.toUpperCase();
};
const statutEff = (l: any) => l.statut_confirmation || l.statut || "Nouveau";
const aTraiter = (l: any) => A_TRAITER.includes(statutEff(l));

// Nombre de commandes à traiter par CRC (clé = auth_id du CRC)
async function compter(): Promise<Record<string, number>> {
  const { data } = await supabaseAdmin
    .from("Leads")
    .select("crc_agent_id, statut, statut_confirmation")
    .not("crc_agent_id", "is", null);
  const res: Record<string, number> = {};
  for (const l of data || []) {
    if (aTraiter(l)) res[l.crc_agent_id] = (res[l.crc_agent_id] || 0) + 1;
  }
  return res;
}

async function ecrireHistorique(leadIds: number[], crcNom: string, managerNom: string, action: string) {
  if (leadIds.length === 0) return;
  await supabaseAdmin.from("historique").insert(
    leadIds.map((id) => ({
      lead_id: id,
      action,
      commentaire: `Affecté à ${crcNom}`,
      agent_nom: managerNom,
      agent_role: "Manager",
    }))
  );
}

export async function POST(req: NextRequest) {
  const auth = await requireManager(req);
  if (auth.denied) return auth.denied;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const { data: crcs, error: eCrc } = await supabaseAdmin
    .from("Profiles")
    .select("auth_id, nom, marche")
    .eq("role", "crc")
    .or("actif.is.null,actif.eq.true")
    .not("auth_id", "is", null);
  if (eCrc) return NextResponse.json({ error: eCrc.message }, { status: 500 });

  const maintenant = new Date().toISOString();

  // ───────── MANUEL ─────────
  if (body.action === "manual") {
    const ids: number[] = Array.isArray(body.lead_ids)
      ? body.lead_ids.map(Number).filter((n: number) => Number.isFinite(n))
      : [];
    if (ids.length === 0) return NextResponse.json({ error: "Aucune commande choisie." }, { status: 400 });

    const crc = (crcs || []).find((c) => c.auth_id === body.crc_auth_id);
    if (!crc) return NextResponse.json({ error: "CRC introuvable ou inactif." }, { status: 400 });

    const { data: leads, error: eLeads } = await supabaseAdmin
      .from("Leads")
      .select("id, marche, statut, statut_confirmation, crc_agent_id")
      .in("id", ids);
    if (eLeads) return NextResponse.json({ error: eLeads.message }, { status: 500 });

    const horsPays = (leads || []).filter((l) => code(l.marche) !== code(crc.marche));
    if (horsPays.length > 0)
      return NextResponse.json(
        { error: `${horsPays.length} commande(s) ne sont pas du pays de ${crc.nom} (${crc.marche}). Rien n'a été affecté.` },
        { status: 400 }
      );

    const compteurs = await compter();
    const actuel = compteurs[crc.auth_id] || 0;
    const nouveaux = (leads || []).filter((l) => l.crc_agent_id !== crc.auth_id && aTraiter(l)).length;
    if (actuel + nouveaux > PLAFOND)
      return NextResponse.json(
        { error: `${crc.nom} a déjà ${actuel} commandes à traiter (maximum ${PLAFOND}). Tu peux encore en ajouter ${Math.max(0, PLAFOND - actuel)}. Rien n'a été affecté.` },
        { status: 400 }
      );

    const { error: eUp } = await supabaseAdmin
      .from("Leads")
      .update({ crc_agent_id: crc.auth_id, crc_agent_nom: crc.nom, assigned_at: maintenant })
      .in("id", (leads || []).map((l) => l.id));
    if (eUp) return NextResponse.json({ error: eUp.message }, { status: 500 });

    await ecrireHistorique((leads || []).map((l) => l.id), crc.nom, auth.manager.nom, "Affectation manuelle");
    return NextResponse.json({ ok: true, affectes: (leads || []).length });
  }

  // ───────── AUTOMATIQUE ─────────
  if (body.action === "auto") {
    const { data: libres, error: eLibres } = await supabaseAdmin
      .from("Leads")
      .select("id, marche, statut, statut_confirmation")
      .is("crc_agent_id", null);
    if (eLibres) return NextResponse.json({ error: eLibres.message }, { status: 500 });

    const compteurs = await compter();
    const charge: Record<string, number> = {};
    for (const c of crcs || []) charge[c.auth_id] = compteurs[c.auth_id] || 0;

    const parCrc: Record<string, number[]> = {};
    let sansCrc = 0;
    let pleins = 0;

    for (const l of (libres || []).filter(aTraiter)) {
      const candidats = (crcs || []).filter((c) => code(c.marche) === code(l.marche));
      if (candidats.length === 0) { sansCrc++; continue; }
      const dispo = candidats.filter((c) => charge[c.auth_id] < PLAFOND);
      if (dispo.length === 0) { pleins++; continue; }
      dispo.sort((a, b) => charge[a.auth_id] - charge[b.auth_id]);
      const choisi = dispo[0];
      charge[choisi.auth_id]++;
      (parCrc[choisi.auth_id] ||= []).push(l.id);
    }

    let total = 0;
    for (const c of crcs || []) {
      const ids = parCrc[c.auth_id];
      if (!ids || ids.length === 0) continue;
      const { error } = await supabaseAdmin
        .from("Leads")
        .update({ crc_agent_id: c.auth_id, crc_agent_nom: c.nom, assigned_at: maintenant })
        .in("id", ids);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      await ecrireHistorique(ids, c.nom, auth.manager.nom, "Affectation automatique");
      total += ids.length;
    }

    return NextResponse.json({ ok: true, affectes: total, sans_crc: sansCrc, crc_pleins: pleins });
  }

  return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
}