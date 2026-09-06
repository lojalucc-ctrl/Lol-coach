import { useState } from "react";
import { getProfileIconUrl } from "../lib/riotAssets";

interface Props {
  profileIconId: number;
  ddragonVersion: string;
  gameName: string;
}

/**
 * Avatar do dashboard — ícone de invocador real (Data Dragon) em vez das
 * iniciais do nome. Se a imagem falhar (ex.: ID de ícone muito novo,
 * ainda não presente no patch cacheado), cai pras iniciais de verdade,
 * não deixa um círculo vazio/quebrado.
 */
export default function SummonerAvatar({ profileIconId, ddragonVersion, gameName }: Props) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <div className="avatar">{gameName.slice(0, 2).toUpperCase()}</div>;
  }

  return (
    <div className="avatar">
      <img
        src={getProfileIconUrl(profileIconId, ddragonVersion)}
        alt=""
        className="summoner-icon"
        onError={() => setFailed(true)}
      />
    </div>
  );
}
