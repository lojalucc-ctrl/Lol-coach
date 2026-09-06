import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/router";
import { motion, AnimatePresence } from "framer-motion";
import { validateEmail, validatePassword, PASSWORD_MIN_LENGTH } from "../lib/validation";
import PasswordInput from "../components/PasswordInput";
import Turnstile from "../components/Turnstile";
import BrandLogo from "../components/BrandLogo";
import { apiPost, ensureCsrfCookie } from "../lib/apiClient";

type Mode = "login" | "signup";

// Arte de fundo do painel visual — Data Dragon é a API oficial de assets
// da Riot, uso de splash art por terceiros é explicitamente permitido
// (ver seção "Legal Jibber Jabber" já discutida). Mesmo padrão visual da
// tela de login da Mobalytics: arte de campeão + gradiente escuro por cima.
const AUTH_SPLASH_URL = "https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Jinx_0.jpg";

function MailIcon() {
  return (
    <svg className="field-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 6-10 7L2 6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg className="field-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

/**
 * Tela única com dois modos (login/cadastro) — reaproveita exatamente as
 * mesmas funções de validação do backend (lib/validation.ts). Isso é o
 * "encaixe de peças" descrito na seção 11.6 do documento de planejamento:
 * a validação nasceu isolada antes mesmo de existir esta tela, e agora só
 * é chamada aqui — sem duplicar a regra em dois lugares que podem divergir.
 *
 * Layout dividido (arte + formulário) inspirado na tela de Sign In da
 * Mobalytics — ver DESIGN_SYSTEM.md para a análise completa que embasou
 * essa reformulação visual.
 */
export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverErrorCode, setServerErrorCode] = useState<string | null>(null);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | undefined>(undefined);
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [verifyingTwoFactor, setVerifyingTwoFactor] = useState(false);

  useEffect(() => {
    ensureCsrfCookie();
  }, []);

  const emailCheck = validateEmail(email);
  const passwordCheck = validatePassword(password);
  const nameOk = mode === "login" || displayName.trim().length >= 2;
  const formValid = emailCheck.valid && passwordCheck.valid && nameOk;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    setServerError(null);
    setServerErrorCode(null);
    if (!formValid) return;

    setSubmitting(true);
    const url = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
    const body =
      mode === "login" ? { email, password } : { displayName, email, password, captchaToken };
    const res = await apiPost(url, body);
    setSubmitting(false);

    if (!res.ok) {
      setServerError(res.data?.error ?? "Erro inesperado.");
      setServerErrorCode(res.data?.code ?? null);
      return;
    }

    if (mode === "signup" && res.data.needsEmailConfirmation) {
      setAwaitingConfirmation(res.data.email);
      return;
    }

    if (mode === "login" && res.data.needsTwoFactor) {
      setPendingToken(res.data.pendingToken);
      return;
    }

    router.push("/");
  }

  async function handleVerifyTwoFactor(e: FormEvent) {
    e.preventDefault();
    setServerError(null);
    if (!pendingToken || !twoFactorCode.trim()) return;

    setVerifyingTwoFactor(true);
    const res = await apiPost("/api/auth/verify-2fa", { pendingToken, code: twoFactorCode.trim() });
    setVerifyingTwoFactor(false);

    if (!res.ok) {
      setServerError(res.data?.error ?? "Código inválido.");
      return;
    }
    router.push("/");
  }

  return (
    <div className="auth-split">
      {/* Painel visual — só aparece em telas largas (lg+), igual o padrão
          de referência (o formulário sozinho preenche a tela toda no mobile). */}
      <div className="auth-split-visual" style={{ backgroundImage: `url(${AUTH_SPLASH_URL})` }}>
        <div className="flex items-center gap-3">
          <BrandLogo height={40} />
          <div className="text-xs text-text-dim mt-0.5">Analytics para jogadores de LoL</div>
        </div>

        <div>
          <h2 className="hero-title text-2xl md:text-3xl mb-2">
            Suba de elo <span className="accent">com dados de verdade</span>
          </h2>
          <p className="text-sm text-text-dim max-w-xs">
            Sua Trilha de Elo compara suas métricas com o padrão real do próximo elo — e te diz
            exatamente o que treinar essa semana.
          </p>
        </div>
      </div>

      {/* Painel do formulário */}
      <div className="auth-split-form">
        <motion.div
          className="w-full max-w-md"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <div className="flex flex-col items-center mb-6 lg:hidden">
            <BrandLogo height={56} className="mb-3" />
            <h1 className="sr-only">LoL Coach</h1>
            <div className="sub">Sua trilha até o próximo elo</div>
          </div>

          <div className="card">
            {pendingToken ? (
              <motion.form
                onSubmit={handleVerifyTwoFactor}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center py-2"
              >
                <h2 className="mb-2">🔐 Verificação em duas etapas</h2>
                <p className="text-dim-small mb-4">
                  Digite o código do seu app autenticador (ou um código de recuperação).
                </p>
                <div className="field text-left">
                  <input
                    value={twoFactorCode}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setTwoFactorCode(e.target.value)}
                    placeholder="000000"
                    className="mono text-center"
                    style={{ fontSize: 22, letterSpacing: "0.3em" }}
                    autoFocus
                  />
                </div>

                {serverError && <div className="status-box error">{serverError}</div>}

                <motion.button whileTap={{ scale: 0.97 }} type="submit" className="btn btn-primary mt-2" disabled={verifyingTwoFactor}>
                  {verifyingTwoFactor ? "Verificando…" : "Confirmar"}
                </motion.button>
                <button
                  type="button"
                  className="reset-link mt-3"
                  onClick={() => { setPendingToken(null); setTwoFactorCode(""); setServerError(null); }}
                >
                  Voltar para o login
                </button>
              </motion.form>
            ) : awaitingConfirmation ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center py-2"
              >
                <h2 className="mb-2">📬 Confirme seu e-mail</h2>
                <p className="text-dim-small mb-1">
                  Mandamos um link de confirmação para <b style={{ color: "var(--gold-bright)" }}>{awaitingConfirmation}</b>.
                </p>
                <p className="text-dim-small mb-4">
                  Clique no link para ativar sua conta — depois disso você já entra normalmente.
                  Confira também a caixa de spam.
                </p>
                <button
                  className="btn-small"
                  onClick={() => { setAwaitingConfirmation(null); setMode("login"); }}
                >
                  Voltar para o login
                </button>
              </motion.div>
            ) : (
            <>
            <div className="tabs-underline">
              <button
                type="button"
                onClick={() => { setMode("login"); setServerError(null); setServerErrorCode(null); setTouched(false); }}
                className={mode === "login" ? "active" : ""}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => { setMode("signup"); setServerError(null); setServerErrorCode(null); setTouched(false); }}
                className={mode === "signup" ? "active" : ""}
              >
                Criar conta
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <AnimatePresence mode="wait">
                {mode === "signup" && (
                  <motion.div
                    key="displayName"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="field"
                  >
                    <label>Nome de exibição</label>
                    <input
                      value={displayName}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => setDisplayName(e.target.value)}
                      placeholder="Como podemos te chamar"
                    />
                    {touched && !nameOk && (
                      <div className="helper" style={{ color: "var(--red)" }}>Precisa ter pelo menos 2 caracteres.</div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="field">
                <label>E-mail</label>
                <div className="field-icon-wrap">
                  <MailIcon />
                  <input
                    type="email"
                    value={email}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                    placeholder="voce@exemplo.com"
                  />
                </div>
                {touched && !emailCheck.valid && (
                  <div className="helper" style={{ color: "var(--red)" }}>{emailCheck.errors[0]}</div>
                )}
              </div>

              <div className="field">
                <label>Senha</label>
                <div className="field-icon-wrap">
                  <LockIcon />
                  <PasswordInput
                    value={password}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                    placeholder={mode === "signup" ? `Mínimo de ${PASSWORD_MIN_LENGTH} caracteres` : "Sua senha"}
                  />
                </div>
                {mode === "signup" && (
                  <div className="helper">
                    Priorizamos comprimento, não complexidade — não precisa de maiúscula, número
                    ou símbolo obrigatório (ver seção 11.1 do documento de planejamento).
                  </div>
                )}
                {touched && !passwordCheck.valid && (
                  <div className="helper" style={{ color: "var(--red)" }}>{passwordCheck.errors[0]}</div>
                )}
              </div>

              {mode === "login" && (
                <div className="text-right mb-3">
                  <button
                    type="button"
                    className="reset-link"
                    onClick={() => router.push("/forgot-password")}
                  >
                    Esqueci minha senha
                  </button>
                </div>
              )}

              {mode === "signup" && <Turnstile onToken={setCaptchaToken} />}

              {mode === "signup" && (
                <p className="text-dim-small mb-3">
                  Ao criar sua conta, você concorda com nossos{" "}
                  <a href="/termos" target="_blank" rel="noopener" style={{ textDecoration: "underline" }}>
                    Termos de Uso
                  </a>{" "}
                  e nossa{" "}
                  <a href="/privacidade" target="_blank" rel="noopener" style={{ textDecoration: "underline" }}>
                    Política de Privacidade
                  </a>.
                </p>
              )}

              <AnimatePresence>
                {serverError && (
                  <motion.div
                    className="status-box error"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    {serverError}
                    {serverErrorCode === "email_already_exists" && (
                      <div style={{ marginTop: 10 }}>
                        <button
                          type="button"
                          className="reset-link"
                          onClick={() => router.push("/forgot-password")}
                        >
                          Esqueci minha senha →
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              <motion.button
                type="submit"
                whileTap={{ scale: 0.97 }}
                className="btn btn-primary mt-2"
                disabled={submitting}
              >
                {submitting ? "Aguarde…" : mode === "login" ? "Entrar" : "Criar minha conta"}
              </motion.button>
            </form>
            </>
            )}
          </div>

          <p className="text-center text-dim-small mt-4">
            Contas confirmadas por e-mail de verdade, via Supabase Auth.
          </p>
        </motion.div>
      </div>
    </div>
  );
}
