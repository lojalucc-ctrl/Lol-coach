/**
 * scripts/collect-elite-benchmarks.js
 *
 * Coleta dados REAIS de jogadores de elite (Challenger/Grão-Mestre/Mestre)
 * na Riot API e calcula médias por rota (CS/min, visão, KDA, participação
 * em abates, mortes) — para substituir os números ESTIMADOS que hoje estão
 * em lib/businessRules.ts (BRACKETS + ROLE_ADJUST) por medições de verdade.
 *
 * Ver PROJECT_LOG.md ("COLETA DE DADOS DE ELITE") e REFACTOR_PLAN.md
 * (Etapa 5) para o histórico completo da decisão.
 *
 * ============================================================================
 * POR QUE ISTO É UM SCRIPT NODE STANDALONE (não uma API Route do Next.js)
 * ============================================================================
 * Esta coleta faz DEZENAS a CENTENAS de chamadas à Riot API, respeitando o
 * limite de taxa da chave de desenvolvedor — isso leva minutos, não
 * milissegundos. Uma requisição HTTP normal do navegador estouraria
 * qualquer timeout muito antes de terminar. Por isso é uma tarefa
 * administrativa rodada manualmente pelo terminal, não uma rota da API do
 * site.
 *
 * Também é JavaScript puro (não TypeScript) DE PROPÓSITO: assim roda com
 * só `node scripts/collect-elite-benchmarks.js`, sem precisar instalar
 * ts-node/tsx nem configurar nada novo. Por isso as poucas funções da
 * Riot API usadas aqui estão duplicadas (não importadas de lib/riotApi.ts)
 * — são poucas linhas, e a duplicação é o preço de zero fricção de setup
 * para uma ferramenta administrativa que roda raramente.
 *
 * ============================================================================
 * COMO USAR
 * ============================================================================
 *   node scripts/collect-elite-benchmarks.js                 → modo dry-run
 *   (padrão): só imprime o relatório e salva em scripts/output/, NÃO grava
 *   no Supabase — revise os números antes de decidir gravar.
 *
 *   node scripts/collect-elite-benchmarks.js --write          → grava de
 *   verdade em public.role_benchmarks depois de coletar.
 *
 *   node scripts/collect-elite-benchmarks.js --elo=PRATA       → coleta
 *   outra faixa de elo, não só o topo. Valores aceitos (batem exatamente
 *   com os 5 brackets de lib/businessRules.ts::BRACKETS):
 *     FERRO_BRONZE | PRATA | OURO_PLATINA | ESMERALDA_DIAMANTE | MESTRE_PLUS
 *   Padrão: MESTRE_PLUS (o topo — Challenger/Grão-Mestre/Mestre).
 *
 *   node scripts/collect-elite-benchmarks.js --platform=na1 --sample=60
 *   → outros parâmetros opcionais (padrão: platform=br1, sample=45 por rota).
 *
 * Precisa de RIOT_API_KEY_DEV e SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY no
 * .env.local (lidos automaticamente por este script).
 *
 * ============================================================================
 * LIMITAÇÃO IMPORTANTE (leia antes de rodar)
 * ============================================================================
 * Esta primeira versão calcula médias da PARTIDA INTEIRA (mesma métrica
 * que o app já usa hoje) — NÃO faz a segmentação por fase de jogo (0-10min,
 * 10-20min, 20min+) que estava planejada desde o início do projeto. Isso é
 * proposital: a segmentação por fase exige consumir o endpoint de timeline
 * da Riot (ainda não usado no projeto) e é significativamente mais
 * complexa. Ficou combinado fazer isso em duas etapas — esta é a primeira
 * (valor real rápido), a segmentação por fase fica pra depois.
 */

const fs = require("fs");
const path = require("path");

// ----------------------------------------------------------------------------
// Config / CLI args
// ----------------------------------------------------------------------------
const args = process.argv.slice(2);
function getArg(name, defaultValue) {
  const prefix = `--${name}=`;
  const found = args.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : defaultValue;
}
const WRITE_TO_DB = args.includes("--write");
const PLATFORM = getArg("platform", "br1");
const SAMPLE_PER_ROLE = parseInt(getArg("sample", "45"), 10);
const MAX_MATCHES_PER_PLAYER = parseInt(getArg("matches-per-player", "8"), 10);
const ELO_BRACKET = getArg("elo", "MESTRE_PLUS");

/**
 * Os 5 brackets — mesmo agrupamento de lib/businessRules.ts::BRACKETS,
 * pra bater exatamente com o que o app espera em `elo_referencia`. O
 * bracket do topo (`MESTRE_PLUS`) usa uma estratégia diferente das outras
 * 4 (lista dedicada de Challenger/GM/Mestre, sem divisão I-IV) — os
 * outros usam o endpoint genérico de entradas por tier+divisão.
 */
const BRACKET_DEFINITIONS = {
  FERRO_BRONZE: { tiers: ["IRON", "BRONZE"], eloReferencia: "FERRO_BRONZE" },
  PRATA: { tiers: ["SILVER"], eloReferencia: "PRATA" },
  OURO_PLATINA: { tiers: ["GOLD", "PLATINUM"], eloReferencia: "OURO_PLATINA" },
  ESMERALDA_DIAMANTE: { tiers: ["EMERALD", "DIAMOND"], eloReferencia: "ESMERALDA_DIAMANTE" },
  MESTRE_PLUS: { especial: "topo" }, // trata via discoverTopPlayers(), não discoverEntriesPlayers()
};

if (!BRACKET_DEFINITIONS[ELO_BRACKET]) {
  console.error(
    `--elo="${ELO_BRACKET}" não é válido. Use um destes: ${Object.keys(BRACKET_DEFINITIONS).join(", ")}`
  );
  process.exit(1);
}

const ROLES = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"];
const REGIONAL_BY_PLATFORM = {
  br1: "americas", na1: "americas", la1: "americas", la2: "americas",
  euw1: "europe", eun1: "europe", tr1: "europe", ru: "europe",
  kr: "asia", jp1: "asia", oc1: "sea",
};

// ----------------------------------------------------------------------------
// Carregar .env.local (parser manual — evita depender do pacote "dotenv")
//
// O arquivo é OPCIONAL de propósito: localmente ele existe e alimenta as
// variáveis; no GitHub Actions não existe arquivo nenhum — as variáveis já
// vêm prontas do ambiente (injetadas a partir dos Secrets do repositório,
// ver .github/workflows/collect-benchmarks.yml). Se nem o arquivo nem as
// variáveis de ambiente existirem, a checagem logo abaixo (RIOT_API_KEY_DEV
// ausente) pega o erro de qualquer forma.
// ----------------------------------------------------------------------------
function loadEnvLocal() {
  const envPath = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(envPath)) {
    console.log("(.env.local não encontrado — assumindo que as variáveis já vêm do ambiente, ex.: GitHub Actions Secrets)");
    return;
  }
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}
loadEnvLocal();

const RIOT_API_KEY = process.env.RIOT_API_KEY_DEV;
if (!RIOT_API_KEY) {
  console.error("RIOT_API_KEY_DEV não está definida no .env.local.");
  process.exit(1);
}

// ----------------------------------------------------------------------------
// Riot API — funções mínimas duplicadas de lib/riotApi.ts (ver nota no topo)
// ----------------------------------------------------------------------------
const RATE_LIMIT_DELAY_MS = 1300; // conservador para a chave de desenvolvedor

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function riotFetch(url) {
  await sleep(RATE_LIMIT_DELAY_MS);
  const res = await fetch(url, { headers: { "X-Riot-Token": RIOT_API_KEY } });
  if (res.status === 429) {
    const retryAfter = parseInt(res.headers.get("Retry-After") ?? "5", 10);
    console.log(`  (rate limit — aguardando ${retryAfter}s antes de tentar de novo)`);
    await sleep((retryAfter + 1) * 1000);
    return riotFetch(url);
  }
  if (!res.ok) {
    const err = new Error(`HTTP_${res.status} em ${url}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function computeMatchMetricsForPuuid(matchJson, puuid) {
  // Réplica fiel de lib/riotApi.ts::computeMatchMetrics — mesma lógica,
  // mesmos campos, para os números serem comparáveis com o resto do app.
  const info = matchJson?.info;
  const participants = info?.participants ?? [];
  const p = participants.find((pp) => pp.puuid === puuid);
  if (!p) return null;

  const durationMin = Math.max(info.gameDuration, 1) / 60;
  const csMin = ((p.totalMinionsKilled ?? 0) + (p.neutralMinionsKilled ?? 0)) / durationMin;
  const kda = (p.kills + p.assists) / Math.max(1, p.deaths);

  let killPart;
  if (p.challenges && typeof p.challenges.killParticipation === "number") {
    killPart = p.challenges.killParticipation;
  } else {
    const teamKills = participants.filter((pp) => pp.teamId === p.teamId).reduce((s, pp) => s + (pp.kills ?? 0), 0);
    killPart = teamKills > 0 ? (p.kills + p.assists) / teamKills : 0;
  }

  const VALID_ROLES = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"];
  const rawRole = p.teamPosition || p.individualPosition || "MIDDLE";
  const role = VALID_ROLES.includes(rawRole) ? rawRole : "MIDDLE";

  return { role, csMin, vision: p.visionScore ?? 0, kda, killPart, deaths: p.deaths };
}

// ----------------------------------------------------------------------------
// Descoberta de jogadores — duas estratégias, uma por tipo de bracket
// ----------------------------------------------------------------------------
function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * MESTRE_PLUS: as listas de Challenger/Grão-Mestre/Mestre (`.../by-queue/{queue}`)
 * usam um formato de resposta mais antigo (LeagueItemDTO), que
 * HISTORICAMENTE só trazia `summonerId` — e o endpoint que convertia
 * summonerId em dados úteis foi removido pela Riot em 20/06/2025 (mesmo
 * problema que já corrigimos no elo do dashboard, ver PROJECT_LOG.md).
 * Não dá pra saber com certeza, sem rodar de verdade, se a Riot já
 * atualizou esse formato pra incluir `puuid` direto. Por isso: tentamos
 * usar Challenger/GM/Mestre primeiro, mas SE os registros não tiverem
 * `puuid`, caímos automaticamente para a lista de jogadores Diamante I /
 * Esmeralda I (formato novo, com `puuid` garantido) — ainda um público
 * de elite, só que um degrau abaixo do topo absoluto.
 */
async function discoverTopPlayers() {
  console.log(`\nBuscando jogadores de elite em ${PLATFORM.toUpperCase()}...`);

  const tierUrls = [
    { tier: "CHALLENGER", url: `https://${PLATFORM}.api.riotgames.com/lol/league/v4/challengerleagues/by-queue/RANKED_SOLO_5x5` },
    { tier: "GRANDMASTER", url: `https://${PLATFORM}.api.riotgames.com/lol/league/v4/grandmasterleagues/by-queue/RANKED_SOLO_5x5` },
    { tier: "MASTER", url: `https://${PLATFORM}.api.riotgames.com/lol/league/v4/masterleagues/by-queue/RANKED_SOLO_5x5` },
  ];

  let players = [];
  let eloReferencia = "CHALLENGER_GM_MASTER";

  for (const { tier, url } of tierUrls) {
    try {
      const data = await riotFetch(url);
      const entries = data.entries ?? [];
      const withPuuid = entries.filter((e) => typeof e.puuid === "string" && e.puuid.length > 0);
      players.push(...withPuuid.map((e) => ({ puuid: e.puuid, tier })));
      console.log(`  ${tier}: ${entries.length} jogadores na resposta, ${withPuuid.length} com puuid utilizável.`);
    } catch (err) {
      console.log(`  ${tier}: falhou ao buscar (${err.message}), seguindo sem essa faixa.`);
    }
  }

  if (players.length === 0) {
    console.log(
      "\n⚠ Nenhum jogador com puuid utilizável veio de Challenger/GM/Mestre " +
        "(provavelmente esse endpoint ainda usa o formato antigo, sem puuid, " +
        "nesta região/momento). Caindo para Diamante I / Esmeralda I como " +
        "substituto — ainda é um público de elite, só que um degrau abaixo."
    );
    eloReferencia = "DIAMOND_I_EMERALD_I";
    for (const tier of ["DIAMOND", "EMERALD"]) {
      try {
        const url = `https://${PLATFORM}.api.riotgames.com/lol/league/v4/entries/RANKED_SOLO_5x5/${tier}/I`;
        const entries = await riotFetch(url);
        const withPuuid = entries.filter((e) => typeof e.puuid === "string" && e.puuid.length > 0);
        players.push(...withPuuid.map((e) => ({ puuid: e.puuid, tier: `${tier}_I` })));
        console.log(`  ${tier} I: ${entries.length} jogadores na resposta, ${withPuuid.length} com puuid.`);
      } catch (err) {
        console.log(`  ${tier} I: falhou ao buscar (${err.message}).`);
      }
    }
  }

  if (players.length === 0) {
    throw new Error(
      "Não foi possível obter NENHUM jogador de elite com puuid utilizável, nem no topo nem no fallback. " +
        "Verifique se RIOT_API_KEY_DEV está válida e se PLATFORM está correto."
    );
  }

  shuffleInPlace(players);
  console.log(`Total de jogadores de elite descobertos: ${players.length} (referência: ${eloReferencia}).\n`);
  return { players, eloReferencia };
}

/**
 * FERRO_BRONZE / PRATA / OURO_PLATINA / ESMERALDA_DIAMANTE: usa o
 * endpoint genérico `/league/v4/entries/{queue}/{tier}/{division}` — o
 * mesmo que o discoverTopPlayers() já usa como fallback, mas aqui pra
 * TODAS as divisões (I a IV) de cada tier do bracket, já que essas faixas
 * não têm uma "lista de topo" dedicada como Challenger/GM/Mestre têm.
 * Esse endpoint já devolve `puuid` direto (formato novo), sem o problema
 * de compatibilidade do discoverTopPlayers().
 */
async function discoverEntriesPlayers(bracketDef) {
  console.log(`\nBuscando jogadores da faixa ${ELO_BRACKET} em ${PLATFORM.toUpperCase()}...`);
  const divisions = ["I", "II", "III", "IV"];
  let players = [];

  for (const tier of bracketDef.tiers) {
    for (const division of divisions) {
      try {
        const url = `https://${PLATFORM}.api.riotgames.com/lol/league/v4/entries/RANKED_SOLO_5x5/${tier}/${division}?page=1`;
        const entries = await riotFetch(url);
        const withPuuid = entries.filter((e) => typeof e.puuid === "string" && e.puuid.length > 0);
        players.push(...withPuuid.map((e) => ({ puuid: e.puuid, tier: `${tier}_${division}` })));
        console.log(`  ${tier} ${division}: ${entries.length} jogadores na resposta, ${withPuuid.length} com puuid.`);
      } catch (err) {
        console.log(`  ${tier} ${division}: falhou ao buscar (${err.message}), seguindo.`);
      }
    }
  }

  if (players.length === 0) {
    throw new Error(
      `Não foi possível obter NENHUM jogador da faixa ${ELO_BRACKET}. Verifique se RIOT_API_KEY_DEV está válida e se PLATFORM está correto.`
    );
  }

  shuffleInPlace(players);
  console.log(`Total de jogadores descobertos pra faixa ${ELO_BRACKET}: ${players.length} (referência: ${bracketDef.eloReferencia}).\n`);
  return { players, eloReferencia: bracketDef.eloReferencia };
}

/** Despachante: escolhe a estratégia certa conforme --elo. */
async function discoverPlayersForBracket() {
  const bracketDef = BRACKET_DEFINITIONS[ELO_BRACKET];
  if (bracketDef.especial === "topo") {
    return discoverTopPlayers();
  }
  return discoverEntriesPlayers(bracketDef);
}

// ----------------------------------------------------------------------------
// Controle de duplicidade — evita contar a mesma partida duas vezes entre
// execuções diferentes (ver sql/007_benchmark_dedup_schema.sql)
// ----------------------------------------------------------------------------
function getSupabaseClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = require("@supabase/supabase-js");
  return createClient(url, key);
}

/** Busca todos os match_id já usados em coletas anteriores, paginando de
 * 1000 em 1000 (limite padrão de uma consulta Supabase) até não sobrar
 * mais nada. Se não houver credenciais do Supabase disponíveis (ex.:
 * rodando localmente sem .env.local completo), segue sem checar
 * duplicidade — melhor coletar com um risco pequeno de duplicidade do que
 * travar a coleta inteira por falta de credencial. */
async function loadUsedMatchIds(client) {
  if (!client) {
    console.log("(sem credenciais do Supabase disponíveis — seguindo sem checar partidas duplicadas de execuções anteriores)");
    return new Set();
  }
  const ids = new Set();
  let from = 0;
  const PAGE_SIZE = 1000;
  while (true) {
    const { data, error } = await client.from("role_benchmark_matches_used").select("match_id").range(from, from + PAGE_SIZE - 1);
    if (error) {
      console.log(`  (falha ao consultar partidas já usadas: ${error.message ?? error} — seguindo sem checar duplicidade)`);
      return new Set();
    }
    for (const row of data ?? []) ids.add(row.match_id);
    if (!data || data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  console.log(`Partidas já usadas em coletas anteriores: ${ids.size} (serão puladas se aparecerem de novo).`);
  return ids;
}

// ----------------------------------------------------------------------------
// Coleta de partidas e agregação por rota
// ----------------------------------------------------------------------------
async function collectMatchesForRoles(players, regional, usedMatchIds) {
  const buckets = Object.fromEntries(ROLES.map((r) => [r, []]));
  const newlyUsed = []; // { matchId, rota } — só persistido no banco se --write

  function allRolesFull() {
    return ROLES.every((r) => buckets[r].length >= SAMPLE_PER_ROLE);
  }

  let playersProcessed = 0;
  let skippedDuplicates = 0;
  for (const player of players) {
    if (allRolesFull()) break;
    playersProcessed++;

    let matchIds;
    try {
      const idsUrl = `https://${regional}.api.riotgames.com/lol/match/v5/matches/by-puuid/${player.puuid}/ids?start=0&count=${MAX_MATCHES_PER_PLAYER}&queue=420`;
      matchIds = await riotFetch(idsUrl);
    } catch (err) {
      console.log(`  [jogador ${playersProcessed}] falha ao buscar partidas (${err.message}), pulando.`);
      continue;
    }

    for (const matchId of matchIds) {
      if (allRolesFull()) break;

      // Pula ANTES de gastar uma chamada de API buscando o detalhe da
      // partida — já sabemos que essa partida não vai contar de novo.
      if (usedMatchIds.has(matchId)) {
        skippedDuplicates++;
        continue;
      }

      try {
        const matchUrl = `https://${regional}.api.riotgames.com/lol/match/v5/matches/${matchId}`;
        const matchJson = await riotFetch(matchUrl);
        const metrics = computeMatchMetricsForPuuid(matchJson, player.puuid);
        if (!metrics) continue;
        if (buckets[metrics.role].length < SAMPLE_PER_ROLE) {
          buckets[metrics.role].push(metrics);
          newlyUsed.push({ matchId, rota: metrics.role });
        }
      } catch (err) {
        console.log(`    partida ${matchId} falhou (${err.message}), pulando.`);
      }
    }

    const progress = ROLES.map((r) => `${r}:${buckets[r].length}/${SAMPLE_PER_ROLE}`).join("  ");
    console.log(`  [jogador ${playersProcessed}/${players.length}] ${progress}`);
  }

  if (skippedDuplicates > 0) {
    console.log(`\n(${skippedDuplicates} partida(s) pulada(s) por já terem sido usadas em uma coleta anterior)`);
  }

  return { buckets, newlyUsed };
}

function average(nums) {
  return nums.reduce((s, n) => s + n, 0) / (nums.length || 1);
}

function summarize(buckets) {
  const summary = {};
  for (const role of ROLES) {
    const matches = buckets[role];
    summary[role] = {
      amostras: matches.length,
      csMin: Number(average(matches.map((m) => m.csMin)).toFixed(2)),
      vision: Number(average(matches.map((m) => m.vision)).toFixed(1)),
      kda: Number(average(matches.map((m) => m.kda)).toFixed(2)),
      killPart: Number(average(matches.map((m) => m.killPart)).toFixed(3)),
      deaths: Number(average(matches.map((m) => m.deaths)).toFixed(2)),
    };
  }
  return summary;
}

// ----------------------------------------------------------------------------
// Patch atual (Data Dragon) — só para dar proveniência ao dado coletado
// ----------------------------------------------------------------------------
async function fetchCurrentPatch() {
  try {
    const res = await fetch("https://ddragon.leagueoflegends.com/api/versions.json");
    const versions = await res.json();
    return versions[0] ?? null;
  } catch {
    return null;
  }
}

// ----------------------------------------------------------------------------
// Gravação no Supabase (só se --write foi passado)
//
// ACUMULA em vez de sobrescrever: antes de gravar, busca o que já existe em
// `role_benchmarks` para cada rota + elo_referencia, e funde com os dados
// novos via MÉDIA PONDERADA pelo número de amostras. Isso permite rodar a
// coleta várias vezes (ex.: uma vez por semana) e o dado só fica mais
// confiável a cada execução, em vez de cada rodada apagar a anterior — é
// a forma de "juntar mais dados e tirar a média" sem precisar de uma
// única execução gigante (que demoraria muito mais por causa do rate
// limit da chave de desenvolvedor da Riot).
// ----------------------------------------------------------------------------
function weightedMerge(oldMetrics, oldN, newMetrics, newN) {
  const totalN = oldN + newN;
  if (totalN === 0) return { ...newMetrics, amostras: 0 };
  const merge = (oldVal, newVal, decimals) => {
    const combined = (oldVal * oldN + newVal * newN) / totalN;
    return Number(combined.toFixed(decimals));
  };
  return {
    csMin: merge(oldMetrics.csMin, newMetrics.csMin, 2),
    vision: merge(oldMetrics.vision, newMetrics.vision, 1),
    kda: merge(oldMetrics.kda, newMetrics.kda, 2),
    killPart: merge(oldMetrics.killPart, newMetrics.killPart, 3),
    deaths: merge(oldMetrics.deaths, newMetrics.deaths, 2),
    amostras: totalN,
  };
}

async function writeToSupabase(client, summary, eloReferencia, patchVersion, newlyUsed) {
  if (!client) {
    console.error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY não definidos — não é possível gravar. Rode sem --write para só ver o relatório.");
    process.exit(1);
  }

  // 1. Busca o que já existe para essas rotas + essa referência de elo.
  const { data: existingRows, error: selectError } = await client
    .from("role_benchmarks")
    .select("rota, metricas_medias")
    .eq("elo_referencia", eloReferencia)
    .in("rota", ROLES);

  if (selectError) {
    console.error("Erro ao consultar dados existentes (seguindo sem acumular):", selectError.message ?? selectError);
  }
  const existingByRole = {};
  for (const row of existingRows ?? []) {
    existingByRole[row.rota] = row.metricas_medias;
  }

  // 2. Funde cada rota (média ponderada) ou usa o dado novo puro se não
  // havia nada gravado ainda para essa rota + elo_referencia.
  const rows = ROLES.map((role) => {
    const existing = existingByRole[role];
    const merged = existing
      ? weightedMerge(existing, existing.amostras ?? 0, summary[role], summary[role].amostras)
      : { ...summary[role] };

    if (existing) {
      console.log(
        `  ${role}: acumulando ${existing.amostras ?? 0} amostras antigas + ${summary[role].amostras} novas = ${merged.amostras} no total.`
      );
    } else {
      console.log(`  ${role}: nenhum dado anterior encontrado — gravando ${merged.amostras} amostras como primeira coleta.`);
    }

    return {
      rota: role,
      elo_referencia: eloReferencia,
      metricas_medias: {
        // ATENÇÃO: formato FLAT (partida inteira), não o RoleBenchmarkMetrics
        // segmentado por fase que sql/005 já previu — isso é intencional
        // nesta primeira versão, ver nota no topo do arquivo.
        csMin: merged.csMin,
        vision: merged.vision,
        kda: merged.kda,
        killPart: merged.killPart,
        deaths: merged.deaths,
        amostras: merged.amostras,
        ultimaColetaEm: new Date().toISOString(),
      },
      patch_version: patchVersion,
      atualizado_em: new Date().toISOString(),
    };
  });

  const { error } = await client.from("role_benchmarks").upsert(rows, { onConflict: "rota,elo_referencia" });
  if (error) {
    console.error("Erro ao gravar no Supabase:", error.message ?? error);
    process.exit(1);
  }
  console.log(`\n✓ Gravado em public.role_benchmarks (${rows.length} linhas, elo_referencia="${eloReferencia}").`);

  // Registra as partidas usadas nesta execução, para que uma próxima
  // coleta saiba pular elas (ver sql/007_benchmark_dedup_schema.sql).
  if (newlyUsed.length > 0) {
    const dedupRows = newlyUsed.map((m) => ({ match_id: m.matchId, rota: m.rota }));
    const { error: dedupError } = await client.from("role_benchmark_matches_used").upsert(dedupRows, { onConflict: "match_id", ignoreDuplicates: true });
    if (dedupError) {
      console.error("Aviso: falha ao registrar partidas usadas para controle de duplicidade:", dedupError.message ?? dedupError);
      console.error("(os benchmarks já foram gravados normalmente — isso só afeta a checagem de duplicidade da PRÓXIMA execução)");
    } else {
      console.log(`✓ ${dedupRows.length} partida(s) registrada(s) em role_benchmark_matches_used (evita recontagem em execuções futuras).`);
    }
  }
}

// ----------------------------------------------------------------------------
// Main
// ----------------------------------------------------------------------------
async function main() {
  console.log("=".repeat(70));
  console.log("Coleta de benchmarks de elite — LoL Coach");
  console.log("=".repeat(70));
  console.log(`Plataforma: ${PLATFORM}  |  Faixa de elo: ${ELO_BRACKET}  |  Amostra alvo por rota: ${SAMPLE_PER_ROLE}  |  Modo: ${WRITE_TO_DB ? "GRAVAR no banco" : "dry-run (só relatório)"}`);

  const regional = REGIONAL_BY_PLATFORM[PLATFORM];
  if (!regional) {
    console.error(`Plataforma desconhecida: ${PLATFORM}`);
    process.exit(1);
  }

  const { players, eloReferencia } = await discoverPlayersForBracket();
  const patchVersion = await fetchCurrentPatch();
  console.log(`Patch atual (Data Dragon): ${patchVersion ?? "desconhecido"}\n`);

  const supabaseClient = getSupabaseClient();
  const usedMatchIds = await loadUsedMatchIds(supabaseClient);

  console.log("\nColetando partidas e agregando por rota (isso pode levar vários minutos)...\n");
  const { buckets, newlyUsed } = await collectMatchesForRoles(players, regional, usedMatchIds);
  const summary = summarize(buckets);

  console.log("\n" + "=".repeat(70));
  console.log("RESULTADO");
  console.log("=".repeat(70));
  console.log(`Referência de elo: ${eloReferencia}`);
  console.table(summary);

  const outDir = path.join(__dirname, "output");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `elite-benchmarks-${Date.now()}.json`);
  fs.writeFileSync(outPath, JSON.stringify({ platform: PLATFORM, eloReferencia, patchVersion, coletadoEm: new Date().toISOString(), summary }, null, 2));
  console.log(`\nRelatório salvo em: ${outPath}`);

  const rolesSemAmostraSuficiente = ROLES.filter((r) => summary[r].amostras < SAMPLE_PER_ROLE * 0.5);
  if (rolesSemAmostraSuficiente.length > 0) {
    console.log(
      `\n⚠ Atenção: ${rolesSemAmostraSuficiente.join(", ")} ficaram com menos da metade da amostra alvo. ` +
        "Considere rodar de novo com --sample menor ou revisar antes de usar esses números."
    );
  }

  if (WRITE_TO_DB) {
    await writeToSupabase(supabaseClient, summary, eloReferencia, patchVersion, newlyUsed);
  } else {
    console.log("\nModo dry-run: nada foi gravado no banco. Revise os números acima e rode de novo com --write quando estiver satisfeito.");
  }
}

main().catch((err) => {
  console.error("\nErro fatal:", err);
  process.exit(1);
});
