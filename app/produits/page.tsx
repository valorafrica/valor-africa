"use client";
import { useState, useEffect } from "react";
import { supabase } from "../../lib/supabase";
import Sidebar from "../components/Sidebar";
import withAuth from "../components/withAuth";
import ZonePhoto, { urlDe } from "../components/ZonePhoto";
import ZoneMedias, { type Media } from "../components/ZoneMedias";
import EditeurOffres, { versOffresApi, depuisOffresApi, type OffreEdit } from "../components/EditeurOffres";

function Produits() {
  const [shops, setShops] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [logos, setLogos] = useState<Record<string, string>>({});
  const [banners, setBanners] = useState<Record<string, string>>({});
  const [shopId, setShopId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("draft");
  const [photoPath, setPhotoPath] = useState("");
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [unitLabel, setUnitLabel] = useState("");
  const [offers, setOffers] = useState<OffreEdit[]>([]);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editOffers, setEditOffers] = useState<OffreEdit[]>([]);
  const [mediaKey, setMediaKey] = useState<string | null>(null);
  const [mediaListe, setMediaListe] = useState<Media[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");

  const token = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token || "";
  };

  const charger = async () => {
    const t = await token();
    if (!t) { setErreur("Session expirée. Reconnecte-toi."); return; }
    const res = await fetch("/api/manager/products", { headers: { Authorization: `Bearer ${t}` } });
    const r = await res.json();
    if (!res.ok) { setErreur(r.error || "Erreur de chargement"); return; }
    setShops(r.shops || []);
    setProducts(r.products || []);
    if (!shopId && r.shops?.length) setShopId(r.shops[0].id);
    try {
      const rl = await fetch("/api/manager/shop-logo", { headers: { Authorization: `Bearer ${t}` } });
      if (rl.ok) {
        const j = await rl.json();
        setLogos(j.logos || {});
        setBanners(j.banners || {});
      }
    } catch { /* images facultatives */ }
  };

  useEffect(() => { charger(); }, []);

  const boutique = shops.find(s => s.id === shopId);
  const cle = (p: any) => p.shop_id + p.product_id;

  const creer = async () => {
    setMessage(""); setErreur("");
    if (!shopId) { setErreur("Choisis une boutique."); return; }
    if (name.trim().length < 2) { setErreur("Écris le nom du produit."); return; }
    setLoading(true);
    try {
      const t = await token();
      const res = await fetch("/api/manager/products", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
        body: JSON.stringify({
          shop_id: shopId, name, description, status, photo_path: photoPath,
          unit_label: unitLabel, offers: versOffresApi(offers),
          prices: Object.entries(prices).filter(([, v]) => v).map(([market_id, v]) => ({ market_id, price: Number(v) })),
        }),
      });
      const r = await res.json();
      if (!res.ok) setErreur(r.error || "Erreur inconnue");
      else {
        setMessage("✅ Produit créé.");
        setName(""); setDescription(""); setPhotoPath(""); setPrices({}); setStatus("draft");
        setUnitLabel(""); setOffers([]);
        await charger();
      }
    } catch (e: any) { setErreur(e.message); }
    setLoading(false);
  };

  const modifier = async (p: any, changes: any): Promise<boolean> => {
    setErreur(""); setMessage("");
    const t = await token();
    const res = await fetch("/api/manager/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
      body: JSON.stringify({ product_id: p.product_id, shop_id: p.shop_id, ...changes }),
    });
    const r = await res.json();
    if (!res.ok) setErreur(r.error || "Erreur inconnue");
    await charger();
    return res.ok;
  };

  const ouvrirEdition = (p: any) => {
    if (editKey === cle(p)) { setEditKey(null); return; }
    setEditKey(cle(p));
    setEditLabel(p.unit_label || "");
    setEditOffers(depuisOffresApi(p.offers));
  };

  const enregistrerEdition = async (p: any) => {
    const ok = await modifier(p, { unit_label: editLabel, offers: versOffresApi(editOffers) });
    if (ok) { setEditKey(null); setMessage("✅ Pack et offres enregistrés."); }
  };

  const ouvrirMedias = (p: any) => {
    if (mediaKey === cle(p)) { setMediaKey(null); return; }
    setMediaKey(cle(p));
    setMediaListe(p.medias || []);
  };

  const enregistrerMedias = async (p: any) => {
    const ok = await modifier(p, { medias: mediaListe });
    if (ok) { setMediaKey(null); setMessage("✅ Photos et vidéos enregistrées."); }
  };

  const sauverImage = async (kind: "logo" | "banner", url: string) => {
    setErreur(""); setMessage("");
    const t = await token();
    const res = await fetch("/api/manager/shop-logo", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
      body: JSON.stringify({ shop_id: shopId, kind, url }),
    });
    const r = await res.json();
    if (!res.ok) { setErreur(r.error || "Erreur inconnue"); return; }
    if (kind === "logo") setLogos(l => ({ ...l, [shopId]: url }));
    else setBanners(b => ({ ...b, [shopId]: url }));
    const nom = kind === "logo" ? "Logo" : "Bannière";
    setMessage(url ? `✅ ${nom} enregistré.` : `${nom} retiré.`);
  };

  const field: any = { width: "100%", padding: "10px 14px", border: "1.5px solid #E5E7EB", borderRadius: 8, fontSize: 14, boxSizing: "border-box", background: "white", color: "#111827" };
  const label: any = { fontSize: 13, fontWeight: 600, color: "#374151", display: "block", marginBottom: 6 };
  const carte: any = { background: "white", borderRadius: 16, padding: 24, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" };

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#F0F4F8" }}>
      <Sidebar role="manager" />
      <div style={{ marginLeft: 240, flex: 1, padding: 32 }}>
        <h1 style={{ margin: "0 0 4px", fontSize: 24, fontWeight: 800, color: "#1E3A5F" }}>Produits des boutiques</h1>
        <p style={{ margin: "0 0 24px", color: "#6B7280", fontSize: 14 }}>
          Ces produits alimentent le site client : accueil avec les photos, et une landing page par produit.
        </p>

        {message && <div style={{ background: "#ECFDF5", border: "1px solid #10B981", borderRadius: 8, padding: "12px 16px", marginBottom: 16, color: "#047857", fontWeight: 600 }}>{message}</div>}
        {erreur && <div style={{ background: "#FEF2F2", border: "1px solid #EF4444", borderRadius: 8, padding: "12px 16px", marginBottom: 16, color: "#B91C1C", fontWeight: 600 }}>{erreur}</div>}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, alignItems: "start" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={carte}>
              <h2 style={{ margin: "0 0 16px", fontSize: 16, color: "#1E3A5F" }}>🛍️ Produits ({products.length})</h2>
              {products.length === 0 && <div style={{ color: "#9CA3AF", padding: "24px 0" }}>Aucun produit pour l'instant.</div>}
              {products.map(p => {
                const marchesProduit = shops.find(s => s.id === p.shop_id)?.markets || [];
                const ouvert = editKey === cle(p);
                return (
                  <div key={cle(p)} style={{ padding: "14px 0", borderTop: "1px solid #F3F4F6" }}>
                    <div style={{ display: "flex", gap: 14, opacity: p.visible ? 1 : 0.55 }}>
                      <div style={{ width: 70, height: 70, borderRadius: 10, background: "#F3F4F6", overflow: "hidden", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        {p.photo ? <img src={urlDe(p.photo)} alt={p.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ fontSize: 28 }}>📦</span>}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: 14, color: "#1E3A5F" }}>{p.name}</div>
                        <div style={{ fontSize: 11, color: "#6B7280" }}>{p.shop_name} · {p.sku} · {p.status}</div>
                        <div style={{ fontSize: 12, color: "#374151", marginTop: 4 }}>
                          {p.prices.length === 0 ? "Aucun prix" : p.prices.map((x: any) => `${x.market} : ${x.price} ${x.currency}`).join(" · ")}
                        </div>
                        <div style={{ fontSize: 12, color: "#6B7280", marginTop: 4 }}>
                          Vendu par : <strong>{p.unit_label || "unité"}</strong>
                          {p.offers.length > 0 && <> · Offres : {p.offers.map((o: any) => `${o.qty} ${p.unit_label || "unités"}`).join(", ")}</>}
                        </div>
                        <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                          <button onClick={() => modifier(p, { visible: !p.visible })} style={{ padding: "5px 10px", fontSize: 12, fontWeight: 600, border: "none", borderRadius: 6, cursor: "pointer", background: p.visible ? "#ECFDF5" : "#F3F4F6", color: p.visible ? "#047857" : "#6B7280" }}>
                            {p.visible ? "👁️ Visible" : "🙈 Masqué"}
                          </button>
                          <button onClick={() => modifier(p, { status: p.status === "active" ? "draft" : "active" })} style={{ padding: "5px 10px", fontSize: 12, fontWeight: 600, border: "none", borderRadius: 6, cursor: "pointer", background: "#EFF6FF", color: "#1D4ED8" }}>
                            {p.status === "active" ? "Passer en brouillon" : "Activer"}
                          </button>
                          <button onClick={() => ouvrirEdition(p)} style={{ padding: "5px 10px", fontSize: 12, fontWeight: 600, border: "none", borderRadius: 6, cursor: "pointer", background: "#FEF3C7", color: "#92400E" }}>
                            📦 Packs & offres
                          </button>
                          <button onClick={() => ouvrirMedias(p)} style={{ padding: "5px 10px", fontSize: 12, fontWeight: 600, border: "none", borderRadius: 6, cursor: "pointer", background: "#F3E8FF", color: "#6B21A8" }}>
                            🎞️ Photos & vidéos ({(p.medias || []).length})
                          </button>
                        </div>
                      </div>
                    </div>

                    {mediaKey === cle(p) && (
                      <div style={{ marginTop: 12 }}>
                        <ZoneMedias value={mediaListe} onChange={setMediaListe} />
                        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                          <button onClick={() => enregistrerMedias(p)} style={{ padding: "9px 18px", background: "#1E3A5F", color: "white", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
                            💾 Enregistrer
                          </button>
                          <button onClick={() => setMediaKey(null)} style={{ padding: "9px 18px", background: "#F3F4F6", color: "#374151", border: "none", borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
                            Annuler
                          </button>
                        </div>
                      </div>
                    )}

                    {ouvert && (
                      <div style={{ marginTop: 12 }}>
                        <EditeurOffres markets={marchesProduit} unitLabel={editLabel} offers={editOffers} onUnitLabel={setEditLabel} onOffers={setEditOffers} />
                        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                          <button onClick={() => enregistrerEdition(p)} style={{ padding: "9px 18px", background: "#1E3A5F", color: "white", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
                            💾 Enregistrer
                          </button>
                          <button onClick={() => setEditKey(null)} style={{ padding: "9px 18px", background: "#F3F4F6", color: "#374151", border: "none", borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
                            Annuler
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div style={carte}>
              <h2 style={{ margin: "0 0 6px", fontSize: 16, color: "#1E3A5F" }}>🖼️ Images de la boutique</h2>
              <p style={{ margin: "0 0 14px", fontSize: 12, color: "#6B7280" }}>
                Survole une zone, puis Cmd + V pour coller l'image copiée.
              </p>
              <select value={shopId} onChange={e => { setShopId(e.target.value); setPrices({}); setOffers([]); }} style={{ ...field, marginBottom: 16 }}>
                {shops.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>

              <label style={label}>Logo (en haut de la boutique et en bas de page)</label>
              <div style={{ marginBottom: 20 }}>
                <ZonePhoto key={`logo-${shopId}`} value={logos[shopId] || ""} onChange={u => sauverImage("logo", u)} dossier="logos" hauteur={110} complet />
              </div>

              <label style={label}>Bannière de l'accueil</label>
              <p style={{ margin: "0 0 8px", fontSize: 12, color: "#6B7280" }}>
                Image large, idéalement 1920 × 700 pixels.
              </p>
              <ZonePhoto key={`banner-${shopId}`} value={banners[shopId] || ""} onChange={u => sauverImage("banner", u)} dossier="bannieres" hauteur={150} complet />
            </div>
          </div>

          <div style={carte}>
            <h2 style={{ margin: "0 0 16px", fontSize: 16, color: "#1E3A5F" }}>➕ Nouveau produit</h2>

            <label style={label}>Boutique</label>
            <select value={shopId} onChange={e => { setShopId(e.target.value); setPrices({}); setOffers([]); }} style={{ ...field, marginBottom: 14 }}>
              {shops.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>

            <label style={label}>Nom du produit</label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="Ex : Lunettes Photochromiques" style={{ ...field, marginBottom: 14 }} />

            <label style={label}>Description</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} rows={4} style={{ ...field, marginBottom: 14, resize: "vertical" }} />

            <label style={label}>Photo principale</label>
            <div style={{ marginBottom: 14 }}>
              <ZonePhoto value={photoPath} onChange={setPhotoPath} dossier="produits" />
            </div>

            <label style={label}>Prix par marché (prix d'un seul pack ou d'une seule unité)</label>
            {(boutique?.markets || []).length === 0 && <div style={{ fontSize: 12, color: "#9CA3AF", marginBottom: 14 }}>Cette boutique n'a aucun marché.</div>}
            {(boutique?.markets || []).map((m: any) => (
              <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <span style={{ flex: 1, fontSize: 13, color: "#111827" }}>{m.name}</span>
                <input type="number" min="0" value={prices[m.id] || ""} onChange={e => setPrices({ ...prices, [m.id]: e.target.value })} placeholder="Prix" style={{ ...field, width: 130 }} />
                <span style={{ fontSize: 12, color: "#6B7280", width: 40 }}>{m.currency_code}</span>
              </div>
            ))}

            <div style={{ margin: "16px 0 14px" }}>
              <EditeurOffres markets={boutique?.markets || []} unitLabel={unitLabel} offers={offers} onUnitLabel={setUnitLabel} onOffers={setOffers} />
            </div>

            <label style={label}>Statut</label>
            <select value={status} onChange={e => setStatus(e.target.value)} style={{ ...field, marginBottom: 20 }}>
              <option value="draft">Brouillon (pas encore publié)</option>
              <option value="active">Actif</option>
            </select>

            <button onClick={creer} disabled={loading} style={{ width: "100%", padding: 13, background: loading ? "#9CA3AF" : "#1E3A5F", color: "white", border: "none", borderRadius: 10, fontWeight: 700, fontSize: 14, cursor: loading ? "not-allowed" : "pointer" }}>
              {loading ? "Création..." : "Créer le produit"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default withAuth(Produits, "manager");