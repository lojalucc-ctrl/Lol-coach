import { useEffect, useState } from "react";
import { easeOutCubic } from "../lib/easing";

/**
 * Conta de 0 até `value` com easing suave. Efeito propositalmente pensado
 * em psicologia de jogo: números que "sobem" na tela dão uma sensação de
 * conquista imediata muito maior do que o número já aparecendo pronto —
 * é o mesmo princípio por trás da contagem de XP/gold ao fim de uma
 * partida de LoL.
 */
function useCountUp(target: number, duration = 900): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    let raf: number;
    const start = performance.now();

    function tick(now: number) {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      setValue(target * easeOutCubic(t));
      if (t < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return value;
}

interface Props {
  value: number;
  decimals?: number;
  suffix?: string;
  duration?: number;
  className?: string;
}

export default function AnimatedCounter({ value, decimals = 0, suffix = "", duration = 900, className }: Props) {
  const current = useCountUp(value, duration);
  return (
    <span className={className}>
      {current.toFixed(decimals)}
      {suffix}
    </span>
  );
}
