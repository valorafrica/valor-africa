"use client";
import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { supabase } from "../../../lib/supabase";

const THEME_DEFAUT = {
  announcement_bg: "#FFFFFF",
  announcement_text: "#111827",
  header_bg: "#FFFFFF",
  header_text: "#111827",
  accent: "#DC2626",
  footer_bg: "#FFFFFF",
  footer_text: "#111827",
  page_bg: "#FFFFFF",
};

const devise = (c: string) => (c === "XAF" || c === "XOF" ? "FCFA" : c);
const format = (n: number) => Number(n).toLocaleString("fr-FR");

const IconeRecherche = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);
const IconeCompte = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
  </svg>
);
const IconePanier = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 7h12l1 14H5L6 7z" /><path d="M9 7V6a3 3 0 0 1 6 0v1" />
  </svg>
);

export default function Accueil() {
  const params = useParams();
  const shopSlug = String(params?.shop || "");
  const [data, setData] = useState<any>(null);
  const [erreur, setErreur] = useState("");
  const [rechercheOuverte, setRechercheOuverte] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    if (!shopSlug) return;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = session ? { Authorization: `Bearer ${session.access_token}` } : {};
      const res = await fetch(`/api/public/accueil?shop=${encodeURIComponent(shopSlug)}`, { headers });
      const r = await res.json();
      if (!res.ok) setErreur(r.error || "Boutique introuvable.");
      else setData(r);
    })();
  }, [shopSlug]);

  const afficherInfo = (texte: string) => {
    setInfo(texte);
    setTimeout(() => setInfo(""), 2500);
  };

  if (erreur) return <div style={{ padding: 60, textAlign: "center", fontFamily: "sans-serif", color: "#6B7280" }}>{erreur}</div>;
  if (!data) return <div style={{ padding: 60, textAlign: "center", fontFamily: "sans-serif", color: "#9CA3AF" }}>Chargement…</div>;

  const shop = data.shop;
  const T: any = { ...THEME_DEFAUT, ...(shop.theme || {}) };
  const f = shop.footer || {};
  const accueil = `/boutique/${shop.slug}`;
  const texteBande = (shop.announcement || "").trim();
  const lien: any = { color: T.header_text, textDecoration: "none", fontSize: 16 };
  const lienPied: any = { color: T.footer_text, textDecoration: "none", fontSize: 16 };
  const groupe = Array.from({ length: 6 });
  const bouton: any = { background: "none", border: "none", cursor: "pointer", color: T.header_text, padding: 6, display: "flex", alignItems: "center" };

  const termes = recherche.trim().toLowerCase();
  const produits = termes
    ? data.products.filter((p: any) => String(p.name || "").toLowerCase().includes(termes))
    : data.products;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: T.page_bg, fontFamily: "system-ui, sans-serif", color: "#111827" }}>
      <style>{`
        @keyframes defil-annonce { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        .defil-piste { display: flex; width: max-content; animation: defil-annonce 30s linear infinite; }
        @media (prefers-reduced-motion: reduce) { .defil-piste { animation: none; } }
        .ac-entete { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; }
        .ac-grille { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
        .ac-carte:hover img { transform: scale(1.03); }
        @media (max-width: 760px) {
          .ac-entete { grid-template-columns: 1fr auto; }
          .ac-nav { display: none !important; }
        }
        @media (min-width: 900px) {
          .ac-grille { grid-template-columns: repeat(4, 1fr); gap: 20px; }
        }
      `}</style>

      {data.apercu && (
        <div style={{ background: "#FEF3C7", color: "#92400E", padding: "8px 16px", fontSize: 13, textAlign: "center", fontWeight: 600 }}>
          Aperçu manager : tu vois aussi les brouillons{!data.shop_active ? " et la boutique inactive" : ""}. Les clients ne les voient pas.
        </div>
      )}

      {texteBande && (
        <div style={{ background: T.announcement_bg, color: T.announcement_text, overflow: "hidden", whiteSpace: "nowrap", padding: "11px 0", borderBottom: `2px solid ${T.accent}` }}>
          <div className="defil-piste">
            {[0, 1].map(k => (
              <div key={k} style={{ display: "flex" }}>
                {groupe.map((_, i) => (
                  <span key={i} style={{ padding: "0 36px", fontSize: 14, fontWeight: 700, letterSpacing: 1.2 }}>{texteBande}</span>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <header style={{ background: T.header_bg, padding: "14px 32px", position: "sticky", top: 0, zIndex: 20 }}>
        <div className="ac-entete" style={{ maxWidth: 1300, margin: "0 auto" }}>
          <a href={accueil} style={{ textDecoration: "none", display: "flex", alignItems: "center" }}>
            {shop.logo_url
              ? <img src={shop.logo_url} alt={shop.name} style={{ height: 64, width: "auto", display: "block" }} />
              : <span style={{ fontSize: 24, fontWeight: 800, color: T.header_text }}>{shop.name}</span>}
          </a>
          <nav className="ac-nav" style={{ display: "flex", gap: 28, flexWrap: "wrap", justifyContent: "center" }}>
            <a href={accueil} style={lien}>Accueil</a>
            <a href="#produits" style={lien}>Catalogue</a>
            <a href="#contact" style={lien}>Contact</a>
          </nav>
          <div style={{ display: "flex", gap: 14, justifySelf: "end", alignItems: "center" }}>
            <button type="button" aria-label="Rechercher" onClick={() => setRechercheOuverte(o => !o)} style={bouton}><IconeRecherche /></button>
            <button type="button" aria-label="Mon compte" onClick={() => afficherInfo("Compte client : bientôt disponible.")} style={bouton}><IconeCompte /></button>
            <button type="button" aria-label="Panier" onClick={() => afficherInfo("Panier : bientôt disponible.")} style={bouton}><IconePanier /></button>
          </div>
        </div>

        {rechercheOuverte && (
          <div style={{ maxWidth: 1300, margin: "12px auto 0" }}>
            <input
              autoFocus
              value={recherche}
              onChange={e => setRecherche(e.target.value)}
              placeholder="Rechercher un produit…"
              style={{ width: "100%", padding: "12px 18px", borderRadius: 999, border: "1.5px solid #D1D5DB", fontSize: 16, boxSizing: "border-box", outline: "none", color: "#111827", background: "white" }}
            />
          </div>
        )}
      </header>

      {info && (
        <div style={{ position: "fixed", left: "50%", bottom: 28, transform: "translateX(-50%)", background: "#111827", color: "white", padding: "12px 22px", borderRadius: 999, fontSize: 14, fontWeight: 600, zIndex: 100, boxShadow: "0 4px 16px rgba(0,0,0,0.25)" }}>
          {info}
        </div>
      )}

      {/* Bannière : affichée en entier, sans être coupée */}
      {shop.banner_url ? (
        <a href="#produits" style={{ display: "block", width: "100%", lineHeight: 0 }}>
          <img src={shop.banner_url} alt={shop.name} style={{ width: "100%", height: "auto", display: "block" }} />
        </a>
      ) : (
        <div style={{ background: `linear-gradient(135deg, ${T.header_bg}, ${T.accent})`, padding: "70px 20px", textAlign: "center" }}>
          <div style={{ fontSize: 36, fontWeight: 800, color: "white", marginBottom: 22 }}>{shop.name}</div>
          <a href="#produits" style={{ display: "inline-block", padding: "14px 30px", border: "1.5px solid white", background: "rgba(0,0,0,0.25)", color: "white", borderRadius: 14, textDecoration: "none", fontSize: 17, fontWeight: 600 }}>
            Tous nos produits
          </a>
        </div>
      )}

      {/* Produits */}
      <main id="produits" style={{ flex: 1, width: "100%", maxWidth: 1300, margin: "0 auto", padding: "28px 32px 56px", boxSizing: "border-box", scrollMarginTop: 90 }}>
        <h2 style={{ margin: "0 0 20px", fontSize: 30, fontWeight: 800, color: "#111827" }}>Produits</h2>

        {produits.length === 0 ? (
          <div style={{ textAlign: "center", padding: 60, color: "#9CA3AF" }}>
            {termes ? "Aucun produit ne correspond à ta recherche." : "Aucun produit pour le moment."}
          </div>
        ) : (
          <div className="ac-grille">
            {produits.map((p: any) => (
              <a key={p.slug} className="ac-carte" href={`/boutique/${shop.slug}/${p.slug}`} style={{ textDecoration: "none", color: "inherit", display: "block" }}>
                <div style={{ position: "relative", aspectRatio: "1 / 1", background: "#F3F4F6", overflow: "hidden", borderRadius: 4 }}>
                  {p.photo
                    ? <img src={p.photo} alt={p.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", transition: "transform 0.3s" }} />
                    : <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 48 }}>📦</div>}
                  {p.sale_price && (
                    <span style={{ position: "absolute", top: 10, right: 10, background: "white", color: "#111827", fontSize: 13, padding: "5px 14px", borderRadius: 999, boxShadow: "0 1px 3px rgba(0,0,0,0.15)" }}>
                      Promotion
                    </span>
                  )}
                </div>
                <div style={{ marginTop: 12, fontSize: 16, lineHeight: 1.4, color: "#111827" }}>{p.name}</div>
                {p.price !== null && (
                  <div style={{ marginTop: 4, fontSize: 15, fontWeight: 500, color: T.accent }}>
                    {format(p.sale_price || p.price)} {devise(p.currency)}
                    {p.sale_price && (
                      <span style={{ marginLeft: 8, textDecoration: "line-through", opacity: 0.85 }}>{format(p.price)} {devise(p.currency)}</span>
                    )}
                  </div>
                )}
              </a>
            ))}
          </div>
        )}
      </main>

      {/* Bas de page */}
      <footer id="contact" style={{ background: T.footer_bg, color: T.footer_text }}>
        <div style={{ maxWidth: 1300, margin: "0 auto", padding: "44px 32px 28px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 32 }}>
          <div>
            <h3 style={{ margin: "0 0 18px", fontSize: 28, fontWeight: 800 }}>Menu principal</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <a href={accueil} style={lienPied}>Accueil</a>
              <a href="#produits" style={lienPied}>Catalogue</a>
              <a href="#contact" style={lienPied}>Contact</a>
            </div>
          </div>
          {(f.email || f.phone || f.country) && (
            <div>
              <h3 style={{ margin: "0 0 18px", fontSize: 28, fontWeight: 800 }}>Nous contacter</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 14, fontSize: 16 }}>
                {f.phone && <span>📞 {f.phone}</span>}
                {f.email && <a href={`mailto:${f.email}`} style={lienPied}>✉️ {f.email}</a>}
                {f.country && <span>📍 {f.country}</span>}
              </div>
            </div>
          )}
        </div>
        <div style={{ maxWidth: 1300, margin: "0 auto", padding: "0 32px 28px", boxSizing: "border-box" }}>
          <div style={{ borderTop: `2px solid ${T.accent}`, paddingTop: 18, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, fontSize: 14, opacity: 0.9 }}>
            <span>© {new Date().getFullYear()} {shop.name}</span>
            <span>Conditions générales et politiques</span>
            {f.facebook
              ? <a href={f.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook"
                  style={{ width: 30, height: 30, borderRadius: "50%", background: T.accent, color: "white", display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none", fontWeight: 800, fontSize: 16 }}>f</a>
              : <span style={{ width: 30 }} />}
          </div>
        </div>
      </footer>
    </div>
  );
}