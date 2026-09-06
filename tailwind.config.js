/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // Paleta baseada na análise real do código-fonte da Mobalytics e do
      // U.GG (ver DESIGN_SYSTEM.md) — #f2bf43, #f6d481, #45c390, #16b474,
      // #aa3028 e #1a1a29 vieram direto do CSS de produção deles, não são
      // "inspirados", são as cores reais extraídas.
      colors: {
        bg: "#14121f",
        panel: "#1a1a29",
        "panel-2": "#242236",
        line: "#332f4d",
        gold: "#f2bf43",
        "gold-bright": "#f6d481",
        teal: "#2fd9c7",
        text: "#e8e6f0",
        "text-dim": "#9a95b8",
        good: "#45c390",
        bad: "#aa3028",
        warn: "#f6d481",
      },
      fontFamily: {
        // Oswald confirmado no CSS da Mobalytics — fonte condensada de
        // impacto, usada nos títulos grandes ("WIN MORE IN LEAGUE OF
        // LEGENDS"). Substituindo a Rajdhani, que era só uma escolha
        // estética nossa, sem referência de mercado.
        display: ["Oswald", "system-ui", "sans-serif"],
        body: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "pulse-glow": {
          "0%, 100%": { boxShadow: "0 0 0 4px rgba(200,170,110,.18), 0 0 22px rgba(200,170,110,.35)" },
          "50%": { boxShadow: "0 0 0 7px rgba(200,170,110,.28), 0 0 34px rgba(200,170,110,.55)" },
        },
        "pulse-glow-alert": {
          "0%, 100%": { boxShadow: "0 0 0 4px rgba(240,120,80,.25), 0 0 22px rgba(240,120,80,.45)" },
          "50%": { boxShadow: "0 0 0 9px rgba(240,120,80,.4), 0 0 40px rgba(240,120,80,.7)" },
        },
        "float-slow": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-12px)" },
        },
      },
      animation: {
        shimmer: "shimmer 2.2s linear infinite",
        "pulse-glow": "pulse-glow 2.4s ease-in-out infinite",
        "pulse-glow-alert": "pulse-glow-alert 1.6s ease-in-out infinite",
        "float-slow": "float-slow 6s ease-in-out infinite",
      },
      backgroundImage: {
        "hextech-radial": "radial-gradient(1200px 800px at 50% -10%, #241f42 0%, #14121f 55%)",
      },
    },
  },
  plugins: [],
};
