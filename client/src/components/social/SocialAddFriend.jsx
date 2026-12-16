import { useCallback, useEffect, useRef, useState } from "react";
import { SocialAvatar, SocialEmpty, SocialIcon, SocialIconButton, SocialSkeleton } from "./SocialPrimitives";
import { presenceText, socialRequest, socialUser } from "./socialModel";
import { socialReads } from "./socketReadCache";

export default function SocialAddFriend({ socket, isConnected, onOpenProfile, onOpenChat, onChanged, onBlocked }) {
  const [ownCode, setOwnCode] = useState(() => socialReads.get(socket, "friend-code"));
  const [loadingCode, setLoadingCode] = useState(() => !socialReads.get(socket, "friend-code"));
  const [codeError, setCodeError] = useState("");
  const [confirmRenew, setConfirmRenew] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyHint, setCopyHint] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);
  const [retry, setRetry] = useState(0);
  const codeInput = useRef(null), searchInput = useRef(null), mounted = useRef(true);

  useEffect(() => { mounted.current = true; searchInput.current?.focus({ preventScroll: true }); return () => { mounted.current = false; }; }, []);
  const loadCode = useCallback(async (renew = false) => {
    if (renew || !socialReads.get(socket, "friend-code")) setLoadingCode(true);
    setCodeError(""); setCopied(false); setCopyHint("");
    try {
      const result = renew ? await socialRequest(socket, "friends:code:regenerate") : await socialReads.load(socket, "friend-code", () => socialRequest(socket, "friends:code:get"));
      socialReads.set(socket, "friend-code", result);
      if (mounted.current) { setOwnCode(result); setConfirmRenew(false); }
    } catch (failure) { if (mounted.current) setCodeError(failure.message); }
    finally { if (mounted.current) setLoadingCode(false); }
  }, [socket]);
  useEffect(() => {
    if (isConnected) loadCode();
    const update = result => { socialReads.set(socket, "friend-code", result); setOwnCode(result); setConfirmRenew(false); setCopied(false); };
    socket.on("friends:code:updated", update);
    return () => socket.off("friends:code:updated", update);
  }, [socket, isConnected, loadCode]);
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(false), 2500); return () => clearTimeout(timer); }, [copied]);

  useEffect(() => {
    let active = true;
    const term = query.trim();
    setError("");
    const numeric = /^[\d\s-]+$/.test(term);
    const code = term.replace(/[\s-]/g, "");
    if (term.length < 2 || (numeric && code.length !== 9)) { setResults([]); setSearching(false); return; }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const result = await socialRequest(socket, numeric ? "friends:code:lookup" : "friends:search", numeric ? { code } : { query: term, limit: 15 });
        if (active) setResults(result.user ? [result.user] : result.users || []);
      } catch (failure) { if (active) setError(failure.message); }
      finally { if (active) setSearching(false); }
    }, 280);
    return () => { active = false; clearTimeout(timer); };
  }, [query, socket, retry]);

  const copy = async () => {
    if (!ownCode?.code) return;
    try { await navigator.clipboard.writeText(ownCode.formattedCode); setCopied(true); setCopyHint(""); }
    catch { codeInput.current?.focus(); codeInput.current?.select(); setCopyHint("Код выделен. Скопируйте его сочетанием Ctrl + C."); }
  };
  const request = async (raw, intent) => {
    if (busy) return;
    setBusy(raw.id); setError("");
    try {
      const event = intent === "accept" ? "friends:request:accept" : intent === "cancel" ? "friends:request:cancel" : "friends:request:send";
      const result = await socialRequest(socket, event, intent === "send" ? { targetUserId: raw.id } : { requestId: raw.requestId });
      if (!mounted.current) return;
      const status = intent === "cancel" ? "none" : intent === "accept" || result.friendship ? "friends" : "pending_sent";
      setResults(previous => previous.map(user => user.id === raw.id ? { ...user, friendshipStatus: status, requestId: result.request?.id } : user));
      onChanged?.();
    } catch (failure) { if (mounted.current) setError(failure.message); }
    finally { if (mounted.current) setBusy(null); }
  };

  return <div className="social-add-friend">
    <section className="social-friend-code" aria-labelledby="social-code-title">
      <div className="social-friend-code__heading"><h3 id="social-code-title">Ваш код дружбы</h3>{ownCode && <button type="button" className="social-text-link" disabled={loadingCode || !isConnected} onClick={() => setConfirmRenew(!confirmRenew)}>Новый код</button>}</div>
      <div className="social-friend-code__value"><input ref={codeInput} aria-label="Ваш код дружбы" readOnly value={ownCode?.formattedCode || ""} placeholder={loadingCode ? "Получаем код…" : "Код недоступен"} onClick={event => event.currentTarget.select()}/><SocialIconButton icon="copy" label={copied ? "Код скопирован" : "Скопировать код дружбы"} onClick={copy} disabled={!ownCode || loadingCode}/></div>
      <p className="social-friend-code__hint" role={copied || copyHint ? "status" : undefined}>{copied ? "Код скопирован" : copyHint || "Отправьте этот код другу — он найдёт ваш профиль."}</p>
      {confirmRenew && <div className="social-friend-code__confirm"><p>Старый код перестанет работать. Друзья и переписка сохранятся.</p><div><button type="button" className="social-button" disabled={loadingCode} onClick={() => loadCode(true)}>Сменить код</button><button type="button" className="social-text-link" onClick={() => setConfirmRenew(false)}>Отмена</button></div></div>}
      {codeError && <div className="social-error" role="alert"><span>{codeError}</span><button type="button" onClick={() => loadCode()}>Повторить</button></div>}
    </section>
    <div className="social-add-friend__search"><label htmlFor="social-find-friend">Найти друга</label><div className="social-search"><SocialIcon name="search" size={18}/><input id="social-find-friend" ref={searchInput} type="search" maxLength={64} autoComplete="off" placeholder="Код дружбы или никнейм" value={query} onChange={event => setQuery(event.target.value)}/>{query && <SocialIconButton icon="close" label="Очистить поиск" onClick={() => { setQuery(""); searchInput.current?.focus(); }}/>}</div></div>
    {error && <div className="social-error" role="alert"><span>{error}</span><button type="button" onClick={() => setRetry(value => value + 1)}>Повторить</button></div>}
    <div className="social-add-friend__results" aria-live="polite" aria-busy={searching}>
      {searching && !results.length ? <SocialSkeleton/> : results.length ? results.map(raw => {
        const contact = socialUser(raw);
        const status = raw.friendshipStatus;
        return <div className="social-found-user" key={contact.id}>
          <SocialAvatar user={contact}/><div className="social-found-user__identity"><button type="button" className="social-text-button" onClick={event => onOpenProfile(contact, event)}>{contact.nickname}</button><span>{status === "friends" ? "Уже в друзьях" : status === "pending_sent" ? "Заявка отправлена" : status === "pending_received" ? "Хочет добавить вас в друзья" : presenceText(contact)}</span></div>
          {status === "friends" ? <button type="button" className="social-button" disabled={searching} onClick={() => onOpenChat(contact)}>Написать</button> : status === "pending_sent" ? <button type="button" className="social-text-link" disabled={Boolean(busy) || searching} onClick={() => request(raw, "cancel")}>Отменить</button> : status?.startsWith("blocked") ? <span className="social-found-user__unavailable">Недоступен</span> : <button type="button" className="social-button" disabled={Boolean(busy) || !isConnected || searching} onClick={() => request(raw, status === "pending_received" ? "accept" : "send")}>{busy === raw.id ? "Подождите…" : status === "pending_received" ? "Принять" : "Добавить"}</button>}
        </div>;
      }) : query.trim().length >= 2 && !error ? <SocialEmpty icon="search" title={/^[\d\s-]+$/.test(query) && query.replace(/[\s-]/g, "").length !== 9 ? "В коде дружбы 9 цифр" : "Игрок не найден"}>Проверьте код или попробуйте другой никнейм.</SocialEmpty> : null}
    </div>
    <button type="button" className="social-add-friend__blocked social-text-link" onClick={onBlocked}>Заблокированные игроки</button>
  </div>;
}
