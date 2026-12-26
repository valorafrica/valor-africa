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

async function chargerBoutique(shopSlug: string, apercu: boolean) {
  const { data: shop } = await supabaseAdmin
    .from("ec_shops")
    .select("id, name, slug, default_language, active, announcement, logo_url, footer, country_code")
    .eq("slug", shopSlug)
    .maybeSingle();
  if (!shop || (!shop.active && !apercu)) return null;
  const { data: liens } = await supabaseAdmin
    .from("ec_shop_products")
    .select("product_id, position")
    .eq("shop_id", shop.id)
    .eq("visible", true)
    .order("position");
  return { shop, liens: liens || [] };
}

async function trouverProduit(liens: any[], produitSlug: string, apercu: boolean) {
  const ids = liens.map((l) => l.product_id);
  if (ids.length === 0) return null;
  const { data: trads } = await supabaseAdmin
    .from("ec_product_translations")
    .select("product_id, language_code, name, slug, description, blocks")
    .in("product_id", ids);
  const cible = (trads || []).find((t: any) => t.slug === produitSlug);
  if (!cible) return null;
  const { data: prod } = await supabaseAdmin
    .from("ec_products").select("id, status, unit_label, offers").eq("id", cible.product_id).maybeSingle();
  if (!prod || (prod.status !== "published" && !apercu)) return null;
  return {
    ...cible,
    unit_label: prod.unit_label || "",
    offers: Array.isArray(prod.offers) ? prod.offers : [],
  };
}

async function listeProduits(shop: any, liens: any[], apercu: boolean) {
  const ids = liens.map((l) => l.product_id);
  if (ids.length === 0) return [];
  const [prods, trads, imgs] = await Promise.all([
    supabaseAdmin.from("ec_products").select("id, status").in("id", ids),
    supabaseAdmin.from("ec_product_translations").select("product_id, language_code, name, slug").in("product_id", ids),
    supabaseAdmin.from("ec_product_images").select("product_id, storage_path, is_main, position").in("product_id", ids).order("position"),
  ]);
  const publies = (prods.data || []).filter((p) => apercu || p.status === "published").map((p) => p.id);
  return liens
    .filter((l) => publies.includes(l.product_id))
    .map((l) => {
      const t = choisir((trads.data || []).filter((x) => x.product_id === l.product_id), shop.default_language);
      const photos = (imgs.data || [])
        .filter((i) => i.product_id === l.product_id)
        .sort((a, b) => Number(b.is_main) - Number(a.is_main) || a.position - b.position)
        .map((i) => urlPhoto(i.storage_path));
      return { product_id: l.product_id, name: t?.name || "", slug: t?.slug || "", photos };
    })
    .filter((p) => p.slug);
}

// Pays où le produit est vendu, avec le prix, le marché et l'état du stock de chaque pays
async function chargerPays(productId: string) {
  const { data: prix } = await supabaseAdmin
    .from("ec_product_prices")
    .select("market_id, currency_code, price, sale_price")
    .eq("product_id", productId)
    .eq("active", true);
  const marketIds = (prix || []).map((p) => p.market_id);
  if (marketIds.length === 0) return [];
  const [mc, pays, stocks] = await Promise.all([
    supabaseAdmin.from("ec_market_countries").select("market_id, country_code").in("market_id", marketIds),
    supabaseAdmin.from("ec_countries").select("code, name_fr, crm_marche, active"),
    supabaseAdmin.from("ec_product_stock").select("market_id, quantity, reserved, manual_out_of_stock").eq("product_id", productId).in("market_id", marketIds),
  ]);
  const enRupture = (marketId: string) => {
    const s = (stocks.data || []).find((x) => x.market_id === marketId);
    if (!s) return false; // pas de ligne de stock : on ne bloque pas
    return !!s.manual_out_of_stock || Number(s.quantity || 0) - Number(s.reserved || 0) <= 0;
  };
  const sortie: any[] = [];
  const vus = new Set<string>();
  for (const p of prix || []) {
    for (const l of (mc.data || []).filter((x) => x.market_id === p.market_id)) {
      const c = (pays.data || []).find((x) => x.code === l.country_code);
      if (!c || c.active === false) continue;
      const code = codePays(c.crm_marche || c.code);
      if (vus.has(code)) continue;
      vus.add(code);
      sortie.push({
        code, name: c.name_fr, currency: p.currency_code, market_id: p.market_id,
        price: Number(p.price), sale_price: p.sale_price ? Number(p.sale_price) : null,
        out: enRupture(p.market_id),
      });
    }
  }
  return sortie;
}

export async function GET(req: NextRequest) {
  const shopSlug = (req.nextUrl.searchParams.get("shop") || "").trim().toLowerCase();
  const produitSlug = (req.nextUrl.searchParams.get("produit") || "").trim().toLowerCase();
  if (!shopSlug) return NextResponse.json({ error: "Boutique manquante." }, { status: 400 });

  const apercu = await estApercu(req);
  const charge = await chargerBoutique(shopSlug, apercu);
  if (!charge) return NextResponse.json({ error: "Boutique introuvable." }, { status: 404 });
  const { shop, liens } = charge;

  const base = {
    shop: {
      name: shop.name, slug: shop.slug, announcement: shop.announcement || "",
      logo_url: shop.logo_url || "", footer: shop.footer || {}, country_code: shop.country_code || "",
    },
    apercu,
    shop_active: shop.active,
  };

  const liste = await listeProduits(shop, liens, apercu);

  if (!produitSlug) {
    return NextResponse.json({
      ...base,
      products: liste.map((p) => ({ name: p.name, slug: p.slug, photo: p.photos[0] || null })),
    });
  }

  const cible = await trouverProduit(liens, produitSlug, apercu);
  if (!cible) return NextResponse.json({ error: "Produit introuvable." }, { status: 404 });

  const moi = liste.find((p) => p.product_id === cible.product_id);
  const blocs = (Array.isArray(cible.blocks) ? cible.blocks : []).map((b: any) => {
    if (b?.type === "image") return { type: "image", url: urlPhoto(String(b.url || "")) };
    if (b?.type === "avis")
      return {
        type: "avis",
        items: (Array.isArray(b.items) ? b.items : []).map((a: any) => ({
          nom: String(a.nom || ""), texte: String(a.texte || ""), note: Math.min(5, Math.max(1, Number(a.note) || 5)),
        })),
      };
    return {
      type: "section",
      title: String(b?.title || ""),
      text: String(b?.text || ""),
      items: (Array.isArray(b?.items) ? b.items : []).map((x: any) => String(x)),
    };
  });

  return NextResponse.json({
    ...base,
    product: {
      name: cible.name,
      slug: cible.slug,
      description: cible.description || "",
      photos: moi?.photos || [],
      blocks: blocs,
      unit_label: cible.unit_label,
      offers: cible.offers,
      countries: await chargerPays(cible.product_id),
    },
    others: liste
      .filter((p) => p.product_id !== cible.product_id)
      .slice(0, 4)
      .map((p) => ({ name: p.name, slug: p.slug, photo: p.photos[0] || null })),
  });
}

// ───────── Commande d'un client ─────────
const essais = new Map<string, number[]>();

async function affecterAuCrc(leadId: number, marche: string) {
  const { data: crcs } = await supabaseAdmin
    .from("Profiles")
    .select("auth_id, nom, marche")
    .eq("role", "crc")
    .or("actif.is.null,actif.eq.true")
    .not("auth_id", "is", null);
  const candidats = (crcs || []).filter((c) => codePays(c.marche) === marche);
  if (candidats.length === 0) return;

  const { data: pris } = await supabaseAdmin
    .from("Leads")
    .select("crc_agent_id, statut, statut_confirmation")
    .in("crc_agent_id", candidats.map((c) => c.auth_id));
  const charge: Record<string, number> = {};
  for (const c of candidats) charge[c.auth_id] = 0;
  for (const l of pris || []) {
    const s = l.statut_confirmation || l.statut || "Nouveau";
    if (A_TRAITER.includes(s)) charge[l.crc_agent_id] = (charge[l.crc_agent_id] || 0) + 1;
  }
  const dispo = candidats.filter((c) => charge[c.auth_id] < PLAFOND).sort((a, b) => charge[a.auth_id] - charge[b.auth_id]);
  if (dispo.length === 0) return;
  const crc = dispo[0];

  await supabaseAdmin
    .from("Leads")
    .update({ crc_agent_id: crc.auth_id, crc_agent_nom: crc.nom, assigned_at: new Date().toISOString() })
    .eq("id", leadId);
  await supabaseAdmin.from("historique").insert([{
    lead_id: leadId, action: "Affectation automatique", commentaire: `Affecté à ${crc.nom}`,
    agent_nom: "Site boutique", agent_role: "Système",
  }]);
}

export async function POST(req: NextRequest) {
  let body: any;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  // Champ piège : un humain ne le remplit jamais
  if (String(body.website || "").trim() !== "") return NextResponse.json({ ok: true });

  // Limite : 5 commandes par 10 minutes et par adresse
  const ip = (req.headers.get("x-forwarded-for") || "inconnu").split(",")[0].trim();
  const maintenant = Date.now();
  const recents = (essais.get(ip) || []).filter((t) => maintenant - t < 10 * 60 * 1000);
  if (recents.length >= 5)
    return NextResponse.json({ error: "Trop de commandes. Réessaie dans quelques minutes." }, { status: 429 });
  essais.set(ip, [...recents, maintenant]);

  const nom = String(body.nom || "").trim();
  const telephone = String(body.telephone || "").trim();
  const ville = String(body.ville || "").trim();
  const pays = codePays(body.pays);
  const quantite = Math.floor(Number(body.quantite) || 1);
  const shopSlug = String(body.shop || "").trim().toLowerCase();
  const produitSlug = String(body.produit || "").trim().toLowerCase();

  if (nom.length < 2 || nom.length > 100) return NextResponse.json({ error: "Écris ton nom." }, { status: 400 });
  const chiffres = telephone.replace(/\D/g, "");
  if (!/^[+0-9 ()-]{7,20}$/.test(telephone) || chiffres.length < 7 || chiffres.length > 15)
    return NextResponse.json({ error: "Numéro de téléphone invalide." }, { status: 400 });
  if (ville.length < 2 || ville.length > 100) return NextResponse.json({ error: "Écris ton adresse." }, { status: 400 });
  if (quantite < 1 || quantite > 10) return NextResponse.json({ error: "Quantité invalide (1 à 10)." }, { status: 400 });

  const apercu = await estApercu(req);
  const charge = await chargerBoutique(shopSlug, apercu);
  if (!charge) return NextResponse.json({ error: "Boutique introuvable." }, { status: 404 });
  const cible = await trouverProduit(charge.liens, produitSlug, apercu);
  if (!cible) return NextResponse.json({ error: "Produit introuvable." }, { status: 404 });

  const disponibles = await chargerPays(cible.product_id);
  const choix = disponibles.find((p) => p.code === pays);
  if (!choix) return NextResponse.json({ error: "Ce produit n'est pas vendu dans ce pays." }, { status: 400 });
  if (choix.out) return NextResponse.json({ error: "Désolé, ce produit est en rupture de stock dans ce pays." }, { status: 400 });

  // Le total est toujours calculé ici, jamais envoyé par le navigateur
  const unitaire = choix.sale_price || choix.price;
  const offresMarche = (cible.offers || []).filter((o: any) => Number(o?.totals?.[choix.market_id]) > 0);
  let total: number;
  if (quantite === 1) {
    total = unitaire;
  } else if (offresMarche.length > 0) {
    const offre = offresMarche.find((o: any) => Number(o.qty) === quantite);
    if (!offre) return NextResponse.json({ error: "Cette quantité n'est pas proposée pour ce produit." }, { status: 400 });
    total = Number(offre.totals[choix.market_id]);
  } else {
    total = unitaire * quantite;
  }

  const d = new Date();
  const tracking = `TRK-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-${Math.floor(1000 + Math.random() * 9000)}`;

  const { data: lead, error } = await supabaseAdmin
    .from("Leads")
    .insert([{
      tracking_number: tracking,
      nom_client: nom,
      telephone,
      produit: cible.name,
      quantite,
      prix_unitaire: Math.round((total / quantite) * 100) / 100,
      prix_total: total,
      prix: total,
      ville,
      marche: pays,
      source: charge.shop.name,
      statut: "Nouveau",
      m_b: "Boutique",
      source_creation: "boutique",
    }])
    .select("id")
    .single();
  if (error || !lead)
    return NextResponse.json({ error: "Commande impossible pour le moment. Réessaie." }, { status: 500 });

  try { await affecterAuCrc(lead.id, pays); } catch { /* le lead reste non affecté */ }

  return NextResponse.json({ ok: true, tracking });
}