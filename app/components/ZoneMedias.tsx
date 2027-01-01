"use client";
import { reduireImage } from "../../lib/reduire-image";
import { useRef, useState } from "react";
import { supabase } from "../../lib/supabase";
import { urlDe } from "./ZonePhoto";

export type Media = { path: string; type: "image" | "video" };

const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_VIDEO = 30 * 1024 * 1024;
const MAX_MEDIAS = 8;

export default function ZoneMedias({ value, onChange }: { value: Media[]; onChange: (m: Media[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");

  const envoyer = async (files: File[]) => {
    setErreur("");
    setEnvoi(true);
    let liste = [...value];
    for (const file of files) {
      if (liste.length >= MAX_MEDIAS) { setErreur(`Maximum ${MAX_MEDIAS} fichiers.`); break; }
      const estVideo = file.type.startsWith("video/");
      const estImage = file.type.startsWith("image/");
      if (!estVideo && !estImage) { setErreur(`${file.name} : ce n'est ni une photo ni une vidéo.`); continue; }
      if (estImage && file.size > MAX_IMAGE) { setErreur(`${file.name} : photo trop lourde (5 Mo maximum).`); continue; }
      if (estVideo && file.size > MAX_VIDEO) { setErreur(`${file.name} : vidéo trop lourde (30 Mo maximum).`); continue; }
      const sub = file.type.split("/")[1] || (estVideo ? "mp4" : "png");
      const ext = sub.replace("jpeg", "jpg").replace("svg+xml", "svg").replace("quicktime", "mov");
      const chemin = `medias/${Date.now()}-${Math.floor(Math.random() * 10000)}.${ext}`;
      const leger = await reduireImage(file);
      const { error } = await supabase.storage.from("photos").upload(chemin, leger, { upsert: false, contentType: leger.type, cacheControl: "31536000" });
      if (error) { setErreur(`${file.name} : ${error.message}`); continue; }
      liste = [...liste, { path: chemin, type: estVideo ? "video" : "image" }];
    }
    onChange(liste);
    setEnvoi(false);
  };

  const deplacer = (i: number, sens: -1 | 1) => {
    const j = i + sens;
    if (j < 0 || j >= value.length) return;
    const l = [...value];
    [l[i], l[j]] = [l[j], l[i]];
    onChange(l);
  };

  const bouton: any = { background: "none", border: "none", cursor: "pointer", fontSize: 12, fontWeight: 600, padding: 0 };

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))", gap: 10 }}>
        {value.map((m, i) => (
          <div key={m.path} style={{ border: "1px solid #E5E7EB", borderRadius: 10, padding: 6, background: "#F9FAFB" }}>
            <div style={{ height: 90, borderRadius: 6, overflow: "hidden", background: "#111827", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {m.type === "video"
                ? <video src={urlDe(m.path)} muted style={{ maxWidth: "100%", maxHeight: "100%" }} />
                : <img src={urlDe(m.path)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
              <button type="button" onClick={() => deplacer(i, -1)} style={{ ...bouton, color: "#6B7280" }}>◀</button>
              <span style={{ fontSize: 11, color: "#6B7280" }}>{m.type === "video" ? "🎬" : "🖼️"}</span>
              <button type="button" onClick={() => deplacer(i, 1)} style={{ ...bouton, color: "#6B7280" }}>▶</button>
              <button type="button" onClick={() => onChange(value.filter((_, k) => k !== i))} style={{ ...bouton, color: "#EF4444" }}>✕</button>
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 10 }}>
        <button type="button" disabled={envoi} onClick={() => input.current?.click()}
          style={{ padding: "8px 14px", background: "#EFF6FF", color: "#1D4ED8", border: "none", borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
          {envoi ? "⏳ Envoi en cours..." : "➕ Ajouter photos ou vidéos"}
        </button>
        <span style={{ fontSize: 11, color: "#6B7280", marginLeft: 10 }}>Photos 5 Mo max, vidéos 30 Mo max</span>
      </div>
      <input ref={input} type="file" multiple accept="image/*,video/*" style={{ display: "none" }}
        onChange={e => { const f = Array.from(e.target.files || []); if (f.length) envoyer(f); e.target.value = ""; }} />
      {erreur && <div style={{ fontSize: 12, color: "#B91C1C", marginTop: 6, fontWeight: 600 }}>{erreur}</div>}
    </div>
  );
}