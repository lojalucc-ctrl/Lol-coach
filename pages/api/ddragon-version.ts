/**
 * GET /api/ddragon-version
 *
 * Devolve a versão de patch mais recente do Data Dragon (a CDN oficial de
 * assets estáticos da Riot — campeões, ícones de invocador, etc.).
 * Precisamos disso porque as URLs de imagem do Data Dragon são
 * versionadas (`/cdn/{versao}/img/...`) — ao contrário da Community
 * Dragon, ele não tem um atalho tipo "/latest/".
 *
 * Cache em memória de 1h: essa versão muda só quando sai um patch novo
 * (uma vez por semana, no máximo), não precisa buscar de novo a cada
 * requisição — ver PROJECT_LOG.md sobre a mesma estratégia já usada em
 * scripts/collect-elite-benchmarks.js.
 */
import type { NextApiRequest, NextApiResponse } from "next";

const CACHE_TTL_MS = 60 * 60 * 1000; // 1h
let cached: { version: string; fetchedAt: number } | null = null;

async function fetchLatestVersion(): Promise<string> {
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.version;
  }
  const res = await fetch("https://ddragon.leagueoflegends.com/api/versions.json");
  if (!res.ok) throw new Error(`HTTP_${res.status}`);
  const versions: string[] = await res.json();
  const version = versions[0];
  cached = { version, fetchedAt: Date.now() };
  return version;
}

// Versão de fallback caso o Data Dragon esteja fora do ar — melhor
// mostrar ícones levemente desatualizados do que quebrar a página
// inteira. Atualizar de vez em quando (não é crítico se ficar velha).
const FALLBACK_VERSION = "14.24.1";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método não permitido." });
  }

  try {
    const version = await fetchLatestVersion();
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.status(200).json({ version });
  } catch (err) {
    console.error("Falha ao buscar versão do Data Dragon, usando fallback:", err);
    return res.status(200).json({ version: FALLBACK_VERSION });
  }
}
