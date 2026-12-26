"use client";
import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { supabase } from "../../../../lib/supabase";
import FooterBoutique from "../../../components/FooterBoutique";
import HeaderBoutique from "../../../components/HeaderBoutique";

// Couleurs faciles à changer
const NAVY = "#14286B";
const BEIGE = "#F7F3EA";
const CTA = "#16A34A";
const CONTOUR = "#333333";

const devise = (c: string) => (c === "XAF" || c === "XOF" ? "FCFA" : c);

export default function LandingProduit() {
  const params = useParams();
  const shopSlug = String(params?.shop || "");
  const produitSlug = String(params?.produit || "");

  const [data, setData] = useState<any>(null);
  const [erreur, setErreur] = useState("");
  const [photoActive, setPhotoActive] = useState(0);
  const [pays, setPays] = useState("");
  const [quantite, setQuantite] = useState(1);
  const [nom, setNom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [adresse, setAdresse] = useState("");
  const [piege, setPiege] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreurCommande, setErreurCommande] = useState("");
  const [merci, setMerci] = useState("");

  const entetes = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (session) h.Authorization = `Bearer ${session.access_token}`;
    return h;
  };

  useEffect(() => {
    if (!shopSlug || !produitSlug) return;
    (async () => {
      const res = await fetch(
        `/api/public/boutique?shop=${encodeURIComponent(shopSlug)}&produit=${encodeURIComponent(produitSlug)}`,
        { headers: await entetes() }
      );
      const r = await res.json();
      if (!res.ok) setErreur(r.error || "Produit introuvable.");
      else {
        setData(r);
        const liste = r.product.countries || [];
        const deLaBoutique = liste.find((c: any) => c.code === r.shop.country_code && !c.out);
        const premierDispo = liste.find((c: any) => !c.out);
        setPays(deLaBoutique ? deLaBoutique.code : premierDispo ? premierDispo.code : liste[0]?.code || "");
      }
    })();
  }, [shopSlug, produitSlug]);

  const accueil = `/boutique/${shopSlug}`;
  const format = (n: number) => Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 });

  if (erreur) return (
    <div style={{ padding: 60, textAlign: "center", fontFamily: "sans-serif", color: "#6B7280" }}>
      {erreur}
      <div style={{ marginTop: 16 }}><a href={accueil} style={{ color: NAVY, fontWeight: 700 }}>← Retour à l’accueil</a></div>
    </div>
  );
  if (!data) return <div style={{ padding: 60, textAlign: "center", fontFamily: "sans-serif", color: "#9CA3AF" }}>Chargement…</div>;

  const p = data.product;
  const liste = p.countries || [];
  const choix = liste.find((c: any) => c.code === pays);
  const unitaire = choix ? (choix.sale_price || choix.price) : 0;
  const dev = choix ? devise(choix.currency) : "";

  // Hauteur maximale de la photo : presque tout l'écran (on garde de la place pour les miniatures s'il y en a)
  const hauteurPhoto = p.photos.length > 1 ? "calc(100vh - 150px)" : "calc(100vh - 48px)";

  // Photos / vidéos affichées juste après le formulaire (4 maximum)
  // 1) les blocs image ou vidéo du produit ; 2) sinon, les photos du produit à partir de la 2e
  const estVideo = (b: any) => b?.type === "video" || /\.(mp4|webm|mov)(\?.*)?$/i.test(b?.url || "");
  const blocsMedia = (p.blocks || []).filter((b: any) => (b.type === "image" || b.type === "video") && b.url);
  const blocsHaut = blocsMedia.slice(0, 4);
  const mediasHaut: { url: string; video: boolean }[] = blocsMedia.length > 0
    ? blocsHaut.map((b: any) => ({ url: b.url, video: estVideo(b) }))
    : p.photos.slice(1, 5).map((u: string) => ({ url: u, video: false }));
  const blocsBas = blocsMedia.length > 0
    ? (p.blocks || []).filter((b: any) => !blocsHaut.includes(b))
    : (p.blocks || []);

  // Offres du marché choisi : 1 pack au prix normal, plus les offres définies dans le CRM
  const unite = (p.unit_label || "").trim() || "unité";
  const nomQte = (n: number) => `${n} ${unite}${n > 1 ? "s" : ""}`;
  const offresPays = choix
    ? (p.offers || [])
        .filter((o: any) => Number(o?.totals?.[choix.market_id]) > 0)
        .map((o: any) => ({ qty: Number(o.qty), total: Number(o.totals[choix.market_id]) }))
    : [];
  const modeOffres = offresPays.length > 0;
  const options = [{ qty: 1, total: unitaire }, ...offresPays];
  const qtyEff = modeOffres && !options.some(o => o.qty === quantite) ? 1 : quantite;
  const totalCourant = modeOffres
    ? (options.find(o => o.qty === qtyEff)?.total ?? unitaire)
    : unitaire * qtyEff;

  const toutRupture = liste.length > 0 && liste.every((c: any) => c.out);
  const paysBoutique = liste.find((c: any) => c.code === data.shop.country_code);
  const paysBoutiqueEnRupture = !!paysBoutique && paysBoutique.out;
  const afficherListe = liste.length > 1 && !(paysBoutique && !paysBoutique.out);
  const peutCommander = !merci && liste.length > 0 && !toutRupture;

  const commander = async () => {
    setErreurCommande("");
    if (nom.trim().length < 2) { setErreurCommande("Écris ton nom."); return; }
    if (telephone.replace(/\D/g, "").length < 7) { setErreurCommande("Écris ton numéro de téléphone."); return; }
    if (adresse.trim().length < 2) { setErreurCommande("Écris ton adresse de livraison."); return; }
    setEnvoi(true);
    try {
      const res = await fetch("/api/public/boutique", {
        method: "POST",
        headers: await entetes(),
        body: JSON.stringify({ shop: shopSlug, produit: produitSlug, nom, telephone, ville: adresse, pays, quantite: qtyEff, website: piege }),
      });
      const r = await res.json();
      if (!res.ok) setErreurCommande(r.error || "Erreur. Réessaie.");
      else setMerci(r.tracking || "ok");
    } catch {
      setErreurCommande("Connexion impossible. Réessaie.");
    }
    setEnvoi(false);
  };

  const champ: any = {
    width: "100%", padding: "18px 26px", background: "white", border: `3px solid ${CONTOUR}`, borderRadius: 999,
    fontSize: 18, fontWeight: 700, boxSizing: "border-box", color: CONTOUR, outline: "none",
  };
  const etiquette: any = { fontSize: 14, color: "#6B7280", margin: "0 0 8px", textAlign: "center" };
  const rond: any = {
    width: 52, height: 52, borderRadius: "50%", background: "white", border: `3px solid ${CONTOUR}`, color: CONTOUR,
    fontSize: 28, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1, padding: 0,
  };

  return (
    <div style={{ minHeight: "100vh", background: BEIGE, fontFamily: "system-ui, sans-serif", color: "#111827", paddingBottom: peutCommander ? 70 : 0 }}>
      <style>{`
        .lp-grid { display: grid; grid-template-columns: 1fr; gap: 24px; }
        .lp-sticky { display: block; }
        @media (min-width: 860px) {
          .lp-grid { grid-template-columns: 1.3fr 1fr; align-items: start; gap: 40px; }
          .lp-sticky { display: none; }
          .lp-photo { position: sticky; top: 24px; align-self: start; }
        }
        .lp-champ::placeholder { color: #666; font-weight: 700; opacity: 1; }
      `}</style>

      {data.apercu && (
        <div style={{ background: "#FEF3C7", color: "#92400E", padding: "8px 16px", fontSize: 13, textAlign: "center", fontWeight: 600 }}>
          Aperçu manager : une commande passée ici crée un vrai lead dans ton CRM.
        </div>
      )}

      <HeaderBoutique shop={data.shop} />

      <main style={{ maxWidth: 1500, margin: "0 auto", padding: "24px 24px" }}>
        <div className="lp-grid">
          <div className="lp-photo">
            <div style={{ background: "white", borderRadius: 16, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {p.photos.length > 0
                ? <img src={p.photos[photoActive] || p.photos[0]} alt={p.name}
                    style={{ display: "block", width: "100%", height: "auto", maxHeight: hauteurPhoto, objectFit: "contain" }} />
                : <span style={{ fontSize: 64, padding: 60 }}>📦</span>}
            </div>
            {p.photos.length > 1 && (
              <div style={{ display: "flex", gap: 8, marginTop: 10, overflowX: "auto" }}>
                {p.photos.map((u: string, i: number) => (
                  <img key={i} src={u} alt="" onClick={() => setPhotoActive(i)}
                    style={{ width: 66, height: 66, objectFit: "cover", borderRadius: 8, cursor: "pointer", background: "white", border: i === photoActive ? `2px solid ${NAVY}` : "2px solid transparent" }} />
                ))}
              </div>
            )}
          </div>

          <div id="commande">
            <h1 style={{ margin: "0 0 10px", fontSize: 26, fontWeight: 800, color: NAVY, lineHeight: 1.2 }}>{p.name}</h1>

            {p.description && (
              <div style={{ fontSize: 15, lineHeight: 1.6, color: "#374151", whiteSpace: "pre-line", marginBottom: 16 }}>{p.description}</div>
            )}

            {merci ? (
              <div style={{ background: "white", border: `2px solid ${CTA}`, borderRadius: 20, padding: 28, textAlign: "center" }}>
                <div style={{ fontSize: 44 }}>✅</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: NAVY, margin: "8px 0" }}>Merci, ta commande est enregistrée !</div>
                <div style={{ fontSize: 15, color: "#374151" }}>Notre équipe va t’appeler très vite pour la confirmer. Garde ton téléphone près de toi.</div>
                {merci !== "ok" && <div style={{ fontSize: 12, color: "#6B7280", marginTop: 12 }}>Numéro de suivi : {merci}</div>}
              </div>
            ) : liste.length === 0 ? (
              <div style={{ background: "white", borderRadius: 14, padding: 18, color: "#6B7280" }}>Ce produit n’est pas encore disponible à la commande.</div>
            ) : toutRupture ? (
              <div style={{ background: "white", border: "2px solid #EF4444", borderRadius: 20, padding: 28, textAlign: "center" }}>
                <div style={{ fontSize: 44 }}>😔</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: "#B91C1C", margin: "8px 0" }}>Rupture de stock</div>
                <div style={{ fontSize: 15, color: "#374151" }}>Ce produit n’est plus disponible pour le moment. Reviens bientôt ou découvre nos autres produits.</div>
                <a href={accueil} style={{ display: "inline-block", marginTop: 16, color: NAVY, fontWeight: 700 }}>← Retour à l’accueil</a>
              </div>
            ) : (
              <div style={{ background: "white", borderRadius: 20, padding: "26px 22px 22px", boxShadow: "0 1px 6px rgba(0,0,0,0.08)" }}>
                <div style={{ textAlign: "center", fontSize: 24, fontWeight: 800, color: NAVY, marginBottom: 18 }}>Prêt à commander ?</div>

                <div style={{ background: BEIGE, borderRadius: 14, padding: "22px 12px", textAlign: "center", marginBottom: 22 }}>
                  <span style={{ fontSize: 36, fontWeight: 800, color: NAVY }}>{format(unitaire)} {dev}</span>
                  {choix?.sale_price && (
                    <span style={{ fontSize: 18, fontWeight: 700, color: "#9CA3AF", textDecoration: "line-through", marginLeft: 12 }}>
                      {format(choix.price)} {dev}
                    </span>
                  )}
                  {modeOffres && <div style={{ fontSize: 13, color: "#6B7280", marginTop: 6 }}>pour 1 {unite}</div>}
                </div>

                {afficherListe && (
                  <div style={{ marginBottom: 16 }}>
                    <div style={etiquette}>Pays de livraison</div>
                    <select value={pays} onChange={e => setPays(e.target.value)} style={champ}>
                      {liste.map((c: any) => (
                        <option key={c.code} value={c.code} disabled={c.out} style={{ color: c.out ? "#9CA3AF" : "#111827" }}>
                          {c.name}{c.out ? " — rupture de stock" : ""}
                        </option>
                      ))}
                    </select>
                    {paysBoutiqueEnRupture && (
                      <div style={{ fontSize: 13, color: "#B91C1C", marginTop: 6, textAlign: "center", fontWeight: 600 }}>
                        Rupture de stock dans {paysBoutique.name}. Choisis un autre pays.
                      </div>
                    )}
                  </div>
                )}

                <input className="lp-champ" value={nom} onChange={e => setNom(e.target.value)} placeholder="Nom complet" maxLength={100} style={{ ...champ, marginBottom: 16 }} />
                <input className="lp-champ" value={telephone} onChange={e => setTelephone(e.target.value)} placeholder="Téléphone" type="tel" maxLength={20} style={{ ...champ, marginBottom: 16 }} />
                <input className="lp-champ" value={adresse} onChange={e => setAdresse(e.target.value)} placeholder="Adresse de livraison" maxLength={100} style={{ ...champ, marginBottom: 20 }} />
                <input value={piege} onChange={e => setPiege(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true"
                  style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }} />

                <div style={etiquette}>{modeOffres ? "Choisis ton offre" : "Quantité"}</div>

                {modeOffres ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>
                    {options.map(o => {
                      const choisie = o.qty === qtyEff;
                      const eco = unitaire * o.qty - o.total;
                      return (
                        <button key={o.qty} type="button" onClick={() => setQuantite(o.qty)}
                          style={{
                            display: "flex", alignItems: "center", gap: 12, textAlign: "left", cursor: "pointer",
                            padding: "14px 18px", borderRadius: 16, background: choisie ? "#F0FDF4" : "white",
                            border: `3px solid ${choisie ? CTA : CONTOUR}`,
                          }}>
                          <span style={{ width: 22, height: 22, borderRadius: "50%", border: `3px solid ${choisie ? CTA : CONTOUR}`, background: choisie ? CTA : "white", flexShrink: 0 }} />
                          <span style={{ flex: 1 }}>
                            <span style={{ display: "block", fontSize: 17, fontWeight: 800, color: CONTOUR }}>{nomQte(o.qty)}</span>
                            {eco > 0 && <span style={{ display: "block", fontSize: 13, fontWeight: 700, color: CTA }}>Économise {format(eco)} {dev}</span>}
                          </span>
                          <span style={{ fontSize: 18, fontWeight: 800, color: NAVY }}>{format(o.total)} {dev}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 22, marginBottom: 20 }}>
                    <button type="button" aria-label="Moins" onClick={() => setQuantite(q => Math.max(1, q - 1))} style={{ ...rond, opacity: qtyEff <= 1 ? 0.4 : 1 }}>−</button>
                    <span style={{ fontSize: 22, fontWeight: 800, color: NAVY, minWidth: 90, textAlign: "center" }}>{nomQte(qtyEff)}</span>
                    <button type="button" aria-label="Plus" onClick={() => setQuantite(q => Math.min(10, q + 1))} style={{ ...rond, opacity: qtyEff >= 10 ? 0.4 : 1 }}>+</button>
                  </div>
                )}

                <div style={{ borderTop: "1px dashed #9CA3AF", paddingTop: 16, marginBottom: 18, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 15, color: "#374151" }}>Total à payer à la livraison</span>
                  <span style={{ fontSize: 22, fontWeight: 800, color: NAVY }}>{format(totalCourant)} {dev}</span>
                </div>

                {erreurCommande && (
                  <div style={{ background: "#FEF2F2", color: "#B91C1C", borderRadius: 10, padding: "11px 14px", fontSize: 14, fontWeight: 600, marginBottom: 14 }}>
                    {erreurCommande}
                  </div>
                )}

                <button onClick={commander} disabled={envoi}
                  style={{ width: "100%", padding: "20px 16px", background: envoi ? "#9CA3AF" : CTA, color: "white", border: "none", borderRadius: 14, fontWeight: 900, fontSize: 19, letterSpacing: 0.3, cursor: envoi ? "not-allowed" : "pointer", textTransform: "uppercase" }}>
                  {envoi ? "Envoi..." : "Je commande maintenant"}
                </button>
              </div>
            )}

            {mediasHaut.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 20 }}>
                {mediasHaut.map((m, i) =>
                  m.video ? (
                    <video key={i} src={m.url} autoPlay muted loop playsInline controls
                      style={{ width: "100%", borderRadius: 14, display: "block", background: "#000" }} />
                  ) : (
                    <img key={i} src={m.url} alt="" style={{ width: "100%", borderRadius: 14, display: "block", background: "white" }} />
                  )
                )}
              </div>
            )}
          </div>
        </div>

        <div style={{ maxWidth: 720, margin: "32px auto 0" }}>
          {blocsBas.map((b: any, i: number) => {
            if (b.type === "image") {
              return <img key={i} src={b.url} alt="" style={{ width: "100%", borderRadius: 14, margin: "8px 0 24px", display: "block" }} />;
            }
            if (b.type === "video") {
              return <video key={i} src={b.url} autoPlay muted loop playsInline controls style={{ width: "100%", borderRadius: 14, margin: "8px 0 24px", display: "block", background: "#000" }} />;
            }
            if (b.type === "avis") {
              return (
                <div key={i} style={{ margin: "8px 0 28px" }}>
                  <h2 style={{ fontSize: 20, fontWeight: 800, color: NAVY, margin: "0 0 12px" }}>🌟 Avis clients</h2>
                  {b.items.map((a: any, k: number) => (
                    <div key={k} style={{ background: "white", borderRadius: 12, padding: "12px 16px", marginBottom: 10 }}>
                      <div style={{ color: "#F59E0B", fontSize: 14 }}>{"★".repeat(a.note)}{"☆".repeat(5 - a.note)}</div>
                      <div style={{ fontSize: 14, margin: "4px 0", color: "#374151" }}>{a.texte}</div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "#6B7280" }}>{a.nom}</div>
                    </div>
                  ))}
                </div>
              );
            }
            return (
              <div key={i} style={{ margin: "8px 0 28px" }}>
                {b.title && <h2 style={{ fontSize: 20, fontWeight: 800, color: NAVY, margin: "0 0 10px" }}>{b.title}</h2>}
                {b.text && <p style={{ fontSize: 15, lineHeight: 1.6, color: "#374151", whiteSpace: "pre-line", margin: "0 0 8px" }}>{b.text}</p>}
                {b.items.length > 0 && (
                  <ul style={{ margin: 0, paddingLeft: 20, fontSize: 15, lineHeight: 1.8, color: "#374151" }}>
                    {b.items.map((x: string, k: number) => <li key={k}>{x}</li>)}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        {data.others.length > 0 && (
          <div style={{ marginTop: 36 }}>
            <h2 style={{ fontSize: 20, fontWeight: 800, color: NAVY, margin: "0 0 14px" }}>Jetez un œil à notre sélection</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 14 }}>
              {data.others.map((o: any) => (
                <a key={o.slug} href={`/boutique/${shopSlug}/${o.slug}`}
                  style={{ background: "white", borderRadius: 12, overflow: "hidden", textDecoration: "none", color: "inherit", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
                  <div style={{ aspectRatio: "1 / 1", background: "#F3F4F6", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {o.photo ? <img src={o.photo} alt={o.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ fontSize: 36 }}>📦</span>}
                  </div>
                  <div style={{ padding: "8px 10px", fontSize: 13, fontWeight: 600 }}>{o.name}</div>
                </a>
              ))}
            </div>
          </div>
        )}
      </main>

      <FooterBoutique shop={data.shop} />

      {peutCommander && (
        <div className="lp-sticky" style={{ position: "fixed", left: 0, right: 0, bottom: 0, padding: "10px 14px", background: "white", borderTop: "1px solid #E5E7EB", zIndex: 50 }}>
          <button onClick={() => document.getElementById("commande")?.scrollIntoView({ behavior: "smooth" })}
            style={{ width: "100%", padding: 14, background: CTA, color: "white", border: "none", borderRadius: 12, fontWeight: 900, fontSize: 16, cursor: "pointer", textTransform: "uppercase" }}>
            Je commande maintenant
          </button>
        </div>
      )}
    </div>
  );
}