import { useEffect, useRef, useState } from "react";
import { SocialAvatar, SocialEmpty, SocialIcon, SocialIconButton } from "./SocialPrimitives";
import { socialRequest } from "./socialModel";

export default function SocialForwardPicker({ socket, message, scope, contacts, clan, onClose, onSent }) {
  const [query, setQuery] = useState(""), [selected, setSelected] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const search = useRef(null), pending = useRef(false);
  useEffect(() => { search.current?.focus({ preventScroll: true }); }, []);
  const targets = [...contacts.filter(user => !user.isBlocked && (user.isFriend || user.conversationId)).map(user => ({ ...user, kind: "user" })), ...(clan ? [{ id: clan.id, nickname: clan.name, avatarUrl: clan.avatarUrl, kind: "clan" }] : [])].filter(target => target.nickname.toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru")));
  const send = async () => {
    if (!selected || pending.current) return;
    pending.current = true;
    setBusy(true); setError("");
    try { await socialRequest(socket, "chat:message:forward", { scope, messageId: message.id, target: { kind: selected.kind, id: selected.id } }); onSent(selected); }
    catch (failure) { pending.current = false; setError(failure.message); setBusy(false); }
  };
  return <section className="social-forward-picker" aria-label="Переслать сообщение" onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); } }}>
    <div className="social-subview-heading"><SocialIconButton icon="back" label="Отменить пересылку" onClick={onClose}/><h3>Переслать сообщение</h3></div>
    <p className="social-forward-picker__preview">{message.type === "game_invite" ? "Приглашение в игру" : message.content}</p>
    <div className="social-search"><SocialIcon name="search" size={17}/><input ref={search} type="search" aria-label="Найти чат для пересылки" placeholder="Найти чат" value={query} onChange={event => setQuery(event.target.value)}/></div>
    <div className="social-forward-picker__targets">{targets.length ? targets.map(target => <button type="button" className={`social-forward-target ${selected?.id === target.id && selected?.kind === target.kind ? "is-selected" : ""}`} key={`${target.kind}:${target.id}`} aria-pressed={selected?.id === target.id && selected?.kind === target.kind} onClick={() => setSelected(target)}><SocialAvatar user={target} presence={false}/><strong>{target.nickname}</strong>{selected?.id === target.id && selected?.kind === target.kind && <SocialIcon name="check" size={18}/>}</button>) : <SocialEmpty title="Чат не найден">Попробуйте другой никнейм.</SocialEmpty>}</div>
    {error && <div className="social-error" role="alert">{error}</div>}
    <div className="social-forward-picker__footer"><button type="button" className="social-button social-button--primary" disabled={!selected || busy} onClick={send}>{busy ? "Пересылаем…" : "Переслать"}</button></div>
  </section>;
}
