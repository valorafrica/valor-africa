import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { requireManager } from "../../../../lib/require-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/photos/`;

export async function GET(req: NextRequest) {
  const auth = await requireManager(req);
  if (auth.denied) return auth.denied;
  const { data, error } = await supabaseAdmin.from("ec_shops").select("id, logo_url, banner_url");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const logos: Record<string, string> = {};
  const banners: Record<string, string> = {};
  for (const s of data || []) {
    logos[s.id] = s.logo_url || "";
    banners[s.id] = s.banner_url || "";
  }
  return NextResponse.json({ logos, banners });
}

export async function POST(req: NextRequest) {
  const auth = await requireManager(req);
  if (auth.denied) return auth.denied;

  let body: any;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const shopId = String(body.shop_id || "");
  const kind = body.kind === "banner" ? "banner" : "logo";
  const url = String(body.url ?? body.logo_url ?? "").trim();
  if (url !== "" && !url.startsWith(BASE))
    return NextResponse.json({ error: "Adresse d'image non autorisée." }, { status: 400 });

  const { data: shop } = await supabaseAdmin.from("ec_shops").select("id").eq("id", shopId).maybeSingle();
  if (!shop) return NextResponse.json({ error: "Boutique introuvable." }, { status: 400 });

  const colonne = kind === "banner" ? "banner_url" : "logo_url";
  const { error } = await supabaseAdmin.from("ec_shops").update({ [colonne]: url || null }).eq("id", shopId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await supabaseAdmin.from("ec_audit_log").insert([{
    user_email: auth.manager.email, action: `update_shop_${kind}`, table_name: "ec_shops",
    record_id: shopId, details: { [colonne]: url || null },
  }]);
  return NextResponse.json({ ok: true });
}