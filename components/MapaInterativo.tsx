import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getMapImageUrl } from "../lib/riotAssets";
import { MAP_HOTSPOTS, type RiscoNivel } from "../lib/mapHotspots";

interface Props {
  ddragonVersion: string;
}

const RISCO_COR: Record<RiscoNivel, string> = {
  baixo: "var(--green)",
  medio: "var(--yellow)",
  alto: "var(--red)",
};

const RISCO_LABEL: Record<RiscoNivel, string> = {
  baixo: "Risco baixo",
  medio: "Risco médio",
  alto: "Risco alto",
};

/**
 * Mapa interativo de zonas de risco de gank — usa a imagem REAL do
 * Summoner's Rift (Data Dragon, documentado oficialmente pela Riot em
 * developer.riotgames.com — map11 = Summoner's Rift), não um mapa
 * desenhado à mão como no protótipo original. Pontos clicáveis
 * posicionados por porcentagem sobre a imagem real.
 */
export default function MapaInterativo({ ddragonVersion }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = MAP_HOTSPOTS.find((h) => h.id === activeId) ?? null;

  return (
    <div className="card">
      <h3 className="text-sm font-display font-bold mb-1">🗺️ Mapa interativo — zonas de risco de gank</h3>
      <p className="text-dim-small mb-3">Toque em cada ponto pra entender o que ele significa.</p>

      <div className="map-interativo-wrap">
        <img src={getMapImageUrl(ddragonVersion)} alt="Summoner's Rift" className="map-interativo-img" />

        {MAP_HOTSPOTS.map((h) => {
          const isActive = activeId === h.id;
          return (
            <button
              key={h.id}
              className="map-hotspot"
              style={{
                left: `${h.x}%`,
                top: `${h.y}%`,
                width: isActive ? 22 : 15,
                height: isActive ? 22 : 15,
                backgroundColor: RISCO_COR[h.risco],
                boxShadow: isActive ? `0 0 0 6px ${RISCO_COR[h.risco]}33` : "none",
              }}
              onClick={() => setActiveId(isActive ? null : h.id)}
              aria-label={h.label}
              title={h.label}
            />
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {active ? (
          <motion.div key={active.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="map-hotspot-info">
            <div className="flex items-center justify-between mb-1.5">
              <b className="text-sm">{active.label}</b>
              <span className="text-xs font-semibold uppercase" style={{ color: RISCO_COR[active.risco] }}>
                {RISCO_LABEL[active.risco]}
              </span>
            </div>
            <p className="text-sm text-text-dim">{active.descricao}</p>
          </motion.div>
        ) : (
          <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="map-hotspot-info map-hotspot-info-empty">
            Selecione um ponto no mapa pra ver a explicação.
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
