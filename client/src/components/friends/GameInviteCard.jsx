import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SOCIAL_GAMES, socialGamePath } from "../social/socialModel";
import { SocialIcon } from "../social/SocialPrimitives";

export default function GameInviteCard({ metadata, isOwn, socket }) {
  const [state, setState] = useState("checking");
  const [retry, setRetry] = useState(0);
  const navigate = useNavigate();
  const type = metadata?.gameType;
  const code = metadata?.roomCode;
  const game = SOCIAL_GAMES[type];
  useEffect(() => {
    let active = true;
    if (!game || !/^[a-z0-9]{4,12}$/i.test(code || "") || !socket) { setState("unavailable"); return; }
    let timer;
    const validate = () => {
      setState("checking");
      clearTimeout(timer);
      timer = setTimeout(() => { if (active) setState("unknown"); }, 8000);
      socket.emit("game:room:validate", { gameType: type, roomCode: code }, response => {
        clearTimeout(timer);
        if (active) setState(typeof response?.isValid === "boolean" ? response.isValid ? "available" : "expired" : "unknown");
      });
    };
    validate();
    socket.on("connect", validate);
    return () => { active = false; clearTimeout(timer); socket.off("connect", validate); };
  }, [socket, type, code, game, retry]);
  if (!metadata) return null;
  return <div className="social-game-invite">
    <div className="social-game-invite__heading">{game && <img src={game.cover} alt=""/>}<div><span>{isOwn ? "Вы пригласили в игру" : "Приглашение в игру"}</span><strong>{game?.name || metadata.gameName || "Игра"}</strong></div></div>
    <p>Комната {code}</p>
    {state === "expired" || state === "unavailable" ? <span className="social-game-invite__expired">Комната закрыта</span> : !isOwn && <button type="button" className="social-button" disabled={state === "checking"} onClick={() => { if (state === "unknown") setRetry(value => value + 1); else { const path = socialGamePath(type, code); if (path) navigate(path); } }}><SocialIcon name="game" size={16}/>{state === "checking" ? "Проверяем комнату…" : state === "unknown" ? "Проверить снова" : "Присоединиться"}</button>}
  </div>;
}
