"use client";

// Couleurs faciles à changer
const BANDE_FOND = "#FFFFFF";     // fond de la bande qui défile
const BANDE_TEXTE = "#111827";    // texte de la bande
const BANDE_TRAIT = "#F0902F";    // trait sous la bande
const FOND = "#0A0A0A";           // fond de l'en-tête (noir, pour le logo actuel à fond noir)
const TEXTE = "#FFFFFF";          // texte des liens

type Props = { shop: { name: string; slug: string; logo_url?: string; announcement?: string; footer?: any } };

export default function HeaderBoutique({ shop }: Props) {
  const accueil = `/boutique/${shop.slug}`;
  const f = shop.footer || {};
  const texte = (shop.announcement || "").trim();
  const lien: any = { color: TEXTE, textDecoration: "none", fontSize: 14, fontWeight: 500, letterSpacing: 0.3 };
  const groupe = Array.from({ length: 6 });

  return (
    <div style={{ fontFamily: "system-ui, sans-serif" }}>
      <style>{`
        @keyframes defil-annonce { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        .defil-piste { display: flex; width: max-content; animation: defil-annonce 30s linear infinite; }
        @media (prefers-reduced-motion: reduce) { .defil-piste { animation: none; } }
      `}</style>

      {texte && (
        <div style={{ background: BANDE_FOND, color: BANDE_TEXTE, overflow: "hidden", whiteSpace: "nowrap", padding: "11px 0", borderBottom: `2px solid ${BANDE_TRAIT}` }}>
          <div className="defil-piste">
            {[0, 1].map(k => (
              <div key={k} style={{ display: "flex" }}>
                {groupe.map((_, i) => (
                  <span key={i} style={{ padding: "0 36px", fontSize: 14, fontWeight: 700, letterSpacing: 1.2 }}>{texte}</span>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <header style={{ background: FOND, padding: "14px 20px 12px", position: "sticky", top: 0, zIndex: 20 }}>
        <div style={{ display: "flex", justifyContent: "center" }}>
          <a href={accueil} style={{ textDecoration: "none", display: "flex", alignItems: "center" }}>
            {shop.logo_url
              ? <img src={shop.logo_url} alt={shop.name} style={{ height: 52, width: "auto", display: "block" }} />
              : <span style={{ fontSize: 24, fontWeight: 800, color: TEXTE }}>{shop.name}</span>}
          </a>
        </div>
        <nav style={{ display: "flex", justifyContent: "center", gap: 28, marginTop: 10, flexWrap: "wrap" }}>
          <a href={accueil} style={lien}>Accueil</a>
          <a href={`${accueil}#produits`} style={lien}>Nos produits</a>
          {f.email && <a href={`mailto:${f.email}`} style={lien}>Contactez-nous</a>}
        </nav>
      </header>
    </div>
  );
}