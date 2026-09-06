import { useEffect, useRef } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (widgetId?: string) => void;
    };
  }
}

interface Props {
  onToken: (token: string) => void;
}

/**
 * Widget de CAPTCHA (Cloudflare Turnstile) — carrega o script deles sob
 * demanda (só quando este componente monta) e renderiza o desafio, que
 * na maioria das vezes é invisível para o usuário (só aparece se a
 * Cloudflare achar o tráfego suspeito).
 *
 * Se NEXT_PUBLIC_TURNSTILE_SITE_KEY não estiver configurada (fase de
 * desenvolvimento antes de criar a conta Cloudflare), o componente não
 * renderiza nada — o backend (lib/captcha.ts) também pula a verificação
 * nesse caso, então o formulário continua funcionando normalmente.
 */
export default function Turnstile({ onToken }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  useEffect(() => {
    if (!siteKey) return;

    function renderWidget() {
      if (window.turnstile && ref.current) {
        window.turnstile.render(ref.current, {
          sitekey: siteKey,
          theme: "dark",
          callback: (token: string) => onToken(token),
        });
      }
    }

    if (window.turnstile) {
      renderWidget();
    } else {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
      script.async = true;
      script.defer = true;
      script.onload = renderWidget;
      document.body.appendChild(script);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!siteKey) return null;

  return <div ref={ref} className="my-3" />;
}
