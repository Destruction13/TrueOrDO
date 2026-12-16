import { useEffect, useRef, useState } from "react";
import { SocialAvatar, SocialEmpty, SocialIcon, SocialIconButton, SocialSkeleton } from "./SocialPrimitives";
import { presenceText, socialRequest, socialUser } from "./socialModel";
import { socialReads } from "./socketReadCache";

export default function SocialGroupMembers({ clanId, socket, contacts, currentUserId, onBack, onOpenProfile, onInfo, initialInfo }) {
  const [info, setInfo] = useState(initialInfo || null), [loading, setLoading] = useState(!initialInfo), [error, setError] = useState("");
  const [inviting, setInviting] = useState(false), [query, setQuery] = useState(""), [busy, setBusy] = useState(null);
  const [sent, setSent] = useState([]), [retry, setRetry] = useState(0);
  const root = useRef(null);
  useEffect(() => { root.current?.querySelector(inviting ? 'input' : 'button')?.focus({ preventScroll: true }); }, [inviting]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      setError("");
      try { const result = await socialReads.load(socket, `group:${clanId}`, () => socialRequest(socket, "chat:group:info", { clanId })); if (active) { setInfo(result); onInfo?.(result); } }
      catch (failure) { if (active) setError(failure.message); }
      finally { if (active) setLoading(false); }
    };
    load();
    const update = data => { if (data.clanId === clanId) load(); };
    const events = ["clan:member:joined", "clans:member:joined", "clans:member:left", "clans:member:kicked", "clans:member:role:changed"];
    const presence = data => setInfo(current => current && ({ ...current, members: current.members.map(member => String(member.user.id) === String(data.userId) ? { ...member, user: { ...member.user, ...data } } : member) }));
    events.forEach(event => socket.on(event, update));
    socket.on("connect", load);
    socket.on("friends:status:update", presence);
    socket.on("profile:status:updated", presence);
    return () => { active = false; events.forEach(event => socket.off(event, update)); socket.off("connect", load); socket.off("friends:status:update", presence); socket.off("profile:status:updated", presence); };
  }, [clanId, socket, retry, onInfo]);
  const invite = async user => {
    if (busy) return;
    setBusy(user.id); setError("");
    try { await socialRequest(socket, "clan:invite:send", { clanId, targetUserId: user.id }); setSent(ids => [...ids, user.id]); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(null); }
  };
  const memberIds = new Set(info?.members.map(member => member.user.id));
  const candidates = contacts.filter(user => user.isFriend && !memberIds.has(user.id) && user.nickname.toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru")));
  const invited = new Set([...(info?.pendingInviteeIds || []), ...sent]);
  return <section ref={root} className="social-group-panel" aria-label={inviting ? "Пригласить в групповой чат" : "Участники группового чата"} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (inviting) setInviting(false); else onBack(); } }}>
    <div className="social-subview-heading"><SocialIconButton icon="back" label={inviting ? "Назад к участникам" : "Вернуться к переписке"} onClick={() => inviting ? setInviting(false) : onBack()}/><h3>{inviting ? "Пригласить друзей" : `Участники${info ? ` · ${info.total}` : ""}`}</h3>{!inviting && info?.canInvite && <button type="button" className="social-text-link" onClick={() => setInviting(true)}><SocialIcon name="request" size={17}/>Пригласить</button>}</div>
    {inviting && <div className="social-search"><SocialIcon name="search" size={17}/><input type="search" aria-label="Найти друга для приглашения" placeholder="Найти друга" value={query} onChange={event => setQuery(event.target.value)}/></div>}
    {error && <div className="social-error" role="alert"><span>{error}</span><button type="button" onClick={() => setRetry(value => value + 1)}>Повторить</button></div>}
    <div className="social-group-panel__scroll">{loading ? <SocialSkeleton/> : inviting ? candidates.length ? candidates.map(user => <div className="social-group-member" key={user.id}><SocialAvatar user={user}/><div><strong>{user.nickname}</strong><span>{invited.has(user.id) ? "Приглашение отправлено" : presenceText(user)}</span></div><button type="button" className="social-button" disabled={Boolean(busy) || invited.has(user.id)} onClick={() => invite(user)}>{invited.has(user.id) ? "Отправлено" : busy === user.id ? "Отправляем…" : "Пригласить"}</button></div>) : <SocialEmpty icon="friends" title="Больше некого пригласить">Добавьте друга или попробуйте другой никнейм.</SocialEmpty> : info?.members.map(member => {
      const user = socialUser(member.user);
      return <button type="button" key={user.id} className="social-group-member social-group-member--button" aria-label={`Профиль участника ${user.nickname}`} onClick={event => onOpenProfile(user, event)}><SocialAvatar user={user}/><div><strong>{user.nickname}{String(user.id) === String(currentUserId) ? " · вы" : ""}</strong><span>{presenceText(user)}</span></div><small>{({ leader: "Владелец", moderator: "Модератор" })[member.role] || ""}</small></button>;
    })}</div>
    {!inviting && info && !info.canInvite && <p className="social-group-panel__hint">Приглашать друзей могут владелец и модераторы группы.</p>}
  </section>;
}
