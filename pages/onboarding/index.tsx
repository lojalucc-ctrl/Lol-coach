import { useEffect, useState, type ChangeEvent } from "react";
import { useRouter } from "next/router";
import { motion, AnimatePresence } from "framer-motion";
import OnboardingLoading from "../../components/OnboardingLoading";
import OnboardingFlash from "../../components/OnboardingFlash";
import { REGIONS } from "../../lib/riotApi";
import { BRACKETS } from "../../lib/businessRules";
import { calcularRitmoSaudavel } from "../../lib/onboardingService";
import { apiPost, ensureCsrfCookie } from "../../lib/apiClient";
import type { OnboardingFlashData, Role } from "../../lib/types";

type Step = "checking" | "riotId" | "loadingRiot" | "flash" | "role" | "objetivo" | "tempo" | "saving";

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: "TOP", label: "Topo" },
  { value: "JUNGLE", label: "Selva" },
  { value: "MIDDLE", label: "Meio" },
  { value: "BOTTOM", label: "Atirador" },
  { value: "UTILITY", label: "Suporte" },
];

/**
 * Fluxo de onboarding — ver REFACTOR_PLAN.md (seção 3) e PROJECT_LOG.md
 * para o histórico completo das decisões. 4 perguntas: Riot ID (busca
 * automática via API, sem pedir mais nada que ela já responda), rota
 * main, objetivo de elo, tempo disponível.
 *
 * Serve dois casos, com a MESMA lógica de perguntas (ver
 * PROJECT_LOG.md, "MULTIPLAS CONTAS DE LOL POR USUARIO"):
 *   - Primeira conta do usuário (?modo ausente): protegida por sessão,
 *     redireciona para /login se não autenticado, e para "/" se o
 *     onboarding já foi concluído antes.
 *   - Adicionar outra conta (?modo=adicionar): não redireciona mesmo que
 *     o onboarding já tenha sido concluído — é assim que o seletor de
 *     contas do dashboard manda o usuário pra cá de novo.
 */
export default function Onboarding() {
  const router = useRouter();
  const isAddingAccount = router.query.modo === "adicionar";

  const [step, setStep] = useState<Step>("checking");
  const [error, setError] = useState<string | null>(null);
  const [ddragonVersion, setDdragonVersion] = useState("14.24.1");

  // Etapa 1 — Riot ID
  const [gameName, setGameName] = useState("");
  const [tagLine, setTagLine] = useState("");
  const [platformIdx, setPlatformIdx] = useState(0);
  const [flash, setFlash] = useState<OnboardingFlashData | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);

  // Etapa 2, 3, 4
  const [mainRole, setMainRole] = useState<Role | null>(null);
  const [objetivoBracketId, setObjetivoBracketId] = useState<number | null>(null);
  const [horasSemana, setHorasSemana] = useState(5);

  useEffect(() => {
    if (!router.isReady) return;
    ensureCsrfCookie();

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
        if (body.onboardingCompleted && !isAddingAccount) {
          router.replace("/");
          return;
        }
        setStep("riotId");
      })
      .catch(() => router.replace("/login"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  async function handleSubmitRiotId() {
    setError(null);
    if (!gameName.trim() || !tagLine.trim()) {
      setError("Preencha seu nickname e sua tag.");
      return;
    }

    setStep("loadingRiot");
    const res = await apiPost("/api/onboarding/riot-id", {
      gameName: gameName.trim(),
      tagLine: tagLine.trim(),
      platform: REGIONS[platformIdx].platform,
    });

    if (!res.ok) {
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      setError(res.data?.error ?? "Não foi possível encontrar essa conta.");
      setStep("riotId");
      return;
    }

    setAccountId(res.data.accountId);
    setFlash(res.data.flash);
    setStep("flash");
  }

  async function handleFinishOnboarding() {
    if (!mainRole || objetivoBracketId === null || !accountId) return;
    setError(null);
    setStep("saving");

    const bracket = BRACKETS[objetivoBracketId];
    const eloObjetivo = bracket.tiers[bracket.tiers.length - 1];
    const tempoDisponivelMinSemana = horasSemana * 60;

    const res = await apiPost("/api/onboarding/complete", {
      accountId,
      mainRole,
      eloObjetivo,
      tempoDisponivelMinSemana,
    });

    if (!res.ok) {
      setError(res.data?.error ?? "Erro ao salvar seu perfil.");
      setStep("tempo");
      return;
    }

    router.replace("/");
  }

  const ritmoPreview = calcularRitmoSaudavel(horasSemana * 60);

  if (step === "checking") {
    return (
      <div className="container-app flex items-center justify-center min-h-screen">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="onboarding-shell">
      <AnimatePresence mode="wait">
        {step === "riotId" && (
          <motion.div key="riotId" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}>
            <div className="card">
              <div className="onboarding-step-label">{isAddingAccount ? "Nova conta" : "Vamos te conhecer"}</div>
              <div className="hero-title text-xl md:text-2xl mb-2">
                Qual é o <span className="accent">Riot ID</span> {isAddingAccount ? "dessa conta?" : "que você quer treinar?"}
              </div>
              <div className="desc">
                Com isso já buscamos seu elo, suas rotas e seus campeões direto na Riot API — sem
                precisar preencher mais nada manualmente.
              </div>

              <div className="field">
                <label>Riot ID</label>
                <div className="riotid-row">
                  <input
                    value={gameName}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setGameName(e.target.value)}
                    placeholder="NomeDeInvocador"
                    autoFocus
                  />
                  <span>#</span>
                  <input value={tagLine} onChange={(e: ChangeEvent<HTMLInputElement>) => setTagLine(e.target.value)} placeholder="BR1" />
                </div>
              </div>

              <div className="field">
                <label>Região / servidor</label>
                <select value={platformIdx} onChange={(e: ChangeEvent<HTMLSelectElement>) => setPlatformIdx(Number(e.target.value))}>
                  {REGIONS.map((r, i) => (
                    <option value={i} key={r.platform}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <motion.button whileTap={{ scale: 0.97 }} className="btn btn-primary" onClick={handleSubmitRiotId}>
                Buscar minha conta →
              </motion.button>

              {isAddingAccount && (
                <button className="reset-link" style={{ marginTop: 14 }} onClick={() => router.push("/")}>
                  Cancelar e voltar para o dashboard
                </button>
              )}

              <AnimatePresence>
                {error && (
                  <motion.div className="status-box error" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}

        {step === "loadingRiot" && (
          <motion.div key="loadingRiot" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <OnboardingLoading />
          </motion.div>
        )}

        {step === "flash" && flash && (
          <motion.div key="flash" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <OnboardingFlash flash={flash} ddragonVersion={ddragonVersion} onDone={() => setStep("role")} />
          </motion.div>
        )}

        {step === "role" && (
          <motion.div key="role" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}>
            <div className="card">
              <div className="onboarding-step-label">Pergunta 2 de 4</div>
              <div className="hero-title text-xl md:text-2xl mb-4">
                Qual rota você quer ser <span className="accent">main</span> nessa conta?
              </div>
              <div className="choice-grid">
                {ROLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    className={`choice-btn ${mainRole === opt.value ? "selected" : ""}`}
                    onClick={() => setMainRole(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <motion.button
                whileTap={{ scale: 0.97 }}
                className="btn btn-primary"
                disabled={!mainRole}
                onClick={() => setStep("objetivo")}
              >
                Continuar →
              </motion.button>
            </div>
          </motion.div>
        )}

        {step === "objetivo" && (
          <motion.div key="objetivo" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}>
            <div className="card">
              <div className="onboarding-step-label">Pergunta 3 de 4</div>
              <div className="hero-title text-xl md:text-2xl mb-4">
                Até onde você quer <span className="accent">chegar</span> com essa conta?
              </div>
              <div className="choice-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
                {BRACKETS.map((b) => (
                  <button
                    key={b.id}
                    className={`choice-btn ${objetivoBracketId === b.id ? "selected" : ""}`}
                    onClick={() => setObjetivoBracketId(b.id)}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <motion.button
                whileTap={{ scale: 0.97 }}
                className="btn btn-primary"
                disabled={objetivoBracketId === null}
                onClick={() => setStep("tempo")}
              >
                Continuar →
              </motion.button>
            </div>
          </motion.div>
        )}

        {step === "tempo" && (
          <motion.div key="tempo" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}>
            <div className="card">
              <div className="onboarding-step-label">Pergunta 4 de 4</div>
              <div className="hero-title text-xl md:text-2xl mb-4">
                Quanto tempo você tem <span className="accent">disponível?</span>
              </div>
              <div className="desc">Quantas horas por semana você consegue dedicar a treinar essa conta.</div>

              <div className="slider-row">
                <input
                  type="range"
                  min={1}
                  max={20}
                  value={horasSemana}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setHorasSemana(Number(e.target.value))}
                />
                <div className="slider-val">{horasSemana}h/sem</div>
              </div>

              <div className="dream-result" style={{ marginBottom: 20 }}>
                Para você não cansar e desistir, vamos começar com um ritmo sugerido de{" "}
                <b>{(ritmoPreview / 60).toFixed(1)}h/semana</b> — ajustamos automaticamente para um ritmo sustentável.
              </div>

              <motion.button whileTap={{ scale: 0.97 }} className="btn btn-primary" onClick={handleFinishOnboarding}>
                {isAddingAccount ? "Adicionar conta →" : "Concluir cadastro →"}
              </motion.button>

              <AnimatePresence>
                {error && (
                  <motion.div className="status-box error" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}

        {step === "saving" && (
          <motion.div key="saving" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="card" style={{ textAlign: "center", padding: "60px 20px" }}>
            <div className="spinner" />
            <p className="text-dim-small">Montando seu perfil de coaching…</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
