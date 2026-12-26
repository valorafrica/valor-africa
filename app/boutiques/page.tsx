"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import Sidebar from "../components/Sidebar";
import withAuth from "../components/withAuth";

type Market = { id: string; code: string; name: string; currency_code: string; active: boolean; countries: string[] };
type Country = { code: string; name_fr: string; currency_code: string };
type Currency = { code: string; name: string };
type Shop = {
  id: string;
  slug: string;
  name: string;
  default_language: string | null;
  active: boolean;
  markets: string[];
  domains: { id: string; hostname: string; active: boolean; verified: boolean }[];
};
type MarketOption = { id: string; name: string; currency_code: string };
type Language = { code: string; name: string };
type Message = { type: "ok" | "erreur"; texte: string } | null;

const COMPTEURS = [
  { table: "ec_shops", label: "Boutiques", icon: "🛍️" },
  { table: "ec_domains", label: "Domaines", icon: "🌐" },
  { table: "ec_markets", label: "Marchés", icon: "🗺️" },
  { table: "ec_countries", label: "Pays", icon: "🏳️" },
  { table: "ec_currencies", label: "Devises", icon: "💱" },
  { table: "ec_products", label: "Produits", icon: "📦" },
];

async function appel(url: string, method: "GET" | "POST", body?: any) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Session expirée, reconnecte-toi.");
  const r = await fetch(url, {
    method,
    headers: {
      Authorization: "Bearer " + session.access_token,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || "Erreur");
  return j;
}

function slugify(texte: string) {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

const carte: React.CSSProperties = {
  background: "white",
  borderRadius: 12,
  padding: 20,
  boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
};
const champ: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  border: "1px solid #D1D5DB",
  borderRadius: 8,
  fontSize: 14,
  boxSizing: "border-box",
};
const etiquette: React.CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 600,
  color: "#0A2463",
  marginBottom: 6,
};
const lienBleu: React.CSSProperties = {
  background: "none",
  border: "none",
  color: "#2563EB",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
  padding: 0,
};

function BoutiquesPage() {
  const [counts, setCounts] = useState<Record<string, number | null>>({});
  const [markets, setMarkets] = useState<Market[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [currencies, setCurrencies] = useState<Currency[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [marketOptions, setMarketOptions] = useState<MarketOption[]>([]);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [chargement, setChargement] = useState(true);

  // Formulaire marché
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeModifie, setCodeModifie] = useState(false);
  const [currency, setCurrency] = useState("");
  const [selection, setSelection] = useState<string[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  // Formulaire boutique
  const [shopName, setShopName] = useState("");
  const [shopSlug, setShopSlug] = useState("");
  const [shopSlugModifie, setShopSlugModifie] = useState(false);
  const [shopLang, setShopLang] = useState("");
  const [shopMarkets, setShopMarkets] = useState<string[]>([]);
  const [shopHost, setShopHost] = useState("");
  const [shopEnCours, setShopEnCours] = useState(false);
  const [shopMessage, setShopMessage] = useState<Message>(null);

  const charger = useCallback(async () => {
    try {
      const j = await appel("/api/manager/markets", "GET");
      setMarkets(j.markets);
      setCountries(j.countries);
      setCurrencies(j.currencies);
    } catch (e: any) {
      setMessage({ type: "erreur", texte: e.message });
    }
    try {
      const j = await appel("/api/manager/shops", "GET");
      setShops(j.shops);
      setMarketOptions(j.markets);
      setLanguages(j.languages);
    } catch (e: any) {
      setShopMessage({ type: "erreur", texte: e.message });
    }
    const resultats: Record<string, number | null> = {};
    for (const c of COMPTEURS) {
      const { count, error } = await supabase.from(c.table).select("*", { count: "exact", head: true });
      resultats[c.table] = error ? null : count ?? 0;
    }
    setCounts(resultats);
    setChargement(false);
  }, []);

  useEffect(() => {
    charger();
  }, [charger]);

  // ----- Marchés -----
  const paysFiltres = countries.filter((c) => c.currency_code === currency);
  const nomPays = (codePays: string) => countries.find((c) => c.code === codePays)?.name_fr || codePays;
  const toutEstCoche = paysFiltres.length > 0 && selection.length === paysFiltres.length;

  const changerNom = (v: string) => {
    setName(v);
    if (!codeModifie) setCode(slugify(v));
  };
  const changerDevise = (v: string) => {
    setCurrency(v);
    setSelection([]);
  };
  const basculerPays = (codePays: string) => {
    setSelection((s) => (s.includes(codePays) ? s.filter((x) => x !== codePays) : [...s, codePays]));
  };
  const toutBasculer = () => {
    setSelection(toutEstCoche ? [] : paysFiltres.map((p) => p.code));
  };

  const creer = async () => {
    setMessage(null);
    if (!name.trim() || !code.trim() || !currency || selection.length === 0) {
      setMessage({ type: "erreur", texte: "Remplis le nom, le code, la devise et choisis au moins un pays." });
      return;
    }
    if (!window.confirm(`Créer le marché « ${name.trim()} » en ${currency} avec ${selection.length} pays ?`)) return;

    setEnCours(true);
    try {
      await appel("/api/manager/markets", "POST", { name, code, currency_code: currency, country_codes: selection });
      setMessage({ type: "ok", texte: `Marché « ${name.trim()} » créé.` });
      setName("");
      setCode("");
      setCodeModifie(false);
      setCurrency("");
      setSelection([]);
      await charger();
    } catch (e: any) {
      setMessage({ type: "erreur", texte: e.message });
    }
    setEnCours(false);
  };

  // ----- Boutiques -----
  const tousMarchesCoches = marketOptions.length > 0 && shopMarkets.length === marketOptions.length;

  const changerShopNom = (v: string) => {
    setShopName(v);
    if (!shopSlugModifie) setShopSlug(slugify(v));
  };
  const basculerMarche = (id: string) => {
    setShopMarkets((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };
  const toutBasculerMarches = () => {
    setShopMarkets(tousMarchesCoches ? [] : marketOptions.map((m) => m.id));
  };

  const creerBoutique = async () => {
    setShopMessage(null);
    if (!shopName.trim() || !shopSlug.trim() || !shopLang || shopMarkets.length === 0) {
      setShopMessage({ type: "erreur", texte: "Remplis le nom, l'identifiant, la langue et choisis au moins un marché." });
      return;
    }
    const resume =
      `Créer la boutique « ${shopName.trim()} » avec ${shopMarkets.length} marché(s) ?\n` +
      `Elle sera INACTIVE et non visible du public.` +
      (shopHost.trim() ? `\nDomaine enregistré (non connecté) : ${shopHost.trim().toLowerCase()}` : "");
    if (!window.confirm(resume)) return;

    setShopEnCours(true);
    try {
      await appel("/api/manager/shops", "POST", {
        name: shopName,
        slug: shopSlug,
        default_language: shopLang,
        market_ids: shopMarkets,
        hostname: shopHost,
      });
      setShopMessage({ type: "ok", texte: `Boutique « ${shopName.trim()} » créée (inactive).` });
      setShopName("");
      setShopSlug("");
      setShopSlugModifie(false);
      setShopLang("");
      setShopMarkets([]);
      setShopHost("");
      await charger();
    } catch (e: any) {
      setShopMessage({ type: "erreur", texte: e.message });
    }
    setShopEnCours(false);
  };

  const nomLangue = (c: string | null) => languages.find((l) => l.code === c)?.name || c || "—";

  const boiteMessage = (m: Message) =>
    m && (
      <div
        style={{
          marginTop: 16,
          padding: "10px 12px",
          borderRadius: 8,
          fontSize: 14,
          background: m.type === "ok" ? "#D1FAE5" : "#FEE2E2",
          color: m.type === "ok" ? "#065F46" : "#991B1B",
        }}
      >
        {m.texte}
      </div>
    );

  const bouton = (actif: boolean): React.CSSProperties => ({
    marginTop: 18,
    width: "100%",
    padding: "12px",
    background: actif ? "#9CA3AF" : "#0A2463",
    color: "white",
    border: "none",
    borderRadius: 8,
    fontWeight: 700,
    fontSize: 14,
    cursor: actif ? "default" : "pointer",
  });

  return (
    <div style={{ minHeight: "100vh", background: "#F0F4F8" }}>
      <Sidebar role="manager" />
      <div style={{ marginLeft: 240, padding: 32, maxWidth: 1100 }}>
        <h1 style={{ fontSize: 24, color: "#0A2463", marginBottom: 4 }}>🛍️ Boutiques</h1>
        <p style={{ color: "#6B7280", marginBottom: 24 }}>
          Module réservé au Manager : boutiques, domaines, marchés, produits.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 16, marginBottom: 32 }}>
          {COMPTEURS.map((c) => (
            <div key={c.table} style={carte}>
              <div style={{ fontSize: 24 }}>{c.icon}</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: "#0A2463" }}>
                {counts[c.table] === undefined ? "…" : counts[c.table] ?? "—"}
              </div>
              <div style={{ fontSize: 13, color: "#6B7280" }}>{c.label}</div>
            </div>
          ))}
        </div>

        {/* ===== BOUTIQUES ===== */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 24, marginBottom: 24 }}>
          <div style={carte}>
            <h2 style={{ fontSize: 18, color: "#0A2463", marginTop: 0 }}>🛍️ Boutiques</h2>
            {chargement && <p style={{ color: "#6B7280" }}>Chargement...</p>}
            {!chargement && shops.length === 0 && (
              <p style={{ color: "#6B7280" }}>Aucune boutique pour l&apos;instant. Crée la première avec le formulaire.</p>
            )}
            {shops.map((s) => (
              <div key={s.id} style={{ borderTop: "1px solid #E5E7EB", padding: "12px 0" }}>
                <div style={{ fontWeight: 700, color: "#0A2463" }}>
                  {s.name}{" "}
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: s.active ? "#D1FAE5" : "#FEF3C7",
                      color: s.active ? "#065F46" : "#92400E",
                    }}
                  >
                    {s.active ? "Active" : "Inactive"}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "#6B7280", margin: "2px 0 6px" }}>
                  identifiant : {s.slug} · langue : {nomLangue(s.default_language)}
                </div>
                <div style={{ fontSize: 13, color: "#374151" }}>
                  Marchés : {s.markets.length > 0 ? s.markets.join(", ") : "aucun"}
                </div>
                <div style={{ fontSize: 13, color: "#374151", marginTop: 2 }}>
                  Domaines :{" "}
                  {s.domains.length > 0
                    ? s.domains
                        .map((d) => `${d.hostname} (${d.verified ? "vérifié" : "non connecté"})`)
                        .join(", ")
                    : "aucun"}
                </div>
              </div>
            ))}
          </div>

          <div style={carte}>
            <h2 style={{ fontSize: 18, color: "#0A2463", marginTop: 0 }}>➕ Nouvelle boutique</h2>

            <label style={etiquette}>Nom de la boutique</label>
            <input
              style={champ}
              value={shopName}
              onChange={(e) => changerShopNom(e.target.value)}
              placeholder="Ex : Boutique Afrique francophone"
            />

            <label style={{ ...etiquette, marginTop: 14 }}>Identifiant (sans espace, généré automatiquement)</label>
            <input
              style={champ}
              value={shopSlug}
              onChange={(e) => {
                setShopSlug(e.target.value.toLowerCase());
                setShopSlugModifie(true);
              }}
              placeholder="boutique-afrique-francophone"
            />

            <label style={{ ...etiquette, marginTop: 14 }}>Langue par défaut</label>
            <select style={champ} value={shopLang} onChange={(e) => setShopLang(e.target.value)}>
              <option value="">Choisir une langue…</option>
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              ))}
            </select>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, marginBottom: 6 }}>
              <label style={{ ...etiquette, marginBottom: 0 }}>Marchés de la boutique</label>
              {marketOptions.length > 1 && (
                <button type="button" onClick={toutBasculerMarches} style={lienBleu}>
                  {tousMarchesCoches ? "Tout décocher" : `Tout cocher (${marketOptions.length})`}
                </button>
              )}
            </div>
            {marketOptions.length === 0 && (
              <p style={{ fontSize: 13, color: "#6B7280", margin: 0 }}>Crée d&apos;abord un marché plus bas dans la page.</p>
            )}
            <div style={{ display: "grid", gap: 6 }}>
              {marketOptions.map((m) => (
                <label key={m.id} style={{ fontSize: 14, color: "#374151", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={shopMarkets.includes(m.id)}
                    onChange={() => basculerMarche(m.id)}
                    style={{ marginRight: 8 }}
                  />
                  {m.name} <span style={{ color: "#F59E0B" }}>· {m.currency_code}</span>
                </label>
              ))}
            </div>

            <label style={{ ...etiquette, marginTop: 14 }}>Domaine (facultatif)</label>
            <input
              style={champ}
              value={shopHost}
              onChange={(e) => setShopHost(e.target.value)}
              placeholder="Ex : maboutique.com (sans https://)"
            />
            <p style={{ fontSize: 12, color: "#6B7280", margin: "6px 0 0" }}>
              Le domaine est seulement enregistré. Il n&apos;est pas connecté à Vercel et ne change rien à ton site actuel.
            </p>

            {boiteMessage(shopMessage)}

            <button onClick={creerBoutique} disabled={shopEnCours} style={bouton(shopEnCours)}>
              {shopEnCours ? "Création…" : "Créer la boutique"}
            </button>
          </div>
        </div>

        {/* ===== MARCHÉS ===== */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 24 }}>
          <div style={carte}>
            <h2 style={{ fontSize: 18, color: "#0A2463", marginTop: 0 }}>🗺️ Marchés</h2>
            {chargement && <p style={{ color: "#6B7280" }}>Chargement...</p>}
            {!chargement && markets.length === 0 && (
              <p style={{ color: "#6B7280" }}>Aucun marché pour l&apos;instant. Crée le premier avec le formulaire.</p>
            )}
            {markets.map((m) => (
              <div key={m.id} style={{ borderTop: "1px solid #E5E7EB", padding: "12px 0" }}>
                <div style={{ fontWeight: 700, color: "#0A2463" }}>
                  {m.name} <span style={{ color: "#F59E0B" }}>· {m.currency_code}</span>
                </div>
                <div style={{ fontSize: 12, color: "#6B7280", margin: "2px 0 6px" }}>code : {m.code}</div>
                <div style={{ fontSize: 13, color: "#374151" }}>
                  {m.countries.length > 0 ? m.countries.map(nomPays).join(", ") : "Aucun pays"}
                </div>
              </div>
            ))}
          </div>

          <div style={carte}>
            <h2 style={{ fontSize: 18, color: "#0A2463", marginTop: 0 }}>➕ Nouveau marché</h2>

            <label style={etiquette}>Nom du marché</label>
            <input
              style={champ}
              value={name}
              onChange={(e) => changerNom(e.target.value)}
              placeholder="Ex : Afrique de l'Ouest (XOF)"
            />

            <label style={{ ...etiquette, marginTop: 14 }}>Code (sans espace, généré automatiquement)</label>
            <input
              style={champ}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toLowerCase());
                setCodeModifie(true);
              }}
              placeholder="afrique-de-l-ouest-xof"
            />

            <label style={{ ...etiquette, marginTop: 14 }}>Devise du marché</label>
            <select style={champ} value={currency} onChange={(e) => changerDevise(e.target.value)}>
              <option value="">Choisir une devise…</option>
              {currencies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, marginBottom: 6 }}>
              <label style={{ ...etiquette, marginBottom: 0 }}>Pays du marché</label>
              {paysFiltres.length > 0 && (
                <button type="button" onClick={toutBasculer} style={lienBleu}>
                  {toutEstCoche ? "Tout décocher" : `Tout cocher (${paysFiltres.length})`}
                </button>
              )}
            </div>
            {!currency && <p style={{ fontSize: 13, color: "#6B7280", margin: 0 }}>Choisis d&apos;abord une devise.</p>}
            {currency && paysFiltres.length === 0 && (
              <p style={{ fontSize: 13, color: "#6B7280", margin: 0 }}>Aucun pays n&apos;utilise {currency}.</p>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              {paysFiltres.map((p) => (
                <label key={p.code} style={{ fontSize: 14, color: "#374151", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={selection.includes(p.code)}
                    onChange={() => basculerPays(p.code)}
                    style={{ marginRight: 8 }}
                  />
                  {p.name_fr}
                </label>
              ))}
            </div>

            {boiteMessage(message)}

            <button onClick={creer} disabled={enCours} style={bouton(enCours)}>
              {enCours ? "Création…" : "Créer le marché"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default withAuth(BoutiquesPage, "manager");