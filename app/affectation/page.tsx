"use client";
import { useState, useEffect } from "react";
import { supabase } from "../../lib/supabase";
import Sidebar from "../components/Sidebar";
import withAuth from "../components/withAuth";

const PLAFOND = 100;
const A_TRAITER = ["Nouveau", "Non confirmé"];
const statutEff = (l: any) => l.statut_confirmation || l.statut || "Nouveau";

const NOMS: Record<string, string> = {
  "algérie": "DZ", "algerie": "DZ", "maroc": "MA", "tunisie": "TN",
  "côte d'ivoire": "CI", "cote d'ivoire": "CI", "madagascar": "MG",
  "nigeria": "NG", "rdc": "CD", "congo-kinshasa": "CD",
  "congo-brazzaville": "CG", "congo": "CG", "mali": "ML",
};
const LABELS: Record<string, string> = {
  DZ: "Algérie", MA: "Maroc", TN: "Tunisie", CI: "Côte d'Ivoire", MG: "Madagascar",
  NG: "Nigeria", CD: "RDC", CG: "Congo-Brazzaville", ML: "Mali",
};
const codePays = (m: any) => {
  const v = String(m || "").trim().toLowerCase();
  return NOMS[v] || v.toUpperCase();
};
const initCap = (v: any) => {
  const s = String(v || "").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : "";
};

function Affectation() {
  const [leads, setLeads] = useState<any[]>([]);
  const [crcs, setCrcs] = useState<any[]>([]);
  const [choisis, setChoisis] = useState<number[]>([]);
  const [crcChoisi, setCrcChoisi] = useState("");
  const [filtre, setFiltre] = useState("non_affectes");
  const [filtrePays, setFiltrePays] = useState("Tous");
  const [filtreVille, setFiltreVille] = useState("Tous");
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");
  const [loading, setLoading] = useState(false);

  const fetchData = async () => {
    const { data: l } = await supabase
      .from("Leads")
      .select("id, tracking_number, nom_client, produit, marche, ville, statut, statut_confirmation, crc_agent_id, crc_agent_nom, assigned_at, created_at")
      .order("created_at", { ascending: false });
    const { data: p } = await supabase
      .from("Profiles").select("auth_id, nom, marche, actif").eq("role", "crc");
    if (l) setLeads(l);
    if (p) setCrcs(p.filter((c: any) => c.auth_id && c.actif !== false));
  };

  useEffect(() => { fetchData(); }, []);

  const charge = (authId: string) =>
    leads.filter(l => l.crc_agent_id === authId && A_TRAITER.includes(statutEff(l))).length;

  const appeler = async (corps: any) => {
    setLoading(true); setMessage(""); setErreur("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setErreur("Session expirée. Reconnecte-toi."); setLoading(false); return; }
      const res = await fetch("/api/manager/affectation", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify(corps),
      });
      const r = await res.json();
      if (!res.ok) { setErreur(r.error || "Erreur inconnue"); }
      else if (corps.action === "auto") {
        let m = `✅ ${r.affectes} commande(s) affectée(s).`;
        if (r.sans_crc) m += ` ${r.sans_crc} sans CRC dans leur pays.`;
        if (r.crc_pleins) m += ` ${r.crc_pleins} non affectée(s) car CRC à 100.`;
        setMessage(m);
      } else {
        setMessage(`✅ ${r.affectes} commande(s) affectée(s).`);
        setChoisis([]);
      }
      await fetchData();
    } catch (e: any) { setErreur(e.message); }
    setLoading(false);
  };

  const affecter = () => {
    if (choisis.length === 0) { setErreur("Coche au moins une commande."); return; }
    if (!crcChoisi) { setErreur("Choisis un CRC."); return; }
    appeler({ action: "manual", lead_ids: choisis, crc_auth_id: crcChoisi });
  };

  // Listes pour les filtres
  const paysDispo = Array.from(new Set(leads.map(l => codePays(l.marche)).filter(Boolean))).sort();
  const villesDispo = Array.from(new Set(
    leads
      .filter(l => filtrePays === "Tous" || codePays(l.marche) === filtrePays)
      .map(l => initCap(l.ville))
      .filter(Boolean)
  )).sort();

  const visibles = leads.filter(l => {
    if (filtre === "non_affectes" && l.crc_agent_id) return false;
    if (filtrePays !== "Tous" && codePays(l.marche) !== filtrePays) return false;
    if (filtreVille !== "Tous" && initCap(l.ville) !== filtreVille) return false;
    return true;
  });

  const toggle = (id: number) => setChoisis(c => c.includes(id) ? c.filter(x => x !== id) : [...c, id]);
  const tousCoches = visibles.length > 0 && visibles.every(l => choisis.includes(l.id));
  const toutCocher = () => setChoisis(tousCoches ? [] : visibles.map(l => l.id));

  const fieldStyle: any = { padding: "9px 12px", border: "1.5px solid #E5E7EB", borderRadius: 8, fontSize: 13, background: "white", color: "#111827" };
  const bouton = (bg: string): any => ({ padding: "10px 18px", background: loading ? "#9CA3AF" : bg, color: "white", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: loading ? "not-allowed" : "pointer" });

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#F0F4F8" }}>
      <Sidebar role="manager" />
      <div style={{ marginLeft: 240, flex: 1, padding: 32 }}>
        <h1 style={{ margin: "0 0 4px", fontSize: 24, fontWeight: 800, color: "#0A2463" }}>Affectation des commandes</h1>
        <p style={{ margin: "0 0 24px", color: "#6B7280", fontSize: 14 }}>
          Une commande va seulement à un CRC du même pays. Maximum {PLAFOND} commandes à traiter (Nouveau + Non confirmé) par CRC.
        </p>

        {message && <div style={{ background: "#ECFDF5", border: "1px solid #10B981", borderRadius: 8, padding: "12px 16px", marginBottom: 16, color: "#047857", fontWeight: 600 }}>{message}</div>}
        {erreur && <div style={{ background: "#FEF2F2", border: "1px solid #EF4444", borderRadius: 8, padding: "12px 16px", marginBottom: 16, color: "#B91C1C", fontWeight: 600 }}>{erreur}</div>}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12, marginBottom: 20 }}>
          {crcs.length === 0 && <div style={{ color: "#9CA3AF" }}>Aucun CRC actif.</div>}
          {crcs.map(c => {
            const n = charge(c.auth_id);
            const plein = n >= PLAFOND;
            return (
              <div key={c.auth_id} style={{ background: "white", borderRadius: 12, padding: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.08)", borderTop: `3px solid ${plein ? "#EF4444" : "#10B981"}` }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: "#0A2463" }}>{c.nom}</div>
                <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 6 }}>Pays : {c.marche}</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: plein ? "#EF4444" : "#10B981" }}>{n} / {PLAFOND}</div>
              </div>
            );
          })}
        </div>

        <div style={{ background: "white", borderRadius: 12, padding: "14px 20px", marginBottom: 16, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
          <select value={filtre} onChange={e => { setFiltre(e.target.value); setChoisis([]); }} style={fieldStyle}>
            <option value="non_affectes">Non affectées</option>
            <option value="tous">Toutes les commandes</option>
          </select>
          <select value={filtrePays} onChange={e => { setFiltrePays(e.target.value); setFiltreVille("Tous"); setChoisis([]); }} style={fieldStyle}>
            <option value="Tous">🌍 Tous les pays</option>
            {paysDispo.map(p => <option key={p} value={p}>{p} — {LABELS[p] || p}</option>)}
          </select>
          <select value={filtreVille} onChange={e => { setFiltreVille(e.target.value); setChoisis([]); }} style={fieldStyle}>
            <option value="Tous">🏙️ Toutes les villes</option>
            {villesDispo.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
          {(filtrePays !== "Tous" || filtreVille !== "Tous") && (
            <button onClick={() => { setFiltrePays("Tous"); setFiltreVille("Tous"); setChoisis([]); }}
              style={{ padding: "9px 14px", background: "#F3F4F6", color: "#374151", border: "none", borderRadius: 8, fontWeight: 600, fontSize: 12, cursor: "pointer" }}>🔄 Reset</button>
          )}
        </div>

        <div style={{ background: "white", borderRadius: 12, padding: "14px 20px", marginBottom: 16, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
          <select value={crcChoisi} onChange={e => setCrcChoisi(e.target.value)} style={fieldStyle}>
            <option value="">— Choisir un CRC —</option>
            {crcs.map(c => <option key={c.auth_id} value={c.auth_id}>{c.nom} ({c.marche}) — {charge(c.auth_id)}/{PLAFOND}</option>)}
          </select>
          <button onClick={affecter} disabled={loading} style={bouton("#0A2463")}>Affecter ({choisis.length})</button>
          <span style={{ fontSize: 12, color: "#6B7280" }}>{visibles.length} commande{visibles.length > 1 ? "s" : ""} affichée{visibles.length > 1 ? "s" : ""}</span>
          <button onClick={() => appeler({ action: "auto" })} disabled={loading} style={{ ...bouton("#6366F1"), marginLeft: "auto" }}>⚡ Répartir automatiquement</button>
        </div>

        <div style={{ background: "white", borderRadius: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.08)", overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#F9FAFB" }}>
                <th style={{ padding: "12px 16px", width: 40 }}>
                  <input type="checkbox" checked={tousCoches} onChange={toutCocher} />
                </th>
                {["Tracking", "Client", "Produit", "Pays", "Ville", "Statut", "CRC actuel"].map(h => (
                  <th key={h} style={{ padding: "12px 16px", textAlign: "left", fontSize: 12, color: "#6B7280", fontWeight: 600, borderBottom: "1px solid #E5E7EB" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibles.length === 0 ? (
                <tr><td colSpan={8} style={{ padding: 48, textAlign: "center", color: "#9CA3AF" }}>Aucune commande</td></tr>
              ) : visibles.map((l, i) => (
                <tr key={l.id} style={{ background: i % 2 ? "#FAFAFA" : "white", borderBottom: "1px solid #F3F4F6" }}>
                  <td style={{ padding: "10px 16px" }}><input type="checkbox" checked={choisis.includes(l.id)} onChange={() => toggle(l.id)} /></td>
                  <td style={{ padding: "10px 16px", fontSize: 12, fontWeight: 700, color: "#6366F1" }}>{l.tracking_number || "—"}</td>
                  <td style={{ padding: "10px 16px", fontSize: 13, fontWeight: 600, color: "#111827" }}>{l.nom_client}</td>
                  <td style={{ padding: "10px 16px", fontSize: 13, color: "#111827" }}>{l.produit}</td>
                  <td style={{ padding: "10px 16px", fontSize: 13, color: "#111827" }}>{codePays(l.marche)}</td>
                  <td style={{ padding: "10px 16px", fontSize: 13, color: "#111827" }}>{initCap(l.ville)}</td>
                  <td style={{ padding: "10px 16px", fontSize: 12, color: "#111827" }}>{statutEff(l)}</td>
                  <td style={{ padding: "10px 16px", fontSize: 12, color: l.crc_agent_nom ? "#0A2463" : "#9CA3AF" }}>{l.crc_agent_nom || "Non affectée"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default withAuth(Affectation, "manager");