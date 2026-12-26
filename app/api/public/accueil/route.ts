import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { requireManager } from "../../../../lib/require-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ZERO = "00000000-0000-0000-0000-000000000000";

const NOMS: Record<string, string> = {
  "algérie": "DZ", "algerie": "DZ", "maroc": "MA", "tunisie": "TN",
  "côte d'ivoire": "CI", "cote d'ivoire": "CI", "madagascar": "MG",
  "nigeria": "NG", "rdc": "CD", "congo-kinshasa": "CD",
  "congo-brazzaville": "CG", "congo": "CG", "mali": "ML",
};
const codePays = (m: any) => {
  const v = String(m || "").trim().toLowerCase();
  return NOMS[v] || v.toUpperCase();
};

const urlPhoto = (p: string) =>
  /^https?:/.test(p) ? p : `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/photos/${p}`;

const choisir = (trads: any[], lang: string) =>
  trads.find((t) => t.language_code === lang) || trads[0];

async function estApercu(req: NextRequest) {
  if (!req.headers.get("authorization")) return false;
  const auth = await requireManager(req);
  return !auth.denied;
}

// Route PUBLIQUE : accueil d'une boutique (infos d'affichage + produits publiés avec leur prix)
export async function GET(req: NextRequest) {
  const shopSlug = (req.nextUrl.searchParams.get("shop") || "").trim().toLowerCase();
  if (!shopSlug) return NextResponse.json({ error: "Boutique manquante." }, { status: 400 });

  const apercu = await estApercu(req);

  const { data: shop } = await supabaseAdmin
    .from("ec_shops")
    .select("id, name, slug, default_language, active, announcement, logo_url, banner_url, footer, theme, country_code")
    .eq("slug", shopSlug)
    .maybeSingle();
  if (!shop || (!shop.active && !apercu))
    return NextResponse.json({ error: "Boutique introuvable." }, { status: 404 });

  const base = {
    shop: {
      name: shop.name,
      slug: shop.slug,
      announcement: shop.announcement || "",
      logo_url: shop.logo_url || "",
      banner_url: shop.banner_url || "",
      footer: shop.footer || {},
      theme: shop.theme || {},
    },
    apercu,
    shop_active: shop.active,
  };

  const { data: liens } = await supabaseAdmin
    .from("ec_shop_products")
    .select("product_id, position")
    .eq("shop_id", shop.id)
    .eq("visible", true)
    .order("position");
  const ids = (liens || []).map((l) => l.product_id);
  if (ids.length === 0) return NextResponse.json({ ...base, products: [] });

  const [prods, trads, imgs, prix] = await Promise.all([
    supabaseAdmin.from("ec_products").select("id, status").in("id", ids),
    supabaseAdmin.from("ec_product_translations").select("product_id, language_code, name, slug").in("product_id", ids),
    supabaseAdmin.from("ec_product_images").select("product_id, storage_path, is_main, position").in("product_id", ids).order("position"),
    supabaseAdmin.from("ec_product_prices").select("product_id, market_id, currency_code, price, sale_price").in("product_id", ids).eq("active", true),
  ]);
  if (prods.error || trads.error || imgs.error || prix.error)
    return NextResponse.json({ error: "Erreur de chargement." }, { status: 500 });

  const marketIds = Array.from(new Set((prix.data || []).map((p: any) => p.market_id)));
  const [mc, pays] = await Promise.all([
    supabaseAdmin.from("ec_market_countries").select("market_id, country_code").in("market_id", marketIds.length ? marketIds : [ZERO]),
    supabaseAdmin.from("ec_countries").select("code, crm_marche, active"),
  ]);

  const codesDuMarche = (marketId: string) =>
    (mc.data || [])
      .filter((x) => x.market_id === marketId)
      .map((l) => {
        const c = (pays.data || []).find((x) => x.code === l.country_code);
        return c && c.active !== false ? codePays(c.crm_marche || c.code) : "";
      })
      .filter(Boolean);

  const paysBoutique = codePays(shop.country_code);
  const publies = (prods.data || []).filter((p) => apercu || p.status === "published").map((p) => p.id);

  const products = (liens || [])
    .filter((l) => publies.includes(l.product_id))
    .map((l) => {
      const t = choisir((trads.data || []).filter((x) => x.product_id === l.product_id), shop.default_language);
      const photos = (imgs.data || [])
        .filter((i) => i.product_id === l.product_id)
        .sort((a, b) => Number(b.is_main) - Number(a.is_main) || a.position - b.position);
      const lignes = (prix.data || []).filter((x) => x.product_id === l.product_id);
      const ligne = lignes.find((x) => codesDuMarche(x.market_id).includes(paysBoutique)) || lignes[0];
      return {
        name: t?.name || "",
        slug: t?.slug || "",
        photo: photos[0] ? urlPhoto(photos[0].storage_path) : null,
        price: ligne ? Number(ligne.price) : null,
        sale_price: ligne && ligne.sale_price ? Number(ligne.sale_price) : null,
        currency: ligne?.currency_code || "",
      };
    })
    .filter((p) => p.slug);

  return NextResponse.json({ ...base, products });
}