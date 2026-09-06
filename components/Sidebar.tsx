import type { ReactNode } from "react";

interface SidebarItem {
  id: string;
  label: string;
  icon: ReactNode;
  active: boolean;
  onClick: () => void;
}

interface Props {
  items: SidebarItem[];
}

/**
 * Barra lateral de navegação, ícone-only com tooltip — mesmo padrão do
 * U.GG/Mobalytics (referência visual enviada pelo usuário). Componente
 * "burro" de propósito: só recebe uma lista de itens já prontos (ícone +
 * rótulo + estado ativo + o que fazer ao clicar) — cada página decide se
 * o clique troca uma aba local (dashboard) ou navega pra outra página
 * inteira (Trilha de Aprendizado, Configurações), sem a Sidebar precisar
 * saber a diferença.
 */
export default function Sidebar({ items }: Props) {
  return (
    <nav className="sidebar-nav">
      {items.map((item) => (
        <button
          key={item.id}
          className={`sidebar-nav-item ${item.active ? "active" : ""}`}
          onClick={item.onClick}
          title={item.label}
          aria-label={item.label}
        >
          {item.icon}
          <span className="sidebar-nav-label">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

/** Ícones SVG desenhados à mão (mesmo estilo outline já usado no resto do
 * projeto, ver components/GoalAchievedBanner.tsx) — evita adicionar uma
 * biblioteca nova (lucide-react etc.) só pra isso. */
export const SidebarIcons = {
  visaoGeral: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9" />
    </svg>
  ),
  treino: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M6.5 6.5 17.5 17.5" />
      <path d="M4 8l4-4M20 16l-4 4M2 10l3-3M22 14l-3 3" />
      <path d="M15 4l5 5M4 15l5 5" />
    </svg>
  ),
  progresso: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4 20V10M11 20V4M18 20v-7" />
    </svg>
  ),
  partidas: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M3 6h18M3 12h18M3 18h18" />
    </svg>
  ),
  trilha: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </svg>
  ),
  config: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  ),
};
