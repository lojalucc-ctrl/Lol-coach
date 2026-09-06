import { getChampionIconUrl, getProfileIconUrl, getRankEmblemUrl, getBracketEmblemUrl, getMapImageUrl } from "../lib/riotAssets";

describe("getChampionIconUrl", () => {
  it("monta a URL do Data Dragon com o campeão e a versão certos", () => {
    expect(getChampionIconUrl("Ahri", "14.24.1")).toBe("https://ddragon.leagueoflegends.com/cdn/14.24.1/img/champion/Ahri.png");
  });

  it("funciona com nomes de campeão sem espaço (ex.: MonkeyKing pro Wukong)", () => {
    expect(getChampionIconUrl("MonkeyKing", "14.24.1")).toContain("MonkeyKing.png");
  });
});

describe("getProfileIconUrl", () => {
  it("monta a URL do ícone de invocador", () => {
    expect(getProfileIconUrl(29, "14.24.1")).toBe("https://ddragon.leagueoflegends.com/cdn/14.24.1/img/profileicon/29.png");
  });
});

describe("getRankEmblemUrl", () => {
  it("monta a URL do emblema pra cada um dos 10 tiers reais", () => {
    const tiers = ["IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER"];
    for (const tier of tiers) {
      const url = getRankEmblemUrl(tier);
      expect(url).toContain(tier.toLowerCase() + ".svg");
      expect(url.startsWith("https://raw.communitydragon.org/")).toBe(true);
    }
  });

  it("cai pro emblema unranked quando o tier é null/vazio/desconhecido", () => {
    expect(getRankEmblemUrl(null)).toContain("unranked.svg");
    expect(getRankEmblemUrl("")).toContain("unranked.svg");
    expect(getRankEmblemUrl("ALGO_QUE_NAO_EXISTE")).toContain("unranked.svg");
  });
});

describe("getBracketEmblemUrl", () => {
  it("usa o tier mais alto de cada bracket como representante", () => {
    expect(getBracketEmblemUrl(0)).toContain("bronze.svg"); // Ferro/Bronze -> Bronze
    expect(getBracketEmblemUrl(1)).toContain("silver.svg"); // Prata -> Prata
    expect(getBracketEmblemUrl(2)).toContain("platinum.svg"); // Ouro/Platina -> Platina
    expect(getBracketEmblemUrl(3)).toContain("diamond.svg"); // Esmeralda/Diamante -> Diamante
    expect(getBracketEmblemUrl(4)).toContain("challenger.svg"); // Mestre+ -> Challenger
  });

  it("não quebra com um bracketId fora do intervalo (devolve unranked)", () => {
    expect(getBracketEmblemUrl(99)).toContain("unranked.svg");
  });
});

describe("getMapImageUrl", () => {
  it("monta a URL oficial do mapa do Summoner's Rift (map11)", () => {
    expect(getMapImageUrl("14.24.1")).toBe("https://ddragon.leagueoflegends.com/cdn/14.24.1/img/map/map11.png");
  });
});
