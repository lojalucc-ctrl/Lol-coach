import { Html, Head, Main, NextScript } from "next/document";

/**
 * _document.tsx — só roda no servidor, uma vez por página renderizada.
 * Usado aqui só pra declarar os favicons/ícones (globais, iguais em toda
 * página) — diferente de _app.tsx, que envolve cada página no client-side.
 *
 * Assets gerados a partir da arte enviada (desktop-logo.jpg, mobile-logo.jpg,
 * favicon.jpg): fundo removido de verdade (as imagens originais eram .jpg,
 * sem transparência real) e recoloridos para a paleta da marca
 * (teal #2fd9c7 + gold #f2bf43, ver DESIGN_SYSTEM.md).
 */
export default function Document() {
  return (
    <Html lang="pt-BR">
      <Head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
        <link rel="icon" type="image/png" sizes="512x512" href="/icon-512.png" />
        <meta name="theme-color" content="#14121f" />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
