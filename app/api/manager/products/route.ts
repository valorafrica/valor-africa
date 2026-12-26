import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { requireManager } from "../../../../lib/require-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUTS = ["draft", "active"];

const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

const nettoyerLabel = (v: any) => String(v ?? "").trim().slice(0, 30);

// Offres : "qty" packs pour un prix total par marché. Le prix d'un seul pack reste le prix normal.
function nettoyerOffres(brut: any, marchesAutorises: string[]) {
  if (!Array.isArray(brut)) return [];
  const sortie: { qty: number; totals: Record<string, number> }[] = [];
  const vus = new Set<number>();
  for (const o of brut.slice(0, 6)) {
    const qty = Math.floor(Number(o?.qty));
    if (!Number.isFinite(qty) || qty < 2 || qty > 10 || vus.has(qty)) continue;
    const totals: Record<string, number> = {};
    for (const [marketId, v] of Object.entries(o?.totals || {})) {
      const n = Number(v);
      if (marchesAutorises.includes(marketId) && Number.isFinite(n) && n > 0) totals[marketId] = n;
    }
    if (Object.keys(totals).length === 0) continue;
    vus.add(qty);
    sortie.push({ qty, totals });
  }
  return sortie.sort((a, b) => a.qty - b.qty);
}

// Liste des boutiques (avec leurs marchés) et des produits
export async function GET(req: NextRequest) {
  const auth = await requireManager(req);
  if (auth.denied) return auth.denied;

  const [shops, shopMarkets, markets, shopProducts] = await Promise.all([
    supabaseAdmin.from("ec_shops").select("id, slug, name, default_language").order("name"),
    supabaseAdmin.from("ec_shop_markets").select("shop_id, market_id"),
    supabaseAdmin.from("ec_markets").select("id, name, currency_code").eq("active", true),
    supabaseAdmin.from("ec_shop_products").select("shop_id, product_id, visible, position").order("position"),
  ]);
  const erreur = shops.error || shopMarkets.error || markets.error || shopProducts.error;
  if (erreur) return NextResponse.json({ error: erreur.message }, { status: 500 });

  const ids = (shopProducts.data || []).map((p) => p.product_id);
  let produits: any[] = [], traductions: any[] = [], images: any[] = [], prix: any[] = [];
  if (ids.length > 0) {
    const [p, t, i, pr] = await Promise.all([
      supabaseAdmin.from("ec_products").select("id, sku, status, unit_label, offers").in("id", ids),
      supabaseAdmin.from("ec_product_translations").select("product_id, language_code, name, slug").in("product_id", ids),
      supabaseAdmin.from("ec_product_images").select("product_id, storage_path, is_main, position, media_type").in("product_id", ids).order("position"),
      supabaseAdmin.from("ec_product_prices").select("product_id, market_id, currency_code, price").in("product_id", ids),
    ]);
    const e2 = p.error || t.error || i.error || pr.error;
    if (e2) return NextResponse.json({ error: e2.message }, { status: 500 });
    produits = p.data || []; traductions = t.data || []; images = i.data || []; prix = pr.data || [];
  }

  const marchesParId: Record<string, any> = {};
  for (const m of markets.data || []) marchesParId[m.id] = m;

  const boutiques = (shops.data || []).map((s) => ({
    id: s.id, name: s.name, slug: s.slug, default_language: s.default_language,
    markets: (shopMarkets.data || [])
      .filter((l) => l.shop_id === s.id)
      .map((l) => marchesParId[l.market_id])
      .filter(Boolean),
  }));

  const items = (shopProducts.data || []).map((sp) => {
    const shop = boutiques.find((b) => b.id === sp.shop_id);
    const prod = produits.find((p) => p.id === sp.product_id);
    const trads = traductions.filter((t) => t.product_id === sp.product_id);
    const trad = trads.find((t) => t.language_code === shop?.default_language) || trads[0];
    const imgs = images.filter((i) => i.product_id === sp.product_id);
    const img = imgs.find((i) => i.is_main);
    const medias = imgs
      .filter((i) => !i.is_main)
      .map((i) => ({ path: i.storage_path, type: i.media_type === "video" ? "video" : "image" }));
    return {
      shop_id: sp.shop_id,
      shop_name: shop?.name || "",
      product_id: sp.product_id,
      visible: sp.visible,
      sku: prod?.sku || "",
      status: prod?.status || "",
      unit_label: prod?.unit_label || "",
      offers: Array.isArray(prod?.offers) ? prod.offers : [],
      name: trad?.name || "(sans nom)",
      slug: trad?.slug || "",
      photo: img?.storage_path || null,
      medias,
      prices: prix
        .filter((p) => p.product_id === sp.product_id)
        .map((p) => ({ market: marchesParId[p.market_id]?.name || "", price: p.price, currency: p.currency_code })),
    };
  });

  return NextResponse.json({ shops: boutiques, products: items });
}

// Créer un produit : fiche, nom, prix, photo, offres, lien avec la boutique
export async function POST(req: NextRequest) {
  const auth = await requireManager(req);
  if (auth.denied) return auth.denied;

  let body: any;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const shopId = String(body.shop_id || "");
  const name = String(body.name || "").trim();
  const description = String(body.description || "").trim();
  const status = String(body.status || "draft");
  const photoPath = String(body.photo_path || "").trim();
  const unitLabel = nettoyerLabel(body.unit_label);
  const prix: { market_id: string; price: number }[] = Array.isArray(body.prices)
    ? body.prices.map((p: any) => ({ market_id: String(p.market_id), price: Number(p.price) }))
    : [];

  if (name.length < 2 || name.length > 150)
    return NextResponse.json({ error: "Le nom doit faire entre 2 et 150 caractères." }, { status: 400 });
  if (!STATUTS.includes(status))
    return NextResponse.json({ error: "Statut inconnu." }, { status: 400 });
  const slug = slugify(name);
  if (slug.length < 2)
    return NextResponse.json({ error: "Le nom doit contenir des lettres ou des chiffres." }, { status: 400 });

  const { data: shop } = await supabaseAdmin
    .from("ec_shops").select("id, default_language").eq("id", shopId).maybeSingle();
  if (!shop) return NextResponse.json({ error: "Boutique introuvable." }, { status: 400 });

  const { data: liens } = await supabaseAdmin.from("ec_shop_markets").select("market_id").eq("shop_id", shopId);
  const marchesBoutique = (liens || []).map((l) => l.market_id);
  const { data: marches } = await supabaseAdmin
    .from("ec_markets").select("id, currency_code").in("id", marchesBoutique.length ? marchesBoutique : ["00000000-0000-0000-0000-000000000000"]);

  const prixValides = prix.filter((p) => Number.isFinite(p.price) && p.price > 0);
  for (const p of prixValides) {
    if (!marchesBoutique.includes(p.market_id))
      return NextResponse.json({ error: "Un prix concerne un marché qui n'est pas dans cette boutique." }, { status: 400 });
  }
  const offres = nettoyerOffres(body.offers, marchesBoutique);

  const sku = `${slug.toUpperCase().replace(/-/g, "").slice(0, 8)}-${Math.floor(1000 + Math.random() * 9000)}`;

  const { data: produit, error: eProd } = await supabaseAdmin
    .from("ec_products")
    .insert([{ sku, status, legacy_produit_nom: name, created_by: auth.manager.email, unit_label: unitLabel || null, offers: offres }])
    .select("id")
    .single();
  if (eProd) return NextResponse.json({ error: "Création du produit impossible : " + eProd.message }, { status: 500 });

  const annuler = async () => {
    await supabaseAdmin.from("ec_shop_products").delete().eq("product_id", produit.id);
    await supabaseAdmin.from("ec_product_images").delete().eq("product_id", produit.id);
    await supabaseAdmin.from("ec_product_prices").delete().eq("product_id", produit.id);
    await supabaseAdmin.from("ec_product_translations").delete().eq("product_id", produit.id);
    await supabaseAdmin.from("ec_products").delete().eq("id", produit.id);
  };

  const { error: eTrad } = await supabaseAdmin.from("ec_product_translations").insert([{
    product_id: produit.id, language_code: shop.default_language, name, slug, description,
  }]);
  if (eTrad) {
    await annuler();
    const doublon = eTrad.code === "23505";
    return NextResponse.json({ error: doublon ? "Un produit avec ce nom existe déjà." : "Nom du produit : " + eTrad.message }, { status: doublon ? 409 : 500 });
  }

  if (prixValides.length > 0) {
    const { error: ePrix } = await supabaseAdmin.from("ec_product_prices").insert(
      prixValides.map((p) => ({
        product_id: produit.id, market_id: p.market_id,
        currency_code: (marches || []).find((m) => m.id === p.market_id)?.currency_code,
        price: p.price, active: true,
      }))
    );
    if (ePrix) { await annuler(); return NextResponse.json({ error: "Prix : " + ePrix.message }, { status: 500 }); }
  }

  if (photoPath) {
    const { error: eImg } = await supabaseAdmin.from("ec_product_images").insert([{
      product_id: produit.id, storage_path: photoPath, alt_text: name, position: 0, is_main: true,
    }]);
    if (eImg) { await annuler(); return NextResponse.json({ error: "Photo : " + eImg.message }, { status: 500 }); }
  }

  const { count } = await supabaseAdmin
    .from("ec_shop_products").select("*", { count: "exact", head: true }).eq("shop_id", shopId);
  const { error: eLien } = await supabaseAdmin.from("ec_shop_products").insert([{
    shop_id: shopId, product_id: produit.id, visible: true, position: (count || 0) + 1,
  }]);
  if (eLien) { await annuler(); return NextResponse.json({ error: "Lien boutique : " + eLien.message }, { status: 500 }); }

  await supabaseAdmin.from("ec_audit_log").insert([{
    user_email: auth.manager.email, action: "create_product", table_name: "ec_products",
    record_id: produit.id, details: { name, slug, shop_id: shopId, status, prices: prixValides, unit_label: unitLabel, offers: offres },
  }]);

  return NextResponse.json({ id: produit.id });
}

// Afficher / masquer, changer le statut, le nom de l'unité, les offres ou les médias
export async function PATCH(req: NextRequest) {
  const auth = await requireManager(req);
  if (auth.denied) return auth.denied;

  let body: any;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const productId = String(body.product_id || "");
  const shopId = String(body.shop_id || "");
  if (!productId) return NextResponse.json({ error: "Produit manquant." }, { status: 400 });

  if (typeof body.visible === "boolean") {
    const { error } = await supabaseAdmin
      .from("ec_shop_products").update({ visible: body.visible }).eq("product_id", productId).eq("shop_id", shopId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (body.status !== undefined) {
    if (!STATUTS.includes(String(body.status)))
      return NextResponse.json({ error: "Statut inconnu." }, { status: 400 });
    const { error } = await supabaseAdmin.from("ec_products").update({ status: body.status }).eq("id", productId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (body.unit_label !== undefined || body.offers !== undefined) {
    if (!shopId) return NextResponse.json({ error: "Boutique manquante." }, { status: 400 });
    const { data: liens } = await supabaseAdmin.from("ec_shop_markets").select("market_id").eq("shop_id", shopId);
    const autorises = (liens || []).map((l) => l.market_id);
    const maj: any = {};
    if (body.unit_label !== undefined) maj.unit_label = nettoyerLabel(body.unit_label) || null;
    if (body.offers !== undefined) maj.offers = nettoyerOffres(body.offers, autorises);
    const { error } = await supabaseAdmin.from("ec_products").update(maj).eq("id", productId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await supabaseAdmin.from("ec_audit_log").insert([{
      user_email: auth.manager.email, action: "update_product_offers", table_name: "ec_products",
      record_id: productId, details: maj,
    }]);
  }
  if (body.medias !== undefined) {
    if (!Array.isArray(body.medias))
      return NextResponse.json({ error: "Liste de médias invalide." }, { status: 400 });
    const medias = body.medias
      .slice(0, 8)
      .map((m: any) => ({ path: String(m?.path || "").trim(), type: m?.type === "video" ? "video" : "image" }))
      .filter((m: any) => m.path.length > 0 && m.path.length < 500);
    const { error: eDel } = await supabaseAdmin
      .from("ec_product_images").delete().eq("product_id", productId).eq("is_main", false);
    if (eDel) return NextResponse.json({ error: eDel.message }, { status: 500 });
    if (medias.length > 0) {
      const { error: eIns } = await supabaseAdmin.from("ec_product_images").insert(
        medias.map((m: any, i: number) => ({
          product_id: productId, storage_path: m.path, media_type: m.type,
          alt_text: "", position: i + 1, is_main: false,
        }))
      );
      if (eIns) return NextResponse.json({ error: eIns.message }, { status: 500 });
    }
    await supabaseAdmin.from("ec_audit_log").insert([{
      user_email: auth.manager.email, action: "update_product_medias", table_name: "ec_products",
      record_id: productId, details: { medias },
    }]);
  }
  return NextResponse.json({ ok: true });
}