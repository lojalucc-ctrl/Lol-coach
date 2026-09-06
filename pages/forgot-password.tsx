import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/router";
import { motion } from "framer-motion";
import { validateEmail } from "../lib/validation";
import { apiPost, ensureCsrfCookie } from "../lib/apiClient";
import Turnstile from "../components/Turnstile";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | undefined>(undefined);

  useEffect(() => {
    ensureCsrfCookie();
  }, []);

  const emailCheck = validateEmail(email);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!emailCheck.valid) return;

    setSubmitting(true);
    await apiPost("/api/auth/forgot-password", { email, captchaToken });
    setSubmitting(false);
    setSent(true); // sempre mostra a mesma mensagem, exista ou não o e-mail
  }

  return (
    <div className="container-app flex items-center justify-center min-h-screen !pt-0">
      <motion.div
        className="w-full max-w-md"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div className="card">
          {sent ? (
            <div className="text-center py-2">
              <h2 className="mb-2">📬 Verifique seu e-mail</h2>
              <p className="text-dim-small mb-4">
                Se <b style={{ color: "var(--gold-bright)" }}>{email}</b> estiver cadastrado, você vai
                receber um link para escolher uma senha nova. Confira o spam também.
              </p>
              <button className="btn-small" onClick={() => router.push("/login")}>Voltar para o login</button>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <h2 className="mb-1">Esqueci minha senha</h2>
              <p className="text-dim-small mb-4">Informe o e-mail da sua conta — vamos mandar um link de recuperação.</p>
              <div className="field">
                <label>E-mail</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                />
                {touched && !emailCheck.valid && (
                  <div className="helper" style={{ color: "var(--red)" }}>{emailCheck.errors[0]}</div>
                )}
              </div>
              <Turnstile onToken={setCaptchaToken} />
              <motion.button whileTap={{ scale: 0.97 }} type="submit" className="btn btn-primary mt-2" disabled={submitting}>
                {submitting ? "Enviando…" : "Enviar link de recuperação"}
              </motion.button>
              <button type="button" className="reset-link mt-3" onClick={() => router.push("/login")}>
                Voltar para o login
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
