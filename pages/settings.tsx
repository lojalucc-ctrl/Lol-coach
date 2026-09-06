import { useEffect, useState, type ChangeEvent } from "react";
import { useRouter } from "next/router";
import { motion, AnimatePresence } from "framer-motion";
import PasswordInput from "../components/PasswordInput";
import BrandLogo from "../components/BrandLogo";
import { apiPost, ensureCsrfCookie } from "../lib/apiClient";

type EnrollStep = "idle" | "showing_secret" | "showing_recovery_codes";

export default function SettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [totpEnabled, setTotpEnabled] = useState(false);

  const [enrollStep, setEnrollStep] = useState<EnrollStep>("idle");
  const [secret, setSecret] = useState("");
  const [otpauthUri, setOtpauthUri] = useState("");
  const [confirmCode, setConfirmCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [savedRecoveryCodes, setSavedRecoveryCodes] = useState(false);

  const [showDisableForm, setShowDisableForm] = useState(false);
  const [disablePassword, setDisablePassword] = useState("");

  const [showDeleteForm, setShowDeleteForm] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    ensureCsrfCookie();
    fetch("/api/security/2fa/status")
      .then(async (res) => {
        if (!res.ok) {
          router.replace("/login");
          return;
        }
        const body = await res.json();
        setTotpEnabled(body.enabled);
        setLoading(false);
      })
      .catch(() => router.replace("/login"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleStartEnroll() {
    setError(null);
    setBusy(true);
    const res = await apiPost("/api/security/2fa/enroll");
    setBusy(false);
    if (!res.ok) {
      setError(res.data?.error ?? "Erro ao iniciar configuração.");
      return;
    }
    setSecret(res.data.secret);
    setOtpauthUri(res.data.otpauthUri);
    setEnrollStep("showing_secret");
  }

  async function handleConfirmEnroll() {
    setError(null);
    if (!confirmCode.trim()) return;
    setBusy(true);
    const res = await apiPost("/api/security/2fa/confirm", { code: confirmCode.trim() });
    setBusy(false);
    if (!res.ok) {
      setError(res.data?.error ?? "Código inválido.");
      return;
    }
    setRecoveryCodes(res.data.recoveryCodes);
    setEnrollStep("showing_recovery_codes");
    setTotpEnabled(true);
  }

  function handleFinishEnroll() {
    setEnrollStep("idle");
    setConfirmCode("");
    setSecret("");
    setOtpauthUri("");
    setRecoveryCodes([]);
    setSavedRecoveryCodes(false);
  }

  async function handleDisable() {
    setError(null);
    if (!disablePassword) return;
    setBusy(true);
    const res = await apiPost("/api/security/2fa/disable", { password: disablePassword });
    setBusy(false);
    if (!res.ok) {
      setError(res.data?.error ?? "Não foi possível desativar.");
      return;
    }
    setTotpEnabled(false);
    setShowDisableForm(false);
    setDisablePassword("");
  }

  async function handleDeleteAccount() {
    setError(null);
    if (!deletePassword || deleteConfirmText !== "EXCLUIR") return;
    setBusy(true);
    const res = await apiPost("/api/account/delete", { password: deletePassword });
    setBusy(false);
    if (!res.ok) {
      setError(res.data?.error ?? "Não foi possível excluir a conta.");
      return;
    }
    router.push("/login");
  }

  if (loading) {
    return (
      <div className="container-app flex items-center justify-center min-h-screen">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="container-app">
      <div className="topbar">
        <BrandLogo height={40} />
        <div>
          <h1>Configurações de Segurança</h1>
          <div className="sub">Autenticação em duas etapas e gerenciamento da conta</div>
        </div>
        <button className="reset-link" style={{ marginLeft: "auto" }} onClick={() => router.push("/")}>
          Voltar ao painel
        </button>
      </div>

      {/* ---------------- 2FA ---------------- */}
      <div className="card">
        <h2>Autenticação em duas etapas (2FA)</h2>
        <div className="desc">
          Além da senha, pede um código do seu celular (Google Authenticator, Authy, 1Password,
          etc.) a cada login — mesmo que alguém descubra sua senha, não consegue entrar sem o
          código.
        </div>

        {enrollStep === "idle" && (
          <>
            {totpEnabled ? (
              <>
                <div className="status-box" style={{ background: "#0f1c11", border: "1px solid #1f5a2a", color: "#9fe0ab" }}>
                  ✅ 2FA está ativo na sua conta.
                </div>
                {!showDisableForm ? (
                  <button className="btn-small mt-3" onClick={() => setShowDisableForm(true)}>
                    Desativar 2FA
                  </button>
                ) : (
                  <div className="mt-3">
                    <div className="field">
                      <label>Confirme sua senha para desativar</label>
                      <PasswordInput
                        value={disablePassword}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setDisablePassword(e.target.value)}
                        placeholder="Sua senha atual"
                      />
                    </div>
                    <button className="btn btn-primary" style={{ background: "var(--red)" }} onClick={handleDisable} disabled={busy}>
                      {busy ? "Desativando…" : "Confirmar desativação"}
                    </button>
                    <button className="reset-link mt-2" onClick={() => { setShowDisableForm(false); setDisablePassword(""); setError(null); }}>
                      Cancelar
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button className="btn btn-primary" onClick={handleStartEnroll} disabled={busy}>
                {busy ? "Gerando…" : "Ativar 2FA"}
              </button>
            )}
          </>
        )}

        {enrollStep === "showing_secret" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <p className="text-dim-small mb-2">
              1. Abra seu app autenticador e adicione uma conta manualmente, colando este código:
            </p>
            <div className="status-box mono" style={{ wordBreak: "break-all", fontSize: 16, textAlign: "center" }}>
              {secret}
            </div>
            <p className="text-dim-small mt-3 mb-2">2. Digite o código de 6 dígitos que apareceu no app:</p>
            <div className="field">
              <input
                value={confirmCode}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setConfirmCode(e.target.value)}
                placeholder="000000"
                className="mono text-center"
                style={{ fontSize: 20, letterSpacing: "0.3em" }}
              />
            </div>
            {error && <div className="status-box error">{error}</div>}
            <button className="btn btn-primary" onClick={handleConfirmEnroll} disabled={busy}>
              {busy ? "Confirmando…" : "Confirmar e ativar"}
            </button>
            <button className="reset-link mt-2" onClick={handleFinishEnroll}>Cancelar</button>
          </motion.div>
        )}

        {enrollStep === "showing_recovery_codes" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="status-box" style={{ background: "#2a1414", border: "1px solid #5a1f1f", color: "#f2a5a5" }}>
              ⚠️ Guarde estes códigos agora — eles só aparecem esta vez. Cada um funciona uma única
              vez, caso você perca o acesso ao seu app autenticador.
            </div>
            <div className="mono status-box mt-3" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {recoveryCodes.map((c) => (
                <div key={c}>{c}</div>
              ))}
            </div>
            <div className="checkbox-row mt-3">
              <input type="checkbox" checked={savedRecoveryCodes} onChange={(e: ChangeEvent<HTMLInputElement>) => setSavedRecoveryCodes(e.target.checked)} />
              <label style={{ margin: 0, textTransform: "none" }}>Já salvei esses códigos em um lugar seguro</label>
            </div>
            <button className="btn btn-primary" onClick={handleFinishEnroll} disabled={!savedRecoveryCodes}>
              Concluir
            </button>
          </motion.div>
        )}
      </div>

      {/* ---------------- Zona de risco ---------------- */}
      <div className="card" style={{ borderColor: "#5a1f1f" }}>
        <h2 style={{ color: "#f2a5a5" }}>Zona de risco</h2>
        <div className="desc">Excluir sua conta apaga permanentemente seu perfil, partidas salvas e histórico. Essa ação não pode ser desfeita.</div>

        {!showDeleteForm ? (
          <button className="btn-small" onClick={() => setShowDeleteForm(true)}>
            Excluir minha conta
          </button>
        ) : (
          <AnimatePresence>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="field">
                <label>Confirme sua senha</label>
                <PasswordInput
                  value={deletePassword}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setDeletePassword(e.target.value)}
                  placeholder="Sua senha atual"
                />
              </div>
              <div className="field">
                <label>Digite EXCLUIR para confirmar</label>
                <input
                  value={deleteConfirmText}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setDeleteConfirmText(e.target.value)}
                  placeholder="EXCLUIR"
                />
              </div>
              {error && <div className="status-box error">{error}</div>}
              <button
                className="btn btn-primary"
                style={{ background: "var(--red)" }}
                onClick={handleDeleteAccount}
                disabled={busy || deleteConfirmText !== "EXCLUIR" || !deletePassword}
              >
                {busy ? "Excluindo…" : "Excluir permanentemente"}
              </button>
              <button className="reset-link mt-2" onClick={() => { setShowDeleteForm(false); setDeletePassword(""); setDeleteConfirmText(""); setError(null); }}>
                Cancelar
              </button>
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
