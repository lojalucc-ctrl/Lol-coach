import { motion } from "framer-motion";
import { BRACKETS } from "../lib/businessRules";
import { getBracketEmblemUrl } from "../lib/riotAssets";

interface Props {
  currentBracketId: number;
}

const nodeVariants = {
  hidden: { opacity: 0, y: 14, scale: 0.85 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { delay: i * 0.08, type: "spring", stiffness: 260, damping: 20 },
  }),
};

/**
 * Renderiza a escada de faixas de elo com os emblemas OFICIAIS da Riot
 * (ver lib/riotAssets.ts) em vez do losango genérico de antes — destaca a
 * faixa atual (dourado, glow pulsante) e a faixa-alvo/próxima (ciano). A
 * entrada escalonada (stagger) dá a sensação de "revelar" a trilha.
 */
export default function EloLadder({ currentBracketId }: Props) {
  return (
    <div className="ladder">
      {BRACKETS.map((b, i) => (
        <div className="node-wrap" key={b.id}>
          <motion.div
            custom={i}
            initial="hidden"
            animate="visible"
            variants={nodeVariants}
            className={
              "node" +
              (i < currentBracketId ? " past" : "") +
              (i === currentBracketId ? " current" : "") +
              (i === currentBracketId + 1 ? " target" : "")
            }
          >
            <img src={getBracketEmblemUrl(b.id)} alt={b.label} className="rank-emblem-sm" loading="lazy" />
            <span className="node-label">{b.label}</span>
            {i === currentBracketId && <span className="tagline">você está aqui</span>}
            {i === currentBracketId + 1 && <span className="tagline tagline-target">alvo</span>}
          </motion.div>
          {i < BRACKETS.length - 1 && (
            <div className="connector">
              {i < currentBracketId && (
                <motion.div
                  className="connector-fill"
                  initial={{ width: 0 }}
                  animate={{ width: "100%" }}
                  transition={{ duration: 0.5, delay: i * 0.08 + 0.2, ease: "easeOut" }}
                />
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
