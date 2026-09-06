import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { motion } from "framer-motion";
import { apiPost, ensureCsrfCookie } from "../../lib/apiClient";

type Status = "confirming" | "success" | "error";

/**
 * Para onde o Supabase redireciona depois que o usuário clica no link do
 * e-mail de confirmação. Os tokens vêm no HASH da URL (depois do #), não
 * na query string — por isso a leitura é feita no cliente
 * (window.location.hash), não em getServerSideProps.
 */
export default function AuthCallback() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("confirming");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    ensureCsrfCookie();
    const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash;
    const params = new URLSearchParams(hash);
    const accessToken = params.get("access_token");
    const errorDescription = params.get("error_description");

    if (errorDescription) {
      setStatus("error");
      setErrorMsg(decodeURIComponent(errorDescription));
      return;
    }
    if (!accessToken) {
      setStatus("error");
      setErrorMsg("Link de confirmação inválido ou incompleto.");
      return;
    }

    apiPost("/api/auth/confirm-callback", { accessToken }).then((res) => {
      if (!res.ok) {
        setStatus("error");
        setErrorMsg(res.data?.error ?? "Erro ao confirmar e-mail.");
        return;
      }
      setStatus("success");
      setTimeout(() => router.replace("/"), 1200);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="container-app flex items-center justify-center min-h-screen !pt-0">
      <motion.div
        className="card w-full max-w-md text-center"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
      >
        {status === "confirming" && (
          <>
            <div className="spinner" />
            <p className="text-dim-small">Confirmando seu e-mail…</p>
          </>
        )}
        {status === "success" && (
          <>
            <h2 className="mb-2">✅ E-mail confirmado!</h2>
            <p className="text-dim-small">Entrando no painel…</p>
          </>
        )}
        {status === "error" && (
          <>
            <h2 className="mb-2">Não foi possível confirmar</h2>
            <p className="text-dim-small mb-4">{errorMsg}</p>
            <button className="btn btn-primary" onClick={() => router.push("/login")}>
              Voltar para o login
            </button>
          </>
        )}
      </motion.div>
    </div>
  );
}
