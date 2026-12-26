"use client";

export type OffreEdit = { qty: string; totals: Record<string, string> };

export const versOffresApi = (offres: OffreEdit[]) =>
  offres
    .map(o => ({
      qty: Number(o.qty),
      totals: Object.fromEntries(
        Object.entries(o.totals).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)])
      ),
    }))
    .filter(o => Number.isFinite(o.qty) && o.qty >= 2 && Object.keys(o.totals).length > 0);

export const depuisOffresApi = (offres: any[]): OffreEdit[] =>
  (Array.isArray(offres) ? offres : []).map(o => ({
    qty: String(o.qty),
    totals: Object.fromEntries(Object.entries(o.totals || {}).map(([k, v]) => [k, String(v)])),
  }));

type Props = {
  markets: any[];
  unitLabel: string;
  offers: OffreEdit[];
  onUnitLabel: (v: string) => void;
  onOffers: (o: OffreEdit[]) => void;
};

export default function EditeurOffres({ markets, unitLabel, offers, onUnitLabel, onOffers }: Props) {
  const champ: any = { padding: "9px 12px", border: "1.5px solid #E5E7EB", borderRadius: 8, fontSize: 14, boxSizing: "border-box", background: "white", color: "#111827" };
  const maj = (i: number, patch: Partial<OffreEdit>) => onOffers(offers.map((o, k) => (k === i ? { ...o, ...patch } : o)));
  const label = unitLabel.trim() || "unité";

  return (
    <div style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: 12, padding: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: "#0A2463", marginBottom: 8 }}>📦 Vente par pack</div>

      <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>
        Nom de l'unité vendue (ce que voit le client)
      </label>
      <input
        list="unites-courantes"
        value={unitLabel}
        onChange={e => onUnitLabel(e.target.value)}
        placeholder="Ex : pack, lot, boîte, pièce"
        maxLength={30}
        style={{ ...champ, width: "100%", marginBottom: 14 }}
      />
      <datalist id="unites-courantes">
        <option value="pack" /><option value="lot" /><option value="boîte" /><option value="pièce" /><option value="paire" />
      </datalist>

      <div style={{ fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 4 }}>Offres (facultatif)</div>
      <p style={{ margin: "0 0 10px", fontSize: 12, color: "#6B7280", lineHeight: 1.5 }}>
        Le prix d'un seul {label} est celui du « Prix par marché ». Ajoute ici le prix <strong>total</strong> pour plusieurs {label}s,
        par exemple 2 {label}s pour 18 000.
      </p>

      {offers.map((o, i) => (
        <div key={i} style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: 10, padding: 10, marginBottom: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <input type="number" min="2" max="10" value={o.qty} onChange={e => maj(i, { qty: e.target.value })} placeholder="2" style={{ ...champ, width: 70 }} />
            <span style={{ fontSize: 13, color: "#374151" }}>{label}s pour un total de :</span>
            <button type="button" onClick={() => onOffers(offers.filter((_, k) => k !== i))}
              style={{ marginLeft: "auto", background: "none", border: "none", color: "#EF4444", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
              ✕ Retirer
            </button>
          </div>
          {markets.map((m: any) => (
            <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span style={{ flex: 1, fontSize: 12, color: "#374151" }}>{m.name}</span>
              <input type="number" min="0" value={o.totals[m.id] || ""} onChange={e => maj(i, { totals: { ...o.totals, [m.id]: e.target.value } })}
                placeholder="Total" style={{ ...champ, width: 120 }} />
              <span style={{ fontSize: 12, color: "#6B7280", width: 36 }}>{m.currency_code}</span>
            </div>
          ))}
        </div>
      ))}

      {offers.length < 6 && (
        <button type="button" onClick={() => onOffers([...offers, { qty: "", totals: {} }])}
          style={{ padding: "8px 14px", background: "#EFF6FF", color: "#1D4ED8", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
          ➕ Ajouter une offre
        </button>
      )}
    </div>
  );
}