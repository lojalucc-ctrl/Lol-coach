import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

/**
 * Tela de "loading especial" descrita em PROJECT_LOG.md ("ONBOARDING -
 * EXPERIENCIA DE UI/UX"): em vez de um spinner genérico parado, o texto
 * vai trocando em sequência para dar sensação de trabalho real sendo
 * feito, enquanto a Riot API é consultada de verdade em segundo plano.
 */
const DEFAULT_MESSAGES = [
  "Buscando sua conta na Riot…",
  "Calculando seu elo atual…",
  "Lendo suas partidas recentes…",
  "Descobrindo suas rotas e campeões favoritos…",
];

interface Props {
  messages?: string[];
  intervalMs?: number;
}

export default function OnboardingLoading({ messages = DEFAULT_MESSAGES, intervalMs = 1400 }: Props) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setIndex((prev) => Math.min(prev + 1, messages.length - 1));
    }, intervalMs);
    return () => clearInterval(id);
  }, [messages.length, intervalMs]);

  return (
    <div className="card" style={{ textAlign: "center", padding: "60px 20px" }}>
      <div className="spinner" />
      <AnimatePresence mode="wait">
        <motion.p
          key={index}
          className="onboarding-loading-text"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.3 }}
        >
          {messages[index]}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}
