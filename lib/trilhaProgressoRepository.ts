/**
 * Progresso da Trilha de Aprendizado — ver sql/010_trilha_progresso_schema.sql
 * e PROJECT_LOG.md ("TRILHA DE APRENDIZADO"). Todo nível é sempre
 * acessível (sem trava/cadeado) — isso só registra o que o usuário já
 * viu/já fez o quiz, pra mostrar um selo visual, nada mais.
 */
import { getSupabaseAdmin } from "./supabaseAdmin";
import type { Role } from "./types";

export interface TrilhaProgressoItem {
  rota: Role;
  nivel: 1 | 2 | 3 | 4;
  concluido: boolean;
  pontuacaoQuiz: number | null;
  totalPerguntasQuiz: number | null;
}

/** Busca o progresso salvo de uma rota inteira (os 4 níveis) — níveis
 * sem registro ainda vêm como "não concluído" (comportamento padrão
 * seguro, não requer nenhuma linha pré-existente no banco). */
export async function getTrilhaProgresso(userId: string, role: Role, client = getSupabaseAdmin()): Promise<TrilhaProgressoItem[]> {
  const { data, error } = await client.from("trilha_progresso").select("nivel, concluido, pontuacao_quiz, total_perguntas_quiz").eq("usuario_id", userId).eq("rota", role);

  if (error) {
    console.error("Falha ao buscar trilha_progresso (seguindo com progresso vazio):", error.message ?? error);
  }

  const porNivel = new Map((data ?? []).map((r: any) => [r.nivel, r]));
  return [1, 2, 3, 4].map((nivel) => {
    const row = porNivel.get(nivel);
    return {
      rota: role,
      nivel: nivel as 1 | 2 | 3 | 4,
      concluido: row?.concluido ?? false,
      pontuacaoQuiz: row?.pontuacao_quiz ?? null,
      totalPerguntasQuiz: row?.total_perguntas_quiz ?? null,
    };
  });
}

/** Grava o resultado do quiz de um nível — upsert (cria se não existe,
 * atualiza se já existe), sempre marca `concluido=true` (o quiz pode ser
 * refeito, mas uma vez visto o nível fica com o selo pra sempre — não é
 * uma prova que precisa ser "readquirida"). */
export async function saveTrilhaProgresso(
  userId: string,
  role: Role,
  nivel: 1 | 2 | 3 | 4,
  pontuacaoQuiz: number,
  totalPerguntasQuiz: number,
  client = getSupabaseAdmin()
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await client.from("trilha_progresso").upsert(
    {
      usuario_id: userId,
      rota: role,
      nivel,
      concluido: true,
      pontuacao_quiz: pontuacaoQuiz,
      total_perguntas_quiz: totalPerguntasQuiz,
      atualizado_em: new Date().toISOString(),
    },
    { onConflict: "usuario_id,rota,nivel" }
  );

  if (error) return { ok: false, error: error.message ?? String(error) };
  return { ok: true };
}
