import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import { motion, AnimatePresence } from "framer-motion";
import EloLadder from "../components/EloLadder";
import MetricBars from "../components/MetricBars";
import DiagnosticoChips from "../components/DiagnosticoChips";
import PlanoTreino from "../components/PlanoTreino";
import SimulacaoSonho from "../components/SimulacaoSonho";
import Gamificacao from "../components/Gamificacao";
import HistoricoPartidas from "../components/HistoricoPartidas";
import ProgressoChart from "../components/ProgressoChart";
import AnimatedCounter from "../components/AnimatedCounter";
import AccountSwitcher from "../components/AccountSwitcher";
import CoachAIPanel from "../components/CoachAIPanel";
import GoalAchievedBanner from "../components/GoalAchievedBanner";
import SummonerAvatar from "../components/SummonerAvatar";
import TiltAlertBalloon from "../components/TiltAlertBalloon";
import Sidebar, { SidebarIcons } from "../components/Sidebar";
import { getChampionSplashUrl } from "../lib/riotAssets";
import { topByFrequency } from "../lib/onboardingService";
import BrandLogo from "../components/BrandLogo";
import {
  getBenchmark,
  getNextBenchmark,
  aggregate,
  buildGaps,
  buildTrainingPlan,
  diagnoseChips,
  mostFrequentRole,
  adjustedTarget,
  mergeRealBenchmark,
  type EliteBenchmarkData,
} from "../lib/businessRules";
import { getPlanLimits, type Plan } from "../lib/planGate";
import { tierLabel } from "../lib/metricMeta";
import type { AccountInfo, NormalizedMatch, RankInfo, Role, RiotAccount } from "../lib/types";
import { demoAccount, demoRank, demoMatches } from "../lib/demoData";
import { apiPost, ensureCsrfCookie } from "../lib/apiClient";

type Screen = "loading" | "dashboard" | "error";

interface AnalyzeState {
  account: AccountInfo;
  rank: RankInfo | null;
  matches: NormalizedMatch[];
  eliteBenchmark?: EliteBenchmarkData | null;
  goalAchieved?: { previousGoalLabel: string; newGoalLabel: string } | null;
  tiltSignal?: { active: boolean; streak: number };
}

interface Session {
  email: string;
  displayName: string;
  plan: Plan;
}

const stagger = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.09 } },
};
const cardVariant = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: "easeOut" } },
};

/**
 * Dashboard do coach — desde a refatoração do perfil único (ver
 * PROJECT_LOG.md e REFACTOR_PLAN.md) não existe mais nenhum formulário
 * para digitar o Riot ID de qualquer jogador aqui: a conta já foi
 * vinculada uma vez no onboarding (/onboarding), e esta tela sempre busca
 * os dados de quem está logado, automaticamente, via GET /api/coach/analyze.
 */
export default function Home() {
  const router = useRouter();

  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [upgrading, setUpgrading] = useState(false);
  // Fallback já preenchido — nunca fica sem versão nenhuma enquanto a
  // busca real (mais atualizada) não volta, ver pages/api/ddragon-version.ts.
  const [ddragonVersion, setDdragonVersion] = useState("14.24.1");
  const [dashboardTab, setDashboardTab] = useState<"visao" | "treino" | "progresso" | "partidas">("visao");

  const [screen, setScreen] = useState<Screen>("loading");
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AnalyzeState | null>(null);
  const [showingDemo, setShowingDemo] = useState(false);

  const [accounts, setAccounts] = useState<RiotAccount[]>([]);
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    const res = await fetch("/api/accounts/list");
    if (!res.ok) return;
    const body = await res.json();
    setAccounts(body.accounts ?? []);
    setActiveAccountId(body.activeAccountId ?? null);
  }, []);

  const loadDashboard = useCallback(async () => {
    setScreen("loading");
    setError(null);
    setShowingDemo(false);

    const res = await fetch("/api/coach/analyze");
    const body = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      if (body?.onboardingRequired) {
        router.replace("/onboarding");
        return;
      }
      setError(body?.error ?? "Não foi possível carregar sua análise agora.");
      setScreen("error");
      return;
    }

    setData(body);
    setScreen("dashboard");
  }, [router]);

  useEffect(() => {
    ensureCsrfCookie();

    // Busca a versão do patch em paralelo — não bloqueia o resto do
    // carregamento, e já tem um fallback preenchido (ver useState acima)
    // caso essa busca demore ou falhe.
    fetch("/api/ddragon-version")
      .then((res) => res.json())
      .then((body) => body?.version && setDdragonVersion(body.version))
      .catch(() => {});

    fetch("/api/auth/me")
      .then(async (res) => {
        if (!res.ok) {
          router.replace("/login");
          return;
        }
        const body = await res.json();
        if (!body.onboardingCompleted) {
          router.replace("/onboarding");
          return;
        }
        setSession(body);
        setSessionLoading(false);
        loadDashboard();
        loadAccounts();
      })
      .catch(() => router.replace("/login"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSwitchAccount(accountId: string) {
    const res = await apiPost("/api/accounts/switch", { accountId });
    if (res.ok) {
      setActiveAccountId(accountId);
      await loadDashboard();
      await loadAccounts();
    }
  }

  function handleAddAccount() {
    router.push("/onboarding?modo=adicionar");
  }

  async function handleLogout() {
    await apiPost("/api/auth/logout");
    router.push("/login");
  }

  async function handleUpgrade() {
    setUpgrading(true);
    try {
      const res = await apiPost("/api/billing/upgrade");
      if (res.ok) {
        setSession((prev) => (prev ? { ...prev, plan: res.data.plan } : prev));
      }
    } finally {
      setUpgrading(false);
    }
  }

  function handleShowDemo() {
    setError(null);
    setData({ account: demoAccount, rank: demoRank, matches: demoMatches });
    setShowingDemo(true);
    setScreen("dashboard");
  }

  const plan: Plan = session?.plan ?? "free";

  const derived = useMemo(() => {
    if (!data) return null;
    const mainRole = mostFrequentRole(data.matches) as Role;
    const tier = data.rank?.tier ?? "IRON";
    const currentBracket = getBenchmark(tier);
    // Se o próximo elo do usuário for o topo (Mestre+) e já tivermos dado
    // real coletado pra rota dele, os cálculos abaixo passam a usar esse
    // número medido em vez da estimativa — ver
    // lib/businessRules.ts::mergeRealBenchmark para a regra completa.
    const nextBracket = mergeRealBenchmark(getNextBenchmark(tier), data.eliteBenchmark ?? null);
    const agg = aggregate(data.matches);
    const gaps = buildGaps(agg, nextBracket, mainRole);
    const maxGoals = getPlanLimits(plan).maxTrainingGoals;
    const trainingPlan = buildTrainingPlan(gaps, agg, nextBracket, mainRole, maxGoals);
    const chips = diagnoseChips(gaps);
    const csTargetForChart = adjustedTarget(nextBracket, mainRole, "csMin");
    return { mainRole, currentBracket, nextBracket, agg, gaps, plan: trainingPlan, chips, csTargetForChart };
  }, [data, plan]);

  const winrate = data?.rank
    ? Math.round((data.rank.wins / Math.max(1, data.rank.wins + data.rank.losses)) * 100)
    : 0;

  if (sessionLoading) {
    return (
      <div className="container-app flex items-center justify-center min-h-screen">
        <div className="spinner" />
      </div>
    );
  }

  const championMaisJogado = data?.matches?.length ? topByFrequency(data.matches.map((m) => m.champion), 1)[0]?.value : null;

  const sidebarItems = [
    { id: "visao", label: "Visão Geral", icon: SidebarIcons.visaoGeral, active: dashboardTab === "visao", onClick: () => setDashboardTab("visao") },
    { id: "treino", label: "Treino", icon: SidebarIcons.treino, active: dashboardTab === "treino", onClick: () => setDashboardTab("treino") },
    { id: "progresso", label: "Progresso", icon: SidebarIcons.progresso, active: dashboardTab === "progresso", onClick: () => setDashboardTab("progresso") },
    { id: "partidas", label: "Partidas", icon: SidebarIcons.partidas, active: dashboardTab === "partidas", onClick: () => setDashboardTab("partidas") },
    { id: "trilha", label: "Trilha", icon: SidebarIcons.trilha, active: false, onClick: () => router.push("/trilha") },
    { id: "config", label: "Config.", icon: SidebarIcons.config, active: false, onClick: () => router.push("/settings") },
  ];

  return (
    <div>
      <motion.div
        className="topbar"
        style={{ maxWidth: 1400, margin: "0 auto", padding: "16px 32px 16px" }}
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <BrandLogo height={40} />
        <div>
          <h1 className="sr-only">LoL Coach</h1>
          <div className="sub">
            Painel do Coach · {session?.displayName} ·{" "}
            <span style={{ textTransform: "uppercase", color: plan === "paid" ? "var(--teal)" : "var(--text-dim)" }}>
              {plan === "paid" ? "Pago" : "Free"}
            </span>
          </div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 10 }}>
          {plan === "free" && (
            <button className="btn-small" onClick={handleUpgrade} disabled={upgrading}>
              {upgrading ? "Processando…" : "⚡ Fazer upgrade (mock)"}
            </button>
          )}
          <button className="icon-btn" title="Segurança" onClick={() => router.push("/settings")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
            </svg>
          </button>
          <button className="icon-btn" title="Sair" onClick={handleLogout}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
          </button>
        </div>
      </motion.div>

      <div className="app-shell">
        {screen === "dashboard" && data && derived && <Sidebar items={sidebarItems} />}

        <div className="app-main">
          <div className="app-main-inner">
      <AnimatePresence mode="wait">
        {screen === "loading" && (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="card"
            style={{ textAlign: "center", padding: "60px 20px" }}
          >
            <div className="spinner" />
            <p className="text-dim-small">Buscando suas partidas mais recentes na Riot API…</p>
          </motion.div>
        )}

        {screen === "error" && (
          <motion.div
            key="error"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
          >
            <div className="card">
              <div className="hero-title text-xl md:text-2xl mb-2">
                Não deu para carregar <span className="accent">sua análise agora</span>
              </div>
              <div className="status-box error">{error}</div>
              <motion.button whileTap={{ scale: 0.97 }} className="btn btn-primary" style={{ marginTop: 16 }} onClick={loadDashboard}>
                Tentar de novo
              </motion.button>
              <div className="divider-or">ou</div>
              <motion.button whileTap={{ scale: 0.97 }} className="btn btn-ghost" onClick={handleShowDemo}>
                Ver com dados de demonstração →
              </motion.button>
            </div>
          </motion.div>
        )}

        {screen === "dashboard" && data && derived && (
          <motion.div key="dashboard" variants={stagger} initial="hidden" animate="visible" exit={{ opacity: 0 }}>
            {data.goalAchieved && (
              <GoalAchievedBanner
                previousGoalLabel={data.goalAchieved.previousGoalLabel}
                newGoalLabel={data.goalAchieved.newGoalLabel}
              />
            )}

            <motion.div className="dash-header" variants={cardVariant}>
              <div className="dash-id">
                <SummonerAvatar profileIconId={data.account.profileIconId} ddragonVersion={ddragonVersion} gameName={data.account.gameName} />
                <div>
                  <h2>{data.account.gameName} #{data.account.tagLine}</h2>
                  <div className="sub">
                    Nível {data.account.level} · Rota principal: {derived.mainRole} · {data.matches.length} partidas
                    {showingDemo && " · dados de demonstração"}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                {!showingDemo && accounts.length > 0 && (
                  <AccountSwitcher
                    accounts={accounts}
                    activeAccountId={activeAccountId}
                    onSwitch={handleSwitchAccount}
                    onAddAccount={handleAddAccount}
                  />
                )}
                <div className="rank-pill">
                  {data.rank ? (
                    <>
                      <span className="tier">{tierLabel(data.rank.tier)} {data.rank.division}</span>
                      <span className="lp"><AnimatedCounter value={data.rank.lp} /> PDL</span>
                      <span className="wr">
                        {data.rank.wins}V {data.rank.losses}D · <AnimatedCounter value={winrate} suffix="%" />
                      </span>
                    </>
                  ) : (
                    <span className="tier">Sem elo (Solo/Duo)</span>
                  )}
                </div>
                {!showingDemo && (
                  <button className="reset-link" onClick={loadDashboard}>Atualizar análise</button>
                )}
              </div>
            </motion.div>

            {championMaisJogado && (
              <div
                className="hero-banner"
                style={{ backgroundImage: `url(${getChampionSplashUrl(championMaisJogado)})` }}
              >
                <div className="hero-banner-content">
                  <div className="text-dim-small" style={{ color: "var(--gold-bright)", marginBottom: 4 }}>
                    Seu campeão mais jogado
                  </div>
                  <h2 style={{ fontSize: 26 }}>{championMaisJogado}</h2>
                </div>
              </div>
            )}

            {dashboardTab === "visao" && (
              <>
                <motion.div className="card" variants={cardVariant}>
                  <h2>Trilha de Elo</h2>
                  <div className="trilha-labels">
                    <span>Elo atual: <b>{derived.currentBracket.label}</b></span>
                    <span>
                      Próximo alvo: <b>{derived.nextBracket.label}</b>
                      {derived.nextBracket.isReal && (
                        <span
                          title={`Meta calculada a partir de ${derived.nextBracket.amostras} partidas reais de jogadores de elite, não estimativa.`}
                          style={{ marginLeft: 8, fontSize: 11, color: "var(--teal)", textTransform: "uppercase", letterSpacing: 0.5 }}
                        >
                          ● dado real
                        </span>
                      )}
                    </span>
                  </div>
                  <EloLadder currentBracketId={derived.currentBracket.id} />
                  <MetricBars gaps={derived.gaps} />
                </motion.div>

                <motion.div className="card" variants={cardVariant}>
                  <h2>Diagnóstico automático</h2>
                  <DiagnosticoChips chips={derived.chips} />
                </motion.div>
              </>
            )}

            {dashboardTab === "treino" && (
              <>
                <motion.div className="card" variants={cardVariant}>
                  <h2>Plano de treino semanal</h2>
                  <div className="desc">
                    Plano {plan === "free" ? "Free" : "Pago"}: até {getPlanLimits(plan).maxTrainingGoals} meta(s) prioritária(s).
                    {plan === "free" && " Faça upgrade para liberar mais metas ao mesmo tempo."}
                  </div>
                  <PlanoTreino plan={derived.plan} />
                </motion.div>

                <motion.div className="card" variants={cardVariant}>
                  <h2>Coach de IA</h2>
                  <CoachAIPanel tier={data.rank?.tier ?? "IRON"} />
                </motion.div>

                <motion.div className="card" variants={cardVariant}>
                  <h2>Simulação de sonho</h2>
                  <SimulacaoSonho topGap={derived.plan[0] ?? null} />
                </motion.div>
              </>
            )}

            {dashboardTab === "progresso" && (
              <>
                <motion.div className="card" variants={cardVariant}>
                  <h2>Progresso &amp; gamificação</h2>
                  <Gamificacao gaps={derived.gaps} matches={data.matches} />
                </motion.div>

                {derived.mainRole !== "UTILITY" && (
                  <motion.div className="card" variants={cardVariant}>
                    <h2>Evolução do CS/min</h2>
                    <ProgressoChart matches={data.matches} csTarget={derived.csTargetForChart} />
                  </motion.div>
                )}
              </>
            )}

            {dashboardTab === "partidas" && (
              <motion.div className="card" variants={cardVariant}>
                <h2>Histórico de partidas</h2>
                <HistoricoPartidas matches={data.matches} targetBenchmark={derived.nextBracket} ddragonVersion={ddragonVersion} />
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {screen === "dashboard" && data?.tiltSignal?.active && <TiltAlertBalloon streak={data.tiltSignal.streak} />}
          </div>
        </div>
      </div>
    </div>
  );
}
