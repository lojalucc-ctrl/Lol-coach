import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { motion, AnimatePresence } from "framer-motion";
import BrandLogo from "../components/BrandLogo";
import Sidebar, { SidebarIcons } from "../components/Sidebar";
import MapaInterativo from "../components/MapaInterativo";
import { ensureCsrfCookie, apiGet } from "../lib/apiClient";
import { roleLabel } from "../lib/metricMeta";
import type { Role } from "../lib/types";
import type { NivelDaTrilha } from "../lib/knowledge";

const ROLES: Role[] = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"];

interface ProgressoItem {
  nivel: 1 | 2 | 3 | 4;
  concluido: boolean;
  pontuacaoQuiz: number | null;
  totalPerguntasQuiz: number | null;
}

/**
 * Trilha de Aprendizado — ver PROJECT_LOG.md ("TRILHA DE APRENDIZADO").
 * Diferente do protótipo original (skill tree com cadeado por quiz),
 * TODOS os níveis são sempre acessíveis aqui — pedido explícito do
 * usuário: jogador avançado não deveria precisar clicar em conteúdo de
 * fundamentos só pra chegar no avançado. O seletor de nível resolve isso
 * diretamente.
 */
export default function Trilha() {
  const router = useRouter();
  const [ddragonVersion, setDdragonVersion] = useState("14.24.1");
  const [role, setRole] = useState<Role>("MIDDLE");
  const [nivelAtivo, setNivelAtivo] = useState<1 | 2 | 3 | 4>(1);
  const [trilha, setTrilha] = useState<NivelDaTrilha[] | null>(null);
  const [progresso, setProgresso] = useState<ProgressoItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    ensureCsrfCookie();
    fetch("/api/ddragon-version")
      .then((res) => res.json())
      .then((body) => body?.version && setDdragonVersion(body.version))
      .catch(() => {});
    fetch("/api/auth/me")
      .then((res) => {
        if (!res.ok) router.replace("/login");
      })
      .catch(() => router.replace("/login"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setLoading(true);
    apiGet(`/api/trilha/${role}`).then((res) => {
      if (res.ok) {
        setTrilha(res.data.trilha);
        setProgresso(res.data.progresso);
      }
      setLoading(false);
    });
  }, [role]);

  const nivelSelecionado = trilha?.find((n) => n.nivel === nivelAtivo);
  const progressoNivel = progresso.find((p) => p.nivel === nivelAtivo);

  const sidebarItems = [
    { id: "visao", label: "Visão Geral", icon: SidebarIcons.visaoGeral, active: false, onClick: () => router.push("/") },
    { id: "treino", label: "Treino", icon: SidebarIcons.treino, active: false, onClick: () => router.push("/") },
    { id: "progresso", label: "Progresso", icon: SidebarIcons.progresso, active: false, onClick: () => router.push("/") },
    { id: "partidas", label: "Partidas", icon: SidebarIcons.partidas, active: false, onClick: () => router.push("/") },
    { id: "trilha", label: "Trilha", icon: SidebarIcons.trilha, active: true, onClick: () => {} },
    { id: "config", label: "Config.", icon: SidebarIcons.config, active: false, onClick: () => router.push("/settings") },
  ];

  return (
    <div>
      <div className="topbar" style={{ maxWidth: 1400, margin: "0 auto", padding: "16px 32px 16px" }}>
        <BrandLogo height={40} />
        <div>
          <div className="sub">Trilha de Aprendizado</div>
        </div>
      </div>

      <div className="app-shell">
        <Sidebar items={sidebarItems} />
        <div className="app-main">
          <div className="app-main-inner">
      {/* Seletor de rota — mais discreto que o menu principal de propósito
          (não é navegação de topo, é um filtro dentro desta tela). */}
      <div className="text-dim-small" style={{ marginTop: 20, marginBottom: 4 }}>Rota:</div>
      <div className="tabs-underline" style={{ marginTop: 0 }}>
        {ROLES.map((r) => (
          <button key={r} className={role === r ? "active" : ""} onClick={() => setRole(r)}>
            {roleLabel(r)}
          </button>
        ))}
      </div>

      {/* Seletor de nível — SEMPRE acessível, sem cadeado nenhum (ver
          comentário no topo do arquivo pro porquê dessa decisão). */}
      <div className="nivel-selector">
        {[1, 2, 3, 4].map((n) => {
          const info = trilha?.find((t) => t.nivel === n);
          const prog = progresso.find((p) => p.nivel === n);
          const isActive = nivelAtivo === n;
          return (
            <button key={n} className={`nivel-pill ${isActive ? "active" : ""}`} onClick={() => setNivelAtivo(n as 1 | 2 | 3 | 4)}>
              {prog?.concluido && <span className="nivel-pill-check">✓</span>}
              <span className="nivel-pill-num">Nível {n}</span>
              <span className="nivel-pill-title">{info?.titulo ?? "..."}</span>
            </button>
          );
        })}
      </div>
      <p className="text-dim-small" style={{ marginTop: -8, marginBottom: 16 }}>
        Já é avançado? Pule direto pro nível que te interessa — nenhum nível fica bloqueado aqui.
      </p>

      {loading && (
        <div style={{ textAlign: "center", padding: "40px 0" }}>
          <div className="spinner" />
        </div>
      )}

      <AnimatePresence mode="wait">
        {!loading && nivelSelecionado && (
          <motion.div key={nivelAtivo} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <p className="text-sm text-text-dim mb-4">{nivelSelecionado.tagline}</p>

            {nivelSelecionado.conceitos.length === 0 ? (
              <div className="card">
                <p className="text-sm text-text-dim">Ainda não temos conteúdo específico desse nível pra essa rota — em breve.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {nivelSelecionado.conceitos.map((c, i) => (
                  <motion.div key={c.id} className="card trilha-card" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}>
                    <div className="trilha-card-num">{i + 1}</div>
                    <div>
                      <h4 className="text-sm font-semibold mb-1">{c.titulo}</h4>
                      <p className="text-sm text-text-dim" style={{ lineHeight: 1.6 }}>{c.resumo}</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}

            {/* Mapa interativo aparece só no Nível 2 (Leitura de Jogo) — é
                onde faz sentido, mesmo lugar que estava no protótipo original. */}
            {nivelAtivo === 2 && (
              <div style={{ marginTop: 16 }}>
                <MapaInterativo ddragonVersion={ddragonVersion} />
              </div>
            )}

            {progressoNivel?.concluido && (
              <div className="text-dim-small" style={{ marginTop: 12 }}>
                ✓ Você já revisou este nível{progressoNivel.pontuacaoQuiz != null ? ` — ${progressoNivel.pontuacaoQuiz}/${progressoNivel.totalPerguntasQuiz} no autoteste` : ""}.
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
