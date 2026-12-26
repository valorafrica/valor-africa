import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { requireManager } from "../../../../lib/require-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Liste des marchés + listes de choix (pays, devises) pour le formulaire
export async function GET(req: NextRequest) {
  const auth = await requireManager(req);
  if (auth.denied) return auth.denied;

  const [markets, links, countries, currencies] = await Promise.all([
    supabaseAdmin.from("ec_markets").select("id, code, name, currency_code, active").order("name"),
    supabaseAdmin.from("ec_market_countries").select("market_id, country_code"),
    supabaseAdmin.from("ec_countries").select("code, name_fr, currency_code").eq("active", true).order("name_fr"),
    supabaseAdmin.from("ec_currencies").select("code, name").eq("active", true).order("code"),
  ]);

  const erreur = markets.error || links.error || countries.error || currencies.error;
  if (erreur) return NextResponse.json({ error: erreur.message }, { status: 500 });

  const paysParMarche: Record<string, string[]> = {};
  for (const l of links.data || []) {
    (paysParMarche[l.market_id] ||= []).push(l.country_code);
  }

  return NextResponse.json({
    markets: (markets.data || []).map((m) => ({ ...m, countries: paysParMarche[m.id] || [] })),
    countries: countries.data || [],
    currencies: currencies.data || [],
  });
}

// Créer un marché
export async function POST(req: NextRequest) {
  const auth = await requireManager(req);
  if (auth.denied) return auth.denied;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const code = String(body.code || "").trim().toLowerCase();
  const name = String(body.name || "").trim();
  const currency = String(body.currency_code || "").trim().toUpperCase();
  const countryCodes: string[] = Array.isArray(body.country_codes)
    ? Array.from(new Set(body.country_codes.map((c: any) => String(c).trim().toUpperCase())))
    : [];

  if (!/^[a-z0-9-]{2,40}$/.test(code))
    return NextResponse.json({ error: "Code invalide : 2 à 40 caractères, lettres minuscules, chiffres et tirets." }, { status: 400 });
  if (name.length < 2 || name.length > 100)
    return NextResponse.json({ error: "Le nom doit faire entre 2 et 100 caractères." }, { status: 400 });
  if (countryCodes.length === 0)
    return NextResponse.json({ error: "Choisis au moins un pays." }, { status: 400 });

  const { data: devise } = await supabaseAdmin.from("ec_currencies").select("code").eq("code", currency).maybeSingle();
  if (!devise) return NextResponse.json({ error: "Devise inconnue." }, { status: 400 });

  const { data: pays, error: ePays } = await supabaseAdmin
    .from("ec_countries").select("code, name_fr, currency_code").in("code", countryCodes);
  if (ePays) return NextResponse.json({ error: ePays.message }, { status: 500 });
  if ((pays || []).length !== countryCodes.length)
    return NextResponse.json({ error: "Un des pays choisis n'existe pas." }, { status: 400 });

  // XOF et XAF ne se mélangent jamais : chaque pays doit avoir la devise du marché
  const intrus = (pays || []).filter((p) => p.currency_code !== currency);
  if (intrus.length > 0)
    return NextResponse.json({
      error: `Devise incompatible (${currency}) pour : ${intrus.map((p) => `${p.name_fr} (${p.currency_code})`).join(", ")}.`,
    }, { status: 400 });

  const { data: market, error: eMarket } = await supabaseAdmin
    .from("ec_markets").insert([{ code, name, currency_code: currency }]).select("id").single();
  if (eMarket) {
    const doublon = eMarket.code === "23505";
    return NextResponse.json({ error: doublon ? "Ce code de marché existe déjà." : eMarket.message }, { status: doublon ? 409 : 500 });
  }

  const { error: eLiens } = await supabaseAdmin
    .from("ec_market_countries")
    .insert(countryCodes.map((c) => ({ market_id: market.id, country_code: c })));
  if (eLiens) {
    await supabaseAdmin.from("ec_markets").delete().eq("id", market.id);
    return NextResponse.json({ error: eLiens.message }, { status: 500 });
  }

  await supabaseAdmin.from("ec_audit_log").insert([{
    user_email: auth.manager.email,
    action: "create_market",
    table_name: "ec_markets",
    record_id: market.id,
    details: { code, name, currency_code: currency, country_codes: countryCodes },
  }]);

  return NextResponse.json({ id: market.id });
}