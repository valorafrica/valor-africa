"use client";
import React, { useState, useEffect } from "react";
import { supabase } from "../../lib/supabase";
import Sidebar from "../components/Sidebar";
import TopBar from "../components/TopBar";
import withAuth from "../components/withAuth";
import { TYPES_PARTENAIRE, champVisible, valeurDe } from "../../lib/contrat-champs";

const LANGUES = [
  { code: "auto", label: "🌐 Automatique (langue du partenaire)" },
  { code: "fr", label: "🇫🇷 Français" },
  { code: "en", label: "🇬🇧 English" },
  { code: "pt", label: "🇵🇹 Português" },
];

const TYPES: any = {
  livraison: "Contrat livraison",
  centre_appels: "Contrat centre d’appels",
  transitaire: "Engagement transitaire",
  livreur: "Engagement livreur",
};

const MARINE = "#0F1B3D";

function Contrats() {
  const [partenaires, setPartenaires] = useState<any[]>([]);
  const [listes, setListes] = useState<any[]>([]);
  const [paysListe, setPaysListe] = useState<string[]>([]);
  const [contrats, setContrats] = useState<any[]>([]);
  const [partenaireId, setPartenaireId] = useState("");
  const [langue, setLangue] = useState("auto");
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [blocs, setBlocs] = useState<any[]>([]);
  const [missing, setMissing] = useState<{ cle: string; label: string }[]>([]);
  const [infoApercu, setInfoApercu] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [recherche, setRecherche] = useState("");

  // Formulaire partenaire
  const [form, setForm] = useState<null | { id?: string; type: string; nom: string; valeurs: Record<string, string> }>(null);
  const [diag, setDiag] = useState<any>(null);
  const [voirTous, setVoirTous] = useState(false);

  const appeler = async (body: any) => {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch("/api/contrats", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Erreur");
    return json;
  };

  const chargerHistorique = async () => {
    try { const r = await appeler({ action: "list" }); setContrats(r.contrats); } catch (e: any) { setMessage("❌ " + e.message); }
  };

  const chargerPartenaires = async (choisir?: string) => {
    const r = await appeler({ action: "init" });
    setPartenaires(r.partenaires); setListes(r.listes); setPaysListe(r.pays);
    const actifs = r.partenaires.filter((p: any) => p.actif !== false);
    setPartenaireId((courant) => choisir || (actifs.find((p: any) => p.id === courant) ? courant : actifs[0]?.id || ""));
    return r;
  };

  useEffect(() => {
    (async () => {
      try { await chargerPartenaires(); } catch (e: any) { setMessage("❌ " + e.message); }
      chargerHistorique();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reinitApercu = () => { setBlocs([]); setMissing([]); setInfoApercu(null); setExtra({}); };

  const changerPartenaire = (id: string) => { setPartenaireId(id); reinitApercu(); setMessage(""); };

  const apercu = async (id?: string) => {
    setLoading(true); setMessage("");
    try {
      const r = await appeler({ action: "preview", partenaire_id: id || partenaireId, langue, extra: id ? {} : extra });
      setBlocs(r.blocs); setMissing(r.missing); setInfoApercu({ ref: r.ref, cachet: r.cachet });
    } catch (e: any) { setBlocs([]); setMessage("❌ " + e.message); }
    setLoading(false);
  };

  const generer = async () => {
    setLoading(true); setMessage("");
    try {
      const r = await appeler({ action: "generate", partenaire_id: partenaireId, langue, extra });
      setMessage(`✅ Contrat ${r.numero} généré${r.cachet ? "" : " (sans image de cachet : voir « Vérifier les paramètres »)"}`);
      if (r.url) window.open(r.url, "_blank");
      chargerHistorique();
    } catch (e: any) { setMessage("❌ " + e.message); }
    setLoading(false);
  };

  // ───── Partenaires : nouveau / modifier / activer / supprimer ─────
  const nouveau = (type: string) => setForm({ type, nom: "", valeurs: {} });

  const modifier = (p: any) => {
    const def = TYPES_PARTENAIRE[p.type];
    if (!def) { setMessage("❌ Type non géré : " + p.type); return; }
    const d = p.donnees || {};
    const valeurs: Record<string, string> = {};
    for (const c of def.champs) {
      let v = valeurDe(d, c.cle);
      if (c.type === "date") v = v.slice(0, 10);
      if (c.type === "time") v = v.slice(0, 5);
      valeurs[c.cle] = v;
    }
    setForm({ id: p.id, type: p.type, nom: p.nom, valeurs });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const enregistrer = async (puisContrat: boolean) => {
    if (!form) return;
    setLoading(true); setMessage("");
    try {
      const r = await appeler({ action: "save_partner", id: form.id, type: form.type, nom: form.nom, valeurs: form.valeurs });
      setForm(null);
      await chargerPartenaires(r.id);
      reinitApercu();
      setMessage(`✅ Partenaire ${r.code} enregistré`);
      if (puisContrat) { await apercu(r.id); window.scrollTo({ top: 0, behavior: "smooth" }); }
    } catch (e: any) { setMessage("❌ " + e.message); }
    setLoading(false);
  };

  const basculerActif = async (p: any) => {
    try {
      await appeler({ action: "set_actif", id: p.id, actif: p.actif === false });
      await chargerPartenaires();
      setMessage(p.actif === false ? `✅ ${p.nom} réactivé` : `✅ ${p.nom} désactivé : il n’apparaît plus dans « Nouveau contrat »`);
    } catch (e: any) { setMessage("❌ " + e.message); }
  };

  const supprimer = async (p: any) => {
    if (!window.confirm(`Supprimer définitivement « ${p.nom} » ?`)) return;
    try {
      await appeler({ action: "delete_partner", id: p.id });
      await chargerPartenaires();
      setMessage(`✅ ${p.nom} supprimé`);
    } catch (e: any) { setMessage("❌ " + e.message); }
  };

  const verifierParametres = async () => {
    setLoading(true); setMessage("");
    try { setDiag(await appeler({ action: "diag" })); } catch (e: any) { setMessage("❌ " + e.message); }
    setLoading(false);
  };

  // ───── styles ─────
  const fieldStyle: any = { width: "100%", padding: "10px 14px", border: "1.5px solid #E5E7EB", borderRadius: 8, fontSize: 13, outline: "none", boxSizing: "border-box", background: "white" };
  const labelStyle: any = { fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 5 };
  const card: any = { background: "white", borderRadius: 16, padding: 24, boxShadow: "0 1px 4px rgba(0,0,0,0.08)", marginBottom: 20 };
  const btn = (bg: string, color = "white"): any => ({ padding: "10px 18px", background: bg, color, border: "none", borderRadius: 10, fontWeight: 700, cursor: "pointer", fontSize: 13 });
  const mini: any = { padding: "5px 10px", border: "1px solid #E5E7EB", background: "white", borderRadius: 8, fontSize: 12, cursor: "pointer", marginRight: 6 };

  const actifs = partenaires.filter(p => p.actif !== false);
  const partenaire = partenaires.find(p => p.id === partenaireId);

  // ───── aperçu ─────
  const rendreBloc = (b: any, i: number): any => {
    if (b.tbl) {
      const t = b.tbl;
      const poids = (n: number) => (t.w && t.w.length === n ? t.w : Array(n).fill(1));
      const cellule = { border: "1px solid #D5DCEA", padding: 8, whiteSpace: "pre-wrap" as const, fontSize: 13 };
      return (
        <div key={i} style={{ margin: "0 0 12px" }}>
          {t.head && (
            <div style={{ display: "flex" }}>
              {t.head.map((h: string, j: number) => (
                <div key={j} style={{ ...cellule, flex: poids(t.head.length)[j], background: "#EAF1FD", fontWeight: 700, textAlign: "center" }}>{h}</div>
              ))}
            </div>
          )}
          {t.rows.map((row: any[], r: number) => (
            <div key={r} style={{ display: "flex" }}>
              {row.map((c: any, j: number) => (
                <div key={j} style={{
                  ...cellule, flex: poids(row.length)[j],
                  ...(c.s === "amt" ? { fontWeight: 700, color: "#2563EB", textAlign: "center" as const } : {}),
                  ...(c.s === "cachet" ? { fontSize: 11, color: "#7A8394", minHeight: 70 } : {}),
                }}>{c.t}</div>
              ))}
            </div>
          ))}
        </div>
      );
    }
    const st: any = { margin: "0 0 8px", whiteSpace: "pre-wrap" };
    if (b.s === "title") Object.assign(st, { fontSize: 18, fontWeight: 800, textAlign: "center", color: MARINE });
    if (b.s === "ref") Object.assign(st, { fontSize: 11, textAlign: "right", color: "#7A8394", marginBottom: 16 });
    if (b.s === "sec") Object.assign(st, { fontSize: 15, fontWeight: 800, color: "#2563EB", marginTop: 18, borderBottom: "2px solid #2563EB", paddingBottom: 3 });
    if (b.s === "h") Object.assign(st, { fontWeight: 700, color: "#2563EB", marginTop: 12 });
    if (b.s === "bold") Object.assign(st, { fontWeight: 700 });
    if (b.s === "note") Object.assign(st, { background: "#F3F6FD", padding: 8 });
    if (b.s === "b") Object.assign(st, { marginLeft: 16 });
    return <p key={i} style={st}>{b.s === "b" ? "•  " : ""}{b.t}</p>;
  };

  // ───── champ du formulaire ─────
  const options = (cat: string) => listes.filter(l => l.categorie === cat);
  const rendreChamp = (c: any) => {
    const v = form!.valeurs[c.cle] || "";
    const set = (x: string) => setForm({ ...form!, valeurs: { ...form!.valeurs, [c.cle]: x } });
    let champ: any;
    if (c.type === "liste") {
      champ = (
        <select value={v} onChange={e => set(e.target.value)} style={fieldStyle}>
          <option value="">—</option>
          {options(c.liste).map(o => <option key={o.valeur} value={o.valeur}>{o.valeur}</option>)}
        </select>
      );
    } else if (c.type === "pays") {
      champ = (
        <select value={v} onChange={e => set(e.target.value)} style={fieldStyle}>
          <option value="">—</option>
          {v && !paysListe.includes(v) && <option value={v}>{v}</option>}
          {paysListe.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
      );
    } else if (c.type === "langue") {
      champ = (
        <select value={v} onChange={e => set(e.target.value)} style={fieldStyle}>
          <option value="">— (langue du pays)</option>
          <option value="Français">Français</option>
          <option value="English">English</option>
          <option value="Português">Português</option>
        </select>
      );
    } else if (c.type === "oui_non") {
      champ = (
        <select value={v} onChange={e => set(e.target.value)} style={fieldStyle}>
          <option value="">—</option><option value="Oui">Oui</option><option value="Non">Non</option>
        </select>
      );
    } else if (c.type === "textarea") {
      champ = <textarea value={v} onChange={e => set(e.target.value)} rows={2} style={fieldStyle} />;
    } else {
      const type = c.type === "number" ? "text" : c.type; // texte pour accepter 9000 ou 9 000,50
      champ = <input type={type} inputMode={c.type === "number" ? "decimal" : undefined} value={v} onChange={e => set(e.target.value)} style={fieldStyle} />;
    }
    return (
      <div key={c.cle}>
        <label style={labelStyle}>{c.cle}{c.requis ? " *" : ""}</label>
        {champ}
        {c.aide && <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 3 }}>{c.aide}</div>}
      </div>
    );
  };

  const def = form ? TYPES_PARTENAIRE[form.type] : null;
  const groupes: string[] = def ? Array.from(new Set(def.champs.map((c: any) => c.groupe || ""))) : [];

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#F0F4F8" }}>
      <Sidebar role="manager" />
      <TopBar recherche={recherche} onRecherche={setRecherche} showRecherche={false} />
      <div style={{ marginLeft: 240, flex: 1, padding: 32, paddingTop: 80 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: "#0A2463" }}>📄 Contrats</h1>
          {!form && (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: 12, color: "#6B7280", fontWeight: 600 }}>➕ Nouveau partenaire :</span>
              {Object.entries(TYPES_PARTENAIRE).map(([k, t]) => (
                <button key={k} onClick={() => nouveau(k)} style={btn("#0A2463")}>{t.label}</button>
              ))}
            </div>
          )}
        </div>

        {message && (
          <div style={{ background: message.startsWith("✅") ? "#ECFDF5" : "#FEF2F2", color: message.startsWith("✅") ? "#065F46" : "#B91C1C", padding: "12px 16px", borderRadius: 10, marginBottom: 16, fontSize: 13, fontWeight: 600 }}>
            {message}
          </div>
        )}

        {/* ───── Formulaire partenaire ───── */}
        {form && def && (
          <div style={{ ...card, border: "2px solid #0A2463" }}>
            <h3 style={{ margin: "0 0 4px", fontSize: 16, color: "#0A2463" }}>
              {form.id ? "✏️ Modifier" : "➕ Nouveau"} partenaire : {def.label}
            </h3>
            <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 16 }}>
              Les champs marqués * sont obligatoires. {form.id ? "" : "Le numéro (ex. " + def.prefixe + "-002) est créé automatiquement."}
            </div>
            <div style={{ marginBottom: 16, maxWidth: 480 }}>
              <label style={labelStyle}>{def.nomCle} *</label>
              <input value={form.nom} onChange={e => setForm({ ...form, nom: e.target.value })} style={fieldStyle} />
            </div>
            {groupes.map(g => (
              <div key={g} style={{ marginBottom: 16 }}>
                {g && <div style={{ fontSize: 13, fontWeight: 800, color: "#0A2463", margin: "8px 0 10px", borderBottom: "1px solid #E5E7EB", paddingBottom: 4 }}>{g}</div>}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 14 }}>
                  {def.champs.filter((c: any) => (c.groupe || "") === g && champVisible(c, form.valeurs)).map(rendreChamp)}
                </div>
              </div>
            ))}
            <div style={{ display: "flex", gap: 10, marginTop: 8, flexWrap: "wrap" }}>
              <button onClick={() => enregistrer(false)} disabled={loading} style={btn("#F3F4F6", "#374151")}>💾 Enregistrer</button>
              <button onClick={() => enregistrer(true)} disabled={loading} style={btn("#0A2463")}>💾 Enregistrer et préparer le contrat</button>
              <button onClick={() => setForm(null)} disabled={loading} style={btn("white", "#6B7280")}>Annuler</button>
            </div>
          </div>
        )}

        {/* ───── Nouveau contrat ───── */}
        <div style={card}>
          <h3 style={{ margin: "0 0 16px", fontSize: 16, color: "#0A2463" }}>Nouveau contrat</h3>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 16 }}>
            <div>
              <label style={labelStyle}>Partenaire</label>
              <select value={partenaireId} onChange={e => changerPartenaire(e.target.value)} style={fieldStyle}>
                {actifs.map(p => <option key={p.id} value={p.id}>{p.nom} ({p.pays})</option>)}
              </select>
            </div>
            <div>
              <label style={labelStyle}>Type de document</label>
              <div style={{ ...fieldStyle, background: "#F9FAFB", color: "#374151" }}>{partenaire ? (TYPES[partenaire.type] || partenaire.type) : "—"}</div>
            </div>
            <div>
              <label style={labelStyle}>Langue</label>
              <select value={langue} onChange={e => { setLangue(e.target.value); reinitApercu(); }} style={fieldStyle}>
                {LANGUES.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </div>
          </div>

          {missing.length > 0 && (
            <div style={{ marginTop: 20, background: "#FFFBEB", borderRadius: 12, padding: 16 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#92400E", marginBottom: 4 }}>
                ⚠️ {missing.length} information{missing.length > 1 ? "s" : ""} introuvable{missing.length > 1 ? "s" : ""} dans la fiche du partenaire
              </div>
              <div style={{ fontSize: 12, color: "#92400E", marginBottom: 10 }}>
                Complétez la fiche (bouton ✏️ Modifier plus bas) ou remplissez ici pour ce contrat seulement, puis cliquez sur Aperçu.
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                {missing.map(m => (
                  <div key={m.cle}>
                    <label style={labelStyle}>{m.label}</label>
                    <input value={extra[m.cle] || ""} onChange={e => setExtra({ ...extra, [m.cle]: e.target.value })} style={fieldStyle} />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
            <button onClick={() => apercu()} disabled={loading || !partenaireId}
              style={{ padding: "12px 24px", background: "#F3F4F6", color: "#374151", border: "none", borderRadius: 10, fontWeight: 700, cursor: "pointer" }}>
              👁️ Aperçu
            </button>
            <button onClick={generer} disabled={loading || blocs.length === 0 || missing.length > 0}
              style={{ padding: "12px 24px", background: (loading || blocs.length === 0 || missing.length > 0) ? "#9CA3AF" : "#0A2463", color: "white", border: "none", borderRadius: 10, fontWeight: 700, cursor: "pointer" }}>
              {loading ? "Patientez..." : "📄 Générer le PDF"}
            </button>
          </div>
        </div>

        {blocs.length > 0 && (
          <div style={card}>
            <h3 style={{ margin: "0 0 4px", fontSize: 16, color: "#0A2463" }}>Aperçu</h3>
            {infoApercu && (
              <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 12 }}>
                Référence : <b>{infoApercu.ref}</b> ·{" "}
                {infoApercu.cachet?.trouve
                  ? "✅ cachet trouvé, il sera ajouté au PDF"
                  : <span style={{ color: "#B45309" }}>⚠️ image du cachet introuvable ({infoApercu.cachet?.chemin || "aucun chemin"}) : le cadre « Cachet » restera vide</span>}
              </div>
            )}
            <div style={{ maxHeight: 600, overflowY: "auto", fontSize: 13, lineHeight: 1.6, color: MARINE }}>
              {blocs.map(rendreBloc)}
            </div>
          </div>
        )}

        {/* ───── Gestion des partenaires ───── */}
        <div style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 16, color: "#0A2463" }}>👥 Partenaires</h3>
            <label style={{ fontSize: 12, color: "#6B7280" }}>
              <input type="checkbox" checked={voirTous} onChange={e => setVoirTous(e.target.checked)} /> Afficher aussi les désactivés
            </label>
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#F9FAFB" }}>
                {["Nom", "Type", "Pays", "Contrats", "Statut", "Actions"].map(h => (
                  <th key={h} style={{ padding: "11px 12px", textAlign: "left", fontSize: 11, color: "#6B7280", fontWeight: 600, borderBottom: "1px solid #E5E7EB" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {partenaires.filter(p => voirTous || p.actif !== false).map((p, i) => (
                <tr key={p.id} style={{ background: i % 2 ? "#FAFAFA" : "white", borderBottom: "1px solid #F3F4F6", opacity: p.actif === false ? 0.55 : 1 }}>
                  <td style={{ padding: "10px 12px", fontSize: 12, fontWeight: 700 }}>{p.nom}</td>
                  <td style={{ padding: "10px 12px", fontSize: 12 }}>{TYPES[p.type] || p.type}</td>
                  <td style={{ padding: "10px 12px", fontSize: 12 }}>{p.pays}</td>
                  <td style={{ padding: "10px 12px", fontSize: 12 }}>{p.nb_contrats}</td>
                  <td style={{ padding: "10px 12px", fontSize: 12 }}>{p.actif === false ? "⏸ Désactivé" : "✅ Actif"}</td>
                  <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                    <button style={mini} onClick={() => modifier(p)}>✏️ Modifier</button>
                    <button style={mini} onClick={() => basculerActif(p)}>{p.actif === false ? "▶️ Réactiver" : "⏸ Désactiver"}</button>
                    <button style={{ ...mini, opacity: p.nb_contrats > 0 ? 0.4 : 1 }} onClick={() => supprimer(p)}
                      title={p.nb_contrats > 0 ? "Impossible : des contrats existent" : "Supprimer"}>🗑</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* ───── Vérification des paramètres ───── */}
        <div style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ margin: 0, fontSize: 16, color: "#0A2463" }}>🔧 Paramètres NEXORA et cachet</h3>
            <button onClick={verifierParametres} disabled={loading} style={btn("#F3F4F6", "#374151")}>Vérifier</button>
          </div>
          {diag && (
            <div style={{ marginTop: 16, fontSize: 13, color: "#374151" }}>
              <p style={{ margin: "0 0 6px" }}>Société utilisée dans les contrats : <b>{diag.societe}</b> <span style={{ color: "#9CA3AF" }}>(ligne « {diag.societe_cle || "valeur par défaut"} »)</span></p>
              <p style={{ margin: "0 0 6px" }}>Représentants : <b>{diag.representants.join(" · ")}</b> <span style={{ color: "#9CA3AF" }}>({diag.representants_cles.length ? diag.representants_cles.join(", ") : "valeurs par défaut"})</span></p>
              {diag.avertissements.map((a: string) => <p key={a} style={{ margin: "0 0 6px", color: "#B45309" }}>⚠️ {a}</p>)}
              <p style={{ margin: "12px 0 6px", fontWeight: 700 }}>Images de cachet (bucket « contrats », dossier « cachets »)</p>
              {diag.cachets_attendus.map((c: any) => (
                <div key={c.pays} style={{ fontSize: 12 }}>{c.present ? "✅" : "▫️"} {c.pays} → {c.fichier}</div>
              ))}
              <details style={{ marginTop: 12 }}>
                <summary style={{ cursor: "pointer", fontSize: 12, color: "#6B7280" }}>Voir les lignes brutes de nexora_parametres ({diag.lignes.length})</summary>
                <div style={{ fontSize: 12, marginTop: 6 }}>
                  {diag.lignes.map((l: any, i: number) => <div key={i}><b>{String(l.cle)}</b> : {String(l.valeur)}</div>)}
                </div>
              </details>
            </div>
          )}
        </div>

        {/* ───── Historique ───── */}
        <div style={card}>
          <h3 style={{ margin: "0 0 16px", fontSize: 16, color: "#0A2463" }}>🕐 Historique</h3>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#F9FAFB" }}>
                {["Numéro", "Partenaire", "Document", "Langue", "Généré par", "Date", "PDF"].map(h => (
                  <th key={h} style={{ padding: "11px 12px", textAlign: "left", fontSize: 11, color: "#6B7280", fontWeight: 600, borderBottom: "1px solid #E5E7EB" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {contrats.length === 0 ? (
                <tr><td colSpan={7} style={{ padding: 32, textAlign: "center", color: "#9CA3AF" }}>Aucun contrat</td></tr>
              ) : contrats.map((c, i) => (
                <tr key={c.id} style={{ background: i % 2 ? "#FAFAFA" : "white", borderBottom: "1px solid #F3F4F6" }}>
                  <td style={{ padding: "10px 12px", fontSize: 12, fontWeight: 700, color: "#6366F1" }}>{c.numero}</td>
                  <td style={{ padding: "10px 12px", fontSize: 12 }}>{c.partenaire_nom}</td>
                  <td style={{ padding: "10px 12px", fontSize: 12 }}>{c.type}</td>
                  <td style={{ padding: "10px 12px", fontSize: 12 }}>{c.langue}</td>
                  <td style={{ padding: "10px 12px", fontSize: 11, color: "#6B7280" }}>{c.genere_par}</td>
                  <td style={{ padding: "10px 12px", fontSize: 11, color: "#6B7280" }}>{new Date(c.created_at).toLocaleString("fr-FR")}</td>
                  <td style={{ padding: "10px 12px" }}>
                    {c.url ? <a href={c.url} target="_blank" rel="noreferrer" style={{ color: "#3B82F6", fontWeight: 600, fontSize: 12 }}>⬇️ Ouvrir</a> : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default withAuth(Contrats, "manager");