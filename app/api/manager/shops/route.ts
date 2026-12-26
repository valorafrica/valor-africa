import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { requireManager } from "../../../../lib/require-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Domaines qui ne doivent jamais être attribués à une boutique (domaines du CRM)
const DOMAINES_INTERDITS = ["valor-africa.vercel.app"];

// Liste des boutiques + listes de choix (marchés, langues)
export async function GET(req: NextRequest) {
  const auth = await requireManager(req);
  if (auth.denied) return auth.denied;

  const [shops, shopMarkets, domains, markets, languages] = await Promise.all([
    supabaseAdmin.from("ec_shops").select("id, slug, name, default_language, active").order("name"),
    supabaseAdmin.from("ec_shop_markets").select("shop_id, market_id"),
    supabaseAdmin.from("ec_domains").select("id, hostname, shop_id, active, verified"),
    supabaseAdmin.from("ec_markets").select("id, name, currency_code").eq("active", true).order("name"),
    supabaseAdmin.from("ec_languages").select("code, name").eq("active", true).order("name"),
  ]);

  const erreur = shops.error || shopMarkets.error || domains.error || markets.error || languages.error;
  if (erreur) return NextResponse.json({ error: erreur.message }, { status: 500 });

  const nomsMarches: Record<string, string> = {};
  for (const m of markets.data || []) nomsMarches[m.id] = m.name;

  return NextResponse.json({
    shops: (shops.data || []).map((s) => ({
      ...s,
      markets: (shopMarkets.data || [])
        .filter((l) => l.shop_id === s.id)
        .map((l) => nomsMarches[l.market_id])
        .filter(Boolean),
      domains: (domains.data || []).filter((d) => d.shop_id === s.id),
    })),
    markets: markets.data || [],
    languages: languages.data || [],
  });
}

// Créer une boutique (inactive), ses marchés et, si demandé, un domaine (inactif, non vérifié)
export async function POST(req: NextRequest) {
  const auth = await requireManager(req);
  if (auth.denied) return auth.denied;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const name = String(body.name || "").trim();
  const slug = String(body.slug || "").trim().toLowerCase();
  const language = String(body.default_language || "").trim().toLowerCase();
  const hostname = String(body.hostname || "").trim().toLowerCase();
  const marketIds: string[] = Array.isArray(body.market_ids)
    ? Array.from(new Set(body.market_ids.map((m: any) => String(m))))
    : [];

  if (name.length < 2 || name.length > 100)
    return NextResponse.json({ error: "Le nom doit faire entre 2 et 100 caractères." }, { status: 400 });
  if (!/^[a-z0-9-]{2,40}$/.test(slug))
    return NextResponse.json({ error: "Identifiant invalide : 2 à 40 caractères, lettres minuscules, chiffres et tirets." }, { status: 400 });
  if (marketIds.length === 0)
    return NextResponse.json({ error: "Choisis au moins un marché." }, { status: 400 });

  const { data: langue } = await supabaseAdmin.from("ec_languages").select("code").eq("code", language).maybeSingle();
  if (!langue) return NextResponse.json({ error: "Langue inconnue." }, { status: 400 });

  const { data: marches, error: eMarches } = await supabaseAdmin
    .from("ec_markets").select("id").in("id", marketIds).eq("active", true);
  if (eMarches) return NextResponse.json({ error: eMarches.message }, { status: 500 });
  if ((marches || []).length !== marketIds.length)
    return NextResponse.json({ error: "Un des marchés choisis n'existe pas ou est désactivé." }, { status: 400 });

  if (hostname) {
    if (!/^(?!-)[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63})+$/.test(hostname) || hostname.length > 253)
      return NextResponse.json({ error: "Domaine invalide. Exemple : maboutique.com (sans https:// ni /)." }, { status: 400 });
    if (DOMAINES_INTERDITS.includes(hostname))
      return NextResponse.json({ error: "Ce domaine est celui du CRM, il ne peut pas être utilisé pour une boutique." }, { status: 400 });
  }

  const { data: shop, error: eShop } = await supabaseAdmin
    .from("ec_shops")
    .insert([{ name, slug, default_language: language, active: false }])
    .select("id")
    .single();
  if (eShop) {
    const doublon = eShop.code === "23505";
    return NextResponse.json({ error: doublon ? "Cet identifiant de boutique existe déjà." : eShop.message }, { status: doublon ? 409 : 500 });
  }

  const annuler = async () => {
    await supabaseAdmin.from("ec_shops").delete().eq("id", shop.id);
  };

  const { error: eLiens } = await supabaseAdmin
    .from("ec_shop_markets")
    .insert(marketIds.map((m) => ({ shop_id: shop.id, market_id: m })));
  if (eLiens) {
    await annuler();
    return NextResponse.json({ error: eLiens.message }, { status: 500 });
  }

  let domainId: string | null = null;
  if (hostname) {
    const { data: domaine, error: eDomaine } = await supabaseAdmin
      .from("ec_domains")
      .insert([{ hostname, shop_id: shop.id, active: false, verified: false }])
      .select("id")
      .single();
    if (eDomaine) {
      await annuler();
      const doublon = eDomaine.code === "23505";
      return NextResponse.json({ error: doublon ? "Ce domaine est déjà utilisé par une autre boutique." : eDomaine.message }, { status: doublon ? 409 : 500 });
    }
    domainId = domaine.id;

    const { error: eDm } = await supabaseAdmin
      .from("ec_domain_markets")
      .insert(marketIds.map((m) => ({ domain_id: domaine.id, market_id: m })));
    if (eDm) {
      await annuler();
      return NextResponse.json({ error: eDm.message }, { status: 500 });
    }
  }

  await supabaseAdmin.from("ec_audit_log").insert([{
    user_email: auth.manager.email,
    action: "create_shop",
    table_name: "ec_shops",
    record_id: shop.id,
    details: { name, slug, default_language: language, market_ids: marketIds, hostname: hostname || null, domain_id: domainId },
  }]);

  return NextResponse.json({ id: shop.id });
}