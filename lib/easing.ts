/**
 * Easing cúbico de saída — usado pelo AnimatedCounter para a contagem
 * "subir" com desaceleração suave no final, em vez de andamento linear
 * (efeito mais parecido com contagem de XP/gold no fim de partida do LoL).
 * Fica em lib/ (não em components/) porque é lógica pura, sem React —
 * mesmo padrão do resto do projeto.
 */
export function easeOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - clamped, 3);
}
