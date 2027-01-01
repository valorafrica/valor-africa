"use client";
import { reduireImage } from "../../lib/reduire-image";
import { useRef, useState } from "react";
import { supabase } from "../../lib/supabase";

const BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/photos/`;
const MAX = 5 * 1024 * 1024;

export const urlDe = (v: string) => (!v ? "" : /^https?:/.test(v) ? v : BASE + v);

type Props = {
  value: string;
  onChange: (valeur: string) => void;
  dossier?: string;
  hauteur?: number;
  complet?: boolean; // true : renvoie l'adresse complète (logo). false : renvoie le chemin (photos produit)
};

export default function ZonePhoto({ value, onChange, dossier = "produits", hauteur = 150, complet = false }: Props) {
  const zone = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [envoi, setEnvoi] = useState(false);
  const [survol, setSurvol] = useState(false);
  const [erreur, setErreur] = useState("");

  const envoyer = async (file: File) => {
    setErreur("");
    if (!file.type.startsWith("image/")) { setErreur("Ce fichier n'est pas une image."); return; }
    if (file.size > MAX) { setErreur("Image trop lourde (5 Mo maximum)."); return; }
    setEnvoi(true);
    try {
      const sub = file.type.split("/")[1] || "png";
      const ext = sub.replace("jpeg", "jpg").replace("svg+xml", "svg");
      const chemin = `${dossier}/${Date.now()}-${Math.floor(Math.random() * 10000)}.${ext}`;
      const leger = await reduireImage(file);
      const { error } = await supabase.storage.from("photos").upload(chemin, leger, { upsert: false, contentType: leger.type, cacheControl: "31536000" });
      if (error) throw error;
      onChange(complet ? BASE + chemin : chemin);
    } catch (e: any) {
      setErreur("Erreur photo : " + e.message);
    }
    setEnvoi(false);
  };

  const surColler = (e: React.ClipboardEvent) => {
    const it = Array.from(e.clipboardData?.items || []).find(i => i.type.startsWith("image/"));
    const f = it?.getAsFile();
    if (f) { e.preventDefault(); envoyer(f); }
  };

  const entre = () => {
    setSurvol(true);
    const a = document.activeElement as HTMLElement | null;
    const enTrainDEcrire = a && ["INPUT", "TEXTAREA", "SELECT"].includes(a.tagName);
    if (!enTrainDEcrire) zone.current?.focus();
  };

  return (
    <div>
      <div
        ref={zone}
        tabIndex={0}
        onPaste={surColler}
        onMouseEnter={entre}
        onMouseLeave={() => setSurvol(false)}
        onDragOver={e => { e.preventDefault(); setSurvol(true); }}
        onDragLeave={() => setSurvol(false)}
        onDrop={e => { e.preventDefault(); setSurvol(false); const f = e.dataTransfer.files?.[0]; if (f) envoyer(f); }}
        style={{
          height: hauteur, borderRadius: 12, background: survol ? "#EEF2FF" : "#F3F4F6",
          border: `2px dashed ${survol ? "#6366F1" : "#D1D5DB"}`, display: "flex", alignItems: "center",
          justifyContent: "center", overflow: "hidden", outline: "none", textAlign: "center", padding: 8,
          boxSizing: "border-box", transition: "all 0.15s",
        }}
      >
        {envoi ? (
          <span style={{ fontSize: 13, color: "#6B7280" }}>⏳ Envoi en cours...</span>
        ) : value ? (
          <img src={urlDe(value)} alt="" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
        ) : (
          <div style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.5 }}>
            <div style={{ fontSize: 28 }}>📋</div>
            Survole ici, puis <strong>Cmd + V</strong> pour coller une image<br />ou glisse-la dans cette zone
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 10, marginTop: 6, alignItems: "center" }}>
        <button type="button" onClick={() => input.current?.click()}
          style={{ background: "none", border: "none", color: "#1D4ED8", fontSize: 12, fontWeight: 600, cursor: "pointer", padding: 0 }}>
          📁 ou choisir un fichier
        </button>
        {value && !envoi && (
          <button type="button" onClick={() => onChange("")}
            style={{ background: "none", border: "none", color: "#EF4444", fontSize: 12, fontWeight: 600, cursor: "pointer", padding: 0 }}>
            ✕ Retirer
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" style={{ display: "none" }}
        onChange={e => { const f = e.target.files?.[0]; if (f) envoyer(f); e.target.value = ""; }} />
      {erreur && <div style={{ fontSize: 12, color: "#B91C1C", marginTop: 6, fontWeight: 600 }}>{erreur}</div>}
    </div>
  );
}