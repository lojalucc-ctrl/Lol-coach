import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/router";
import { motion } from "framer-motion";
import { validatePassword, PASSWORD_MIN_LENGTH } from "../../lib/validation";
import { apiPost, ensureCsrfCookie } from "../../lib/apiClient";
import PasswordInput from "../../components/PasswordInput";

type Status = "form" | "success" | "linkError";

/**
 * Para onde o Supabase redireciona depois que o usuário clica no link do
 * e-mail de recuperação de senha. Mesmo padrão de pages/auth/callback.tsx:
 * o token vem no HASH da URL, lido no cliente.
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("form");
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    ensureCsrfCookie();
    const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash;
    const params = new URLSearchParams(hash);
    const token = params.get("access_token");
    if (!token) {
      setStatus("linkError");
      return;
    }
    setAccessToken(token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const passwordCheck = validatePassword(password);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    setServerError(null);
    if (!passwordCheck.valid || !accessToken) return;

    setSubmitting(true);
    const res = await apiPost("/api/auth/reset-password", { accessToken, newPassword: password });
    setSubmitting(false);

    if (!res.ok) {
      setServerError(res.data?.error ?? "Erro ao trocar a senha.");
      return;
    }
    setStatus("success");
    setTimeout(() => router.replace("/login"), 1500);
  }

  return (
    <div className="container-app flex items-center justify-center min-h-screen !pt-0">
      <motion.div
        className="card w-full max-w-md"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
      >
        {status === "linkError" && (
          <div className="text-center py-2">
            <h2 className="mb-2">Link inválido</h2>
            <p className="text-dim-small mb-4">Este link de recuperação está incompleto ou expirou.</p>
            <button className="btn btn-primary" onClick={() => router.push("/forgot-password")}>
              Pedir um novo link
            </button>
          </div>
        )}

        {status === "success" && (
          <div className="text-center py-2">
            <h2 className="mb-2">✅ Senha alterada!</h2>
            <p className="text-dim-small">Levando você para o login…</p>
          </div>
        )}

        {status === "form" && (
          <form onSubmit={handleSubmit}>
            <h2 className="mb-1">Escolha uma senha nova</h2>
            <p className="text-dim-small mb-4">Mínimo de {PASSWORD_MIN_LENGTH} caracteres.</p>
            <div className="field">
              <label>Nova senha</label>
              <PasswordInput
                value={password}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                placeholder={`Mínimo de ${PASSWORD_MIN_LENGTH} caracteres`}
              />
              {touched && !passwordCheck.valid && (
                <div className="helper" style={{ color: "var(--red)" }}>{passwordCheck.errors[0]}</div>
              )}
            </div>

            {serverError && <div className="status-box error">{serverError}</div>}

            <motion.button whileTap={{ scale: 0.97 }} type="submit" className="btn btn-primary mt-2" disabled={submitting || !accessToken}>
              {submitting ? "Salvando…" : "Salvar nova senha"}
            </motion.button>
          </form>
        )}
      </motion.div>
    </div>
  );
}
