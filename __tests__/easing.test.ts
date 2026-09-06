import { easeOutCubic } from "../lib/easing";

describe("easeOutCubic", () => {
  it("começa em 0", () => {
    expect(easeOutCubic(0)).toBeCloseTo(0);
  });

  it("termina em 1", () => {
    expect(easeOutCubic(1)).toBeCloseTo(1);
  });

  it("é crescente ao longo do tempo (sem saltos pra trás)", () => {
    const samples = [0, 0.2, 0.4, 0.6, 0.8, 1].map(easeOutCubic);
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i]).toBeGreaterThanOrEqual(samples[i - 1]);
    }
  });

  it("desacelera perto do fim (característica do ease-out): o avanço entre 0.8 e 1.0 é menor que entre 0 e 0.2", () => {
    const deltaInicio = easeOutCubic(0.2) - easeOutCubic(0);
    const deltaFim = easeOutCubic(1) - easeOutCubic(0.8);
    expect(deltaFim).toBeLessThan(deltaInicio);
  });

  it("nunca ultrapassa o intervalo [0,1] mesmo com t fora da faixa", () => {
    expect(easeOutCubic(-5)).toBeCloseTo(0);
    expect(easeOutCubic(5)).toBeCloseTo(1);
  });
});
