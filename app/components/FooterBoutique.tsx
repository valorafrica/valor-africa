"use client";

type Props = { shop: { name: string; slug: string; logo_url?: string; footer?: any } };

export default function FooterBoutique({ shop }: Props) {
  const f = shop.footer || {};
  const accueil = `/boutique/${shop.slug}`;
  const lien: any = { color: "#D1D5DB", textDecoration: "none", fontSize: 15 };
  const titre: any = { fontSize: 18, fontWeight: 700, margin: "0 0 16px", color: "white" };

  return (
    <footer style={{ background: "#000", color: "white", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ background: "#0B0B0B", padding: "22px 16px", textAlign: "center", fontSize: 14, color: "#D1D5DB" }}>
        Une question ? WhatsApp <span style={{ color: "#22C55E", fontWeight: 700, textDecoration: "underline" }}>bientôt disponible</span>
        {f.email && <> · {f.email}</>}
      </div>

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "40px 20px 32px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 32 }}>
        <div>
          {shop.logo_url
            ? <img src={shop.logo_url} alt={shop.name} style={{ height: 90, width: "auto", display: "block", marginBottom: 14 }} />
            : <div style={{ fontSize: 24, fontWeight: 800, marginBottom: 14 }}>{shop.name}</div>}
          {f.description && <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: "#D1D5DB" }}>{f.description}</p>}
        </div>

        <div>
          <h3 style={titre}>Liens rapides</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <a href={accueil} style={lien}>Accueil</a>
            <a href={`${accueil}#produits`} style={lien}>Boutique</a>
            {f.email && <a href={`mailto:${f.email}`} style={lien}>Contact</a>}
          </div>
        </div>

        <div>
          <h3 style={titre}>Nous contacter</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 14, fontSize: 15, color: "#D1D5DB" }}>
            <span>📞 {f.phone || "à venir"}</span>
            {f.email && <span>✉️ {f.email}</span>}
            {f.country && <span>📍 {f.country}</span>}
          </div>
        </div>
      </div>

      <div style={{ borderTop: "1px solid #262626", padding: "20px 16px", textAlign: "center", fontSize: 14, color: "#9CA3AF" }}>
        © {new Date().getFullYear()} {shop.name} — Tous droits réservés
      </div>
    </footer>
  );
}