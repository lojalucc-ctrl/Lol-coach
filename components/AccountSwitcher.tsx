import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { RiotAccount } from "../lib/types";

interface Props {
  accounts: RiotAccount[];
  activeAccountId: string | null;
  onSwitch: (accountId: string) => void;
  onAddAccount: () => void;
}

/**
 * Menu de troca entre contas de LoL vinculadas — ver PROJECT_LOG.md
 * ("MULTIPLAS CONTAS DE LOL POR USUARIO"). Cada conta mantém seu próprio
 * histórico e perfil de coaching; este componente só decide qual delas
 * está em foco no dashboard agora.
 */
export default function AccountSwitcher({ accounts, activeAccountId, onSwitch, onAddAccount }: Props) {
  const [open, setOpen] = useState(false);
  const active = accounts.find((a) => a.id === activeAccountId) ?? accounts[0];

  if (!active) return null;

  const label = active.apelido || `${active.riotGameName}#${active.riotTagLine}`;

  return (
    <div className="account-switcher">
      <button className="account-switcher-btn" onClick={() => setOpen((o) => !o)}>
        <span>{label}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      <AnimatePresence>
        {open && (
          <>
            {/* clique fora fecha o menu */}
            <div style={{ position: "fixed", inset: 0, zIndex: 10 }} onClick={() => setOpen(false)} />
            <motion.div
              className="account-switcher-menu"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
            >
              {accounts.map((acc) => (
                <button
                  key={acc.id}
                  className={`account-switcher-item ${acc.id === activeAccountId ? "active" : ""}`}
                  onClick={() => {
                    setOpen(false);
                    if (acc.id !== activeAccountId) onSwitch(acc.id);
                  }}
                >
                  <span>{acc.apelido || `${acc.riotGameName}#${acc.riotTagLine}`}</span>
                  <span className="sub">
                    {acc.mainRole ?? "Sem rota definida"} · {acc.riotRegion.toUpperCase()}
                  </span>
                </button>
              ))}
              <button
                className="account-switcher-add"
                onClick={() => {
                  setOpen(false);
                  onAddAccount();
                }}
              >
                + Adicionar outra conta
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
