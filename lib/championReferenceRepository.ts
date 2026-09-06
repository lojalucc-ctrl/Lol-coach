/**
 * Leitura da referência de campeões (ver sql/011 + sql/012) — alimenta a
 * IA de partida ao vivo. Tabela pode estar vazia (o usuário ainda não
 * importou a planilha) — todo retorno aqui é defensivo, nunca quebra a
 * análise por falta de dado, só a deixa mais pobre (a IA cai pro
 * conhecimento geral dela).
 */
import { getSupabaseAdmin } from "./supabaseAdmin";

export interface ChampionReference {
  campeao: string;
  nomeExibicao: string | null;
  titulo: string | null;
  rotas: string[] | null;
  dificuldade: string | null;
  tipoDano: string | null;
  classe: string | null;
  itensIniciais: string[] | null;
  itensCore: string[] | null;
  botas: string | null;
  itensSituacionais: string[] | null;
  arvorePrincipal: string | null;
  runaKeystone: string | null;
  runasPrincipaisRestantes: string[] | null;
  arvoreSecundaria: string | null;
  runasSecundarias: string[] | null;
  fragmentos: string[] | null;
  pontosFortes: string[] | null;
  pontosFracos: string[] | null;
  notasPlaystyle: string | null;
}

function mapRow(data: any): ChampionReference {
  return {
    campeao: data.campeao,
    nomeExibicao: data.nome_exibicao,
    titulo: data.titulo,
    rotas: data.rotas,
    dificuldade: data.dificuldade,
    tipoDano: data.tipo_dano,
    classe: data.classe,
    itensIniciais: data.itens_iniciais,
    itensCore: data.itens_core,
    botas: data.botas,
    itensSituacionais: data.itens_situacionais,
    arvorePrincipal: data.arvore_principal,
    runaKeystone: data.runa_keystone,
    runasPrincipaisRestantes: data.runas_principais_restantes,
    arvoreSecundaria: data.arvore_secundaria,
    runasSecundarias: data.runas_secundarias,
    fragmentos: data.fragmentos,
    pontosFortes: data.pontos_fortes,
    pontosFracos: data.pontos_fracos,
    notasPlaystyle: data.notas_playstyle,
  };
}

export async function getChampionReference(campeao: string, client = getSupabaseAdmin()): Promise<ChampionReference | null> {
  const { data, error } = await client.from("champion_reference").select("*").eq("campeao", campeao).single();
  if (error || !data) return null;
  return mapRow(data);
}

export interface MatchupNote {
  notas: string;
  resultado: string | null;
  quemLevaVantagem: string | null;
}

/** Busca nota de matchup — tenta primeiro a versão específica da rota,
 * depois a genérica (rota nula = vale pra qualquer rota — é o caso da
 * planilha real importada, que não distingue por rota). */
export async function getMatchupNote(campeao: string, adversario: string, rota: string, client = getSupabaseAdmin()): Promise<MatchupNote | null> {
  const { data: especifica } = await client
    .from("champion_matchup_notes")
    .select("notas, resultado, quem_leva_vantagem")
    .eq("campeao", campeao)
    .eq("adversario", adversario)
    .eq("rota", rota)
    .single();
  if (especifica) return { notas: especifica.notas, resultado: especifica.resultado, quemLevaVantagem: especifica.quem_leva_vantagem };

  const { data: generica } = await client
    .from("champion_matchup_notes")
    .select("notas, resultado, quem_leva_vantagem")
    .eq("campeao", campeao)
    .eq("adversario", adversario)
    .is("rota", null)
    .single();
  if (generica) return { notas: generica.notas, resultado: generica.resultado, quemLevaVantagem: generica.quem_leva_vantagem };

  return null;
}

/** Busca a referência de vários campeões de uma vez (usado pro time
 * inimigo inteiro no pré-jogo) — devolve só os que existem, sem erro
 * pros que não têm linha ainda. */
export async function getChampionReferencesBulk(campeoes: string[], client = getSupabaseAdmin()): Promise<Map<string, ChampionReference>> {
  if (campeoes.length === 0) return new Map();
  const { data, error } = await client.from("champion_reference").select("*").in("campeao", campeoes);
  const map = new Map<string, ChampionReference>();
  if (error || !data) return map;
  for (const row of data) {
    map.set(row.campeao, mapRow(row));
  }
  return map;
}
