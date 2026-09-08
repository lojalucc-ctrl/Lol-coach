/**
 * Detecção de "buraco" de composição — lógica de REGRA simples, sem IA
 * (pedido do usuário: barato e rápido, já que temos o dado). Usa os
 * campos `tipoDano` e `classe` de cada campeão, já importados da
 * planilha real (ver champion_reference).
 *
 * Se um campeão do time não tem referência cadastrada ainda, ele
 * simplesmente não conta pra nenhuma categoria — não quebra a análise,
 * só a deixa um pouco menos precisa (mesma filosofia de sempre: nunca
 * travar por falta de dado).
 */
import type { ChampionReference } from "./championReferenceRepository";

export interface CompositionGap {
  tipo: "sem_dano_magico" | "sem_dano_fisico" | "sem_frontline" | "sem_iniciacao";
  mensagem: string;
}

const CLASSES_FRONTLINE = ["tanque", "tank", "lutador", "fighter", "bruiser"];
const CLASSES_INICIACAO = ["tanque", "tank", "lutador", "fighter", "bruiser", "assassino", "assassin"];

function normaliza(texto: string | null | undefined): string {
  return (texto ?? "").toLowerCase().trim();
}

/**
 * Analisa os 5 campeões de UM time (o do usuário, tipicamente) e aponta
 * lacunas de composição. Times com menos de 5 referências encontradas
 * ainda são analisados com o que tiver — só fica menos confiável quanto
 * menos dado existir.
 */
export function detectCompositionGaps(championRefs: (ChampionReference | null)[]): CompositionGap[] {
  const validos = championRefs.filter((c): c is ChampionReference => c !== null);
  if (validos.length === 0) return [];

  const gaps: CompositionGap[] = [];

  const temDanoMagico = validos.some((c) => {
    const tipo = normaliza(c.tipoDano);
    return tipo.includes("mág") || tipo.includes("mist");
  });
  const temDanoFisico = validos.some((c) => {
    const tipo = normaliza(c.tipoDano);
    return tipo.includes("físic") || tipo.includes("mist");
  });
  const temFrontline = validos.some((c) => CLASSES_FRONTLINE.some((cls) => normaliza(c.classe).includes(cls)));
  const temIniciacao = validos.some((c) => CLASSES_INICIACAO.some((cls) => normaliza(c.classe).includes(cls)));

  if (!temDanoMagico) {
    gaps.push({
      tipo: "sem_dano_magico",
      mensagem: "Seu time é 100% dano físico — o time inimigo pode construir só armadura e reduzir bastante o dano de vocês.",
    });
  }
  if (!temDanoFisico) {
    gaps.push({
      tipo: "sem_dano_fisico",
      mensagem: "Seu time é 100% dano mágico — o time inimigo pode construir só resistência mágica e reduzir bastante o dano de vocês.",
    });
  }
  if (!temFrontline) {
    gaps.push({
      tipo: "sem_frontline",
      mensagem: "Seu time não tem ninguém de frontline (tanque/lutador) — cuidado em lutas de time, vocês podem ficar expostos.",
    });
  }
  if (!temIniciacao) {
    gaps.push({
      tipo: "sem_iniciacao",
      mensagem: "Seu time não tem uma iniciação clara — pode ser difícil começar uma luta de time em condições favoráveis.",
    });
  }

  return gaps;
}
