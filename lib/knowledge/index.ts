/**
 * Helper para montar o bloco de "conhecimento estático" (macro/micro/rota)
 * que vai entrar no prompt de sistema da camada de IA — ver
 * REFACTOR_PLAN.md, seções 5 e 6, e PROJECT_LOG.md ("PROPOSTA SIMPLIFICADA:
 * ARQUIVO ESTATICO (JSON) NO PROPRIO CODIGO PARA CONHECIMENTO BASE").
 *
 * ESTADO ATUAL: os JSONs de macro/micro/rota já têm conteúdo real (ver
 * PROJECT_LOG.md, "BIBLIOTECA DE CONHECIMENTO - CONTEUDO INICIAL") — cada
 * "conceito" segue um schema fixo (KnowledgeConcept) pensado para permitir
 * busca cirúrgica por métrica/elo depois, em vez de jogar tudo no prompt de
 * uma vez só.
 */
import macro from "./macro.json";
import micro from "./micro.json";
import top from "./roles/top.json";
import jungle from "./roles/jungle.json";
import mid from "./roles/mid.json";
import adc from "./roles/adc.json";
import support from "./roles/support.json";
import type { Role, MetricKey } from "../types";

export interface KnowledgeConcept {
  id: string;
  titulo: string;
  categoria: string;
  /** Só presente em macro/micro (conceitos que atravessam várias rotas) —
   * arquivos de rota (roles/*.json) já são implicitamente daquela rota. */
  aplicavel_a?: string[];
  elo_relevante: string[];
  metricas_relacionadas: string[];
  resumo: string;
  explicacao: string;
  erro_comum: string;
  como_treinar: string;
  /** 1=Fundamentos, 2=Leitura de jogo, 3=Estratégia, 4=Avançado — mesma
   * régua da Trilha de Aprendizado (ver components/TrilhaAprendizado.tsx
   * e PROJECT_LOG.md, "TRILHA DE APRENDIZADO"). Todo conceito tem um
   * nível — validado em scripts/classify-knowledge-levels.py.
   *
   * Tipo `number`, não `1 | 2 | 3 | 4`: os valores vêm de arquivos .json
   * importados direto (resolveJsonModule) — o TypeScript não preserva
   * literal numérico nesse caso, só enxerga "number" genérico. Declarar
   * como união literal aqui quebra o build de verdade (`next build`),
   * mesmo funcionando normal no `next dev` — mesma categoria do bug do
   * CSRF corrigido antes nesta sessão (checagem que só aparece no build
   * completo). A validação de que o valor é sempre 1-4 já é garantida
   * por scripts/classify-knowledge-levels.py, não precisa do tipo pra isso. */
  nivel: number;
}

interface KnowledgeFile {
  versao: string;
  rota?: string;
  conceitos: KnowledgeConcept[];
}

// O TypeScript infere `nivel` do JSON como `number` genérico, não como o
// union restrito `1 | 2 | 3 | 4` — isso quebra o build de produção
// (`next build`/`tsc` estrito), mesmo funcionando normalmente no
// `next dev`. Reproduzido e confirmado com tsc real antes de corrigir
// (ver PROJECT_LOG.md, "BUG CORRIGIDO: erro de build — nivel do JSON").
// Cast único aqui, na fronteira onde o JSON "não tipado" entra no
// sistema — o resto do código usa KnowledgeConcept normalmente, sem
// precisar repetir esse cast em nenhum outro lugar.
const macroTyped = macro as KnowledgeFile;
const microTyped = micro as KnowledgeFile;

const ROLE_KNOWLEDGE: Record<Role, KnowledgeFile> = {
  TOP: top as KnowledgeFile,
  JUNGLE: jungle as KnowledgeFile,
  MIDDLE: mid as KnowledgeFile,
  BOTTOM: adc as KnowledgeFile,
  UTILITY: support as KnowledgeFile,
};

/**
 * Monta o contexto de conhecimento relevante para uma rota específica —
 * usado pela camada de IA (lib/coachAI.ts) para compor o prompt de
 * sistema. Inclui sempre macro; micro é incluído porque é fase 2 de
 * prioridade, mas a estrutura já suporta remover/adicionar sem quebrar
 * nada que dependa desta função.
 */
export function buildKnowledgeContext(role: Role): {
  macro: KnowledgeConcept[];
  micro: KnowledgeConcept[];
  role: KnowledgeConcept[];
} {
  return {
    macro: macroTyped.conceitos,
    micro: microTyped.conceitos,
    role: ROLE_KNOWLEDGE[role]?.conceitos ?? [],
  };
}

/**
 * Busca os conceitos (macro + específicos da rota) relacionados a uma
 * métrica específica — pensado para lib/coachAnalytics.ts/coachAI.ts:
 * quando o gap do usuário for, por exemplo, "csMin", esta função devolve
 * só os conceitos relevantes pra explicar/treinar aquilo, em vez de
 * mandar a biblioteca inteira pro prompt da IA a cada chamada (mais barato
 * e mais focado).
 */
export function findConceptsForMetric(metric: MetricKey, role: Role): KnowledgeConcept[] {
  const { macro: macroConceitos, role: roleConceitos } = buildKnowledgeContext(role);
  return [...roleConceitos, ...macroConceitos].filter((c) => c.metricas_relacionadas.includes(metric));
}

export const NIVEL_LABELS: Record<number, { titulo: string; tagline: string }> = {
  1: { titulo: "Fundamentos", tagline: "A base de tudo — farm, itens, timings básicos" },
  2: { titulo: "Leitura de Jogo", tagline: "Visão, cronômetro de objetivos, matchups" },
  3: { titulo: "Estratégia", tagline: "Rotações, prioridade de wave, controle de mapa" },
  4: { titulo: "Avançado", tagline: "Contra-jungle, macro pós-15min, trocas de objetivo" },
};

export interface NivelDaTrilha {
  nivel: 1 | 2 | 3 | 4;
  titulo: string;
  tagline: string;
  conceitos: KnowledgeConcept[];
}

/**
 * Monta a Trilha de Aprendizado completa de uma rota — os conceitos de
 * macro (aplicáveis a todas as rotas) + os específicos da rota, juntos e
 * agrupados por nível (1 a 4). Usado por components/TrilhaAprendizado.tsx.
 * Não inclui `micro` de propósito: são mecânicas gerais de combate, não
 * amarradas a rota nem a um nível de progressão claro.
 */
export function buildTrilhaAprendizado(role: Role): NivelDaTrilha[] {
  const { macro: macroConceitos, role: roleConceitos } = buildKnowledgeContext(role);
  const todos = [...macroConceitos, ...roleConceitos];

  return [1, 2, 3, 4].map((nivel) => ({
    nivel: nivel as 1 | 2 | 3 | 4,
    titulo: NIVEL_LABELS[nivel].titulo,
    tagline: NIVEL_LABELS[nivel].tagline,
    conceitos: todos.filter((c) => c.nivel === nivel),
  }));
}
