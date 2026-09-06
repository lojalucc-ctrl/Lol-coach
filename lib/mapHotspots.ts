/**
 * Zonas de risco de gank no Summoner's Rift — conteúdo adaptado do
 * protótipo em React puro (lol-coach-prototype.jsx) enviado pelo usuário,
 * ajustado pro layout do projeto real. São conceitos gerais de leitura de
 * mapa (não específicos de uma rota só), por isso ficam num arquivo à
 * parte em vez de dentro de um dos arquivos de rota em lib/knowledge/.
 */
export type RiscoNivel = "baixo" | "medio" | "alto";

export interface MapHotspot {
  id: string;
  x: number; // % da largura do mapa
  y: number; // % da altura do mapa
  label: string;
  risco: RiscoNivel;
  descricao: string;
}

export const MAP_HOTSPOTS: MapHotspot[] = [
  {
    id: "blue",
    x: 30,
    y: 68,
    label: "Blue Buff",
    risco: "medio",
    descricao: "Ponto de passagem do jungler no início do jogo. Se ele sumiu do mapa perto do minuto 2-3, pode estar nessa área ou vindo dela.",
  },
  {
    id: "red",
    x: 70,
    y: 32,
    label: "Red Buff",
    risco: "medio",
    descricao: "Espelho do Blue Buff, do lado vermelho. Controlar a visão aqui ajuda a prever a rota de clear do jungler inimigo.",
  },
  {
    id: "baron",
    x: 22,
    y: 22,
    label: "Covil do Barão",
    risco: "alto",
    descricao: "Zona crítica no meio/late game. Sem visão aqui, seu time pode ser flanqueado durante uma disputa de Barão.",
  },
  {
    id: "dragon",
    x: 78,
    y: 78,
    label: "Covil do Dragão",
    risco: "alto",
    descricao: "Objetivo disputado o jogo inteiro. Gank em cima de quem está fazendo vision check aqui é muito comum.",
  },
  {
    id: "toprio",
    x: 38,
    y: 40,
    label: "Bush do Rio (Topo)",
    risco: "alto",
    descricao: "Um dos dois pontos mais comuns de onde o gank vem contra a rota do topo. Ward aqui reduz drasticamente o risco.",
  },
  {
    id: "botrio",
    x: 62,
    y: 60,
    label: "Bush do Rio (Bot)",
    risco: "alto",
    descricao: "Equivalente do lado inferior do mapa. Fica de olho nesse timer de ward se você joga bot ou suporte.",
  },
  {
    id: "tritop",
    x: 18,
    y: 42,
    label: "Tri-bush (Topo)",
    risco: "alto",
    descricao: "Fica colada na lane do topo. Sem visão aqui, o jungler pode chegar quase em cima de você sem aviso nenhum.",
  },
  {
    id: "tribot",
    x: 82,
    y: 58,
    label: "Tri-bush (Bot)",
    risco: "alto",
    descricao: "A versão da bot lane da tri-bush. É o ponto de gank mais comum contra duplas que empurram demais.",
  },
  {
    id: "midriver",
    x: 50,
    y: 50,
    label: "Brush Central (Mid)",
    risco: "medio",
    descricao: "Controla a passagem entre as duas metades do mapa. Perder essa visão facilita rotações surpresa do inimigo.",
  },
];
