import { NextRequest, NextResponse } from "next/server";

// Domaines de la boutique -> slug de la boutique dans le CRM
const BOUTIQUES: Record<string, string> = {
  "solamundo.com": "solamundo",
  "www.solamundo.com": "solamundo",
};

export function middleware(req: NextRequest) {
  const host = (req.headers.get("host") || "").toLowerCase().split(":")[0];
  const slug = BOUTIQUES[host];

  // CRM (valor-africa.vercel.app) et localhost : rien ne change
  if (!slug) return NextResponse.next();

  const { pathname } = req.nextUrl;
  const url = req.nextUrl.clone();

  // 1. Autorisé tel quel : l'API publique et les pages de cette boutique
  if (
    pathname.startsWith("/api/public/") ||
    pathname === `/boutique/${slug}` ||
    pathname.startsWith(`/boutique/${slug}/`)
  ) {
    return NextResponse.next();
  }

  // 2. Accueil : solamundo.com
  if (pathname === "/") {
    url.pathname = `/boutique/${slug}`;
    return NextResponse.rewrite(url);
  }

  // 3. Page produit : solamundo.com/nom-du-produit
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 1) {
    url.pathname = `/boutique/${slug}/${parts[0]}`;
    return NextResponse.rewrite(url);
  }

  // 4. Tout le reste (pages du CRM, autres API) : accueil de la boutique
  url.pathname = `/boutique/${slug}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};