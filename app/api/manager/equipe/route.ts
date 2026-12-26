import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { requireManager } from "../../../../lib/require-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROLES = ["manager", "media_buyer", "crc", "crl", "livreur", "stock", "comptable"];
const MARCHES = ["DZ", "MA", "TN", "CI", "MG", "NG", "CD", "CG", "ML", "global"];

// Créer un membre : compte de connexion + ligne Profiles (avec auth_id)
export async function POST(req: NextRequest) {
  const auth = await requireManager(req);
  if (auth.denied) return auth.denied;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const nom = String(body.nom || "").trim();
  const password = String(body.password || "");
  const role = String(body.role || "");
  const marche = String(body.marche || "");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return NextResponse.json({ error: "Email invalide." }, { status: 400 });
  if (nom.length < 2 || nom.length > 100)
    return NextResponse.json({ error: "Le nom doit faire entre 2 et 100 caractères." }, { status: 400 });
  if (password.length < 8)
    return NextResponse.json({ error: "Le mot de passe doit faire au moins 8 caractères." }, { status: 400 });
  if (!ROLES.includes(role))
    return NextResponse.json({ error: "Rôle inconnu." }, { status: 400 });
  if (!MARCHES.includes(marche))
    return NextResponse.json({ error: "Marché inconnu." }, { status: 400 });

  const { data: existant } = await supabaseAdmin
    .from("Profiles").select("id").ilike("email", email).maybeSingle();
  if (existant)
    return NextResponse.json({ error: "Un membre avec cet email existe déjà." }, { status: 409 });

  const { data: cree, error: eCompte } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (eCompte || !cree?.user)
    return NextResponse.json({ error: "Création du compte impossible : " + (eCompte?.message || "erreur inconnue") }, { status: 400 });

  const { error: eProfil } = await supabaseAdmin.from("Profiles").insert([{
    email,
    nom,
    role,
    marche,
    actif: true,
    auth_id: cree.user.id,
  }]);
  if (eProfil) {
    await supabaseAdmin.auth.admin.deleteUser(cree.user.id);
    return NextResponse.json({ error: "Création du profil impossible : " + eProfil.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, auth_id: cree.user.id });
}