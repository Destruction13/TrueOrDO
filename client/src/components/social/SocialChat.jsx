import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import ChatMessage from "../friends/ChatMessage";
import SocialForwardPicker from "./SocialForwardPicker";
import SocialGroupMembers from "./SocialGroupMembers";
import SocialMessageMenu from "./SocialMessageMenu";
import { SocialAvatar, SocialEmpty, SocialIcon, SocialIconButton, SocialSkeleton } from "./SocialPrimitives";
import { activeSocialGame, mergeMessages, presenceText, readSocialStorage, socialRequest, writeSocialStorage } from "./socialModel";
import { chatSnapshots, socialReads } from "./socketReadCache";

const savedChatPositions = new Map();

export default function SocialChat({ partner, socket, currentUserId, onBack, onActivePartnerChange, onUpdate, isExpanded, onToggleExpand, onMinimize, onOpenProfile, profileOpen, contacts = [], clan }) {
  const isClan = partner.kind === "clan";
  const snapshotKey = `${currentUserId}:${isClan ? "clan" : "direct"}:${partner.id}`;
  const [snapshot] = useState(() => chatSnapshots.get(socket, snapshotKey));
  const location = useLocation();
  const activeGame = activeSocialGame(location.pathname, location.search);
  const [messages, setMessages] = useState(snapshot?.messages || []);
  const [conversationId, setConversationId] = useState(snapshot?.conversationId || partner.conversationId || null);
  const [loading, setLoading] = useState(!snapshot);
  const [olderLoading, setOlderLoading] = useState(false);
  const [hasMore, setHasMore] = useState(snapshot?.hasMore || false);
  const [blocked, setBlocked] = useState(Boolean(partner.isBlocked));
  const [sending, setSending] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [inviteSent, setInviteSent] = useState(false);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(socket.connected);
  const [composerFocused, setComposerFocused] = useState(false);
  const draftKey = `partychaos:chat-draft:${currentUserId}:${isClan ? "clan:" : ""}${partner.id}`;
  const [draft, setDraft] = useState(() => readSocialStorage(draftKey, ""));
  const [firstUnreadId, setFirstUnreadId] = useState(null);
  const [actionMenu, setActionMenu] = useState(null);
  const actionMenuRef = useRef(null);
  actionMenuRef.current = actionMenu;
  const actionMessage = messages.find(message => message.id === actionMenu?.id);
  const menuId = useId();
  const closeActionMenu = useCallback((restoreFocus = false) => {
    if (actionMenuRef.current !== actionMenu) return;
    if (restoreFocus && actionMenu?.opener?.isConnected) actionMenu.opener.focus({ preventScroll: true });
    setActionMenu(null);
  }, [actionMenu]);
  const [editing, setEditing] = useState(null), [replying, setReplying] = useState(null), [forwarding, setForwarding] = useState(null);
  const [membersOpen, setMembersOpen] = useState(false), [groupInfo, setGroupInfo] = useState(snapshot?.groupInfo || null), [notice, setNotice] = useState("");
  const [acting, setActing] = useState(false);
  const savedDraft = useRef(""), groupRead = useRef({ at: 0, pending: 0 });
  const container = useRef(null), input = useRef(null), alive = useRef(true);
  const scroll = useRef({ bottom: true, prependHeight: null, initial: true });
  const viewportSize = useRef(null);
  const readSeq = useRef(-1), readingSeq = useRef(-1), loadVersion = useRef(0);
  const sendingRef = useRef(false);
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;
  const historyReady = useRef(Boolean(snapshot));

  useEffect(() => {
    if (!loading && historyReady.current) chatSnapshots.set(socket, snapshotKey, { messages, conversationId, hasMore, groupInfo });
  }, [socket, snapshotKey, messages, conversationId, hasMore, groupInfo, loading]);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useLayoutEffect(() => () => {
    const element = container.current;
    if (element) savedChatPositions.set(draftKey, { top: element.scrollTop, bottom: scroll.current.bottom });
    if (savedChatPositions.size > 100) savedChatPositions.delete(savedChatPositions.keys().next().value);
  }, [draftKey]);
  useEffect(() => { if (!editing) writeSocialStorage(draftKey, draft); }, [draftKey, draft, editing]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(""), 3500); return () => clearTimeout(timer); }, [notice]);
  useEffect(() => {
    onActivePartnerChange?.(isClan ? null : partner.id);
    return () => onActivePartnerChange?.(null);
  }, [isClan, partner.id, onActivePartnerChange]);

  const loadHistory = useCallback(async () => {
    const version = ++loadVersion.current;
    if (!historyReady.current) setLoading(true);
    setError("");
    try {
      const [result, info] = await socialReads.load(socket, `history:${snapshotKey}`, async () => {
        if (isClan) await socialRequest(socket, "clans:chat:join", { clanId: partner.id });
        return Promise.all([
        socialRequest(socket, isClan ? "clans:messages" : "messages:history", isClan ? { clanId: partner.id, limit: 50 } : { odlerId: partner.id, limit: 50 }),
        isClan ? socialRequest(socket, "chat:group:info", { clanId: partner.id }) : Promise.resolve(null),
        ]);
      });
      if (!alive.current || version !== loadVersion.current) return;
      setMessages(previous => mergeMessages(previous, result.messages || []));
      if (info) setGroupInfo(info);
      setConversationId(result.conversationId || null);
      setHasMore(Boolean(result.hasMore));
      setBlocked(Boolean(result.isBlocked || partner.isBlocked));
      setFirstUnreadId(result.messages?.find(m => String(m.senderId) !== String(currentUserId) && !m.readAt)?.id || null);
      historyReady.current = true;
    } catch (failure) { if (alive.current && version === loadVersion.current) setError(failure.message); }
    finally { if (alive.current && version === loadVersion.current) setLoading(false); }
  }, [socket, partner.id, partner.isBlocked, isClan, currentUserId]);

  useEffect(() => {
    loadHistory();
    const receive = data => {
      const matches = isClan ? String(data.clanId) === partner.id :
        String(data.senderId) === partner.id || (data.conversationId && String(data.conversationId) === String(conversationRef.current));
      if (!matches || !data.message) return;
      setMessages(previous => mergeMessages(previous, [data.message]));
      if (!isClan && data.conversationId) setConversationId(data.conversationId);
    };
    const reconnect = () => { setConnected(true); loadHistory(); };
    const disconnect = () => setConnected(false);
    const changed = data => {
      const matches = isClan ? data.scope === "clan" && data.clanId === partner.id : data.scope === "direct" && data.conversationId === conversationRef.current;
      if (!matches || !data.message) return;
      setMessages(previous => mergeMessages(previous, [data.message]));
      onUpdateRef.current?.();
    };
    const groupSeen = data => {
      if (!isClan || data.clanId !== partner.id) return;
      const receipts = new Map((data.messages || []).map(message => [message.id, message.readAt]));
      setMessages(previous => previous.map(message => receipts.has(message.id) ? { ...message, readAt: receipts.get(message.id) } : message));
    };
    const deleted = data => { if (String(data.clanId) === partner.id) setMessages(previous => previous.filter(m => m.id !== data.messageId)); };
    socket.on(isClan ? "clans:message:received" : "messages:received", receive);
    socket.on("clans:message:deleted", deleted);
    socket.on("connect", reconnect);
    socket.on("disconnect", disconnect);
    socket.on("chat:message:updated", changed);
    socket.on("clans:read:updated", groupSeen);
    return () => {
      ++loadVersion.current;
      socket.off(isClan ? "clans:message:received" : "messages:received", receive);
      socket.off("clans:message:deleted", deleted);
      socket.off("connect", reconnect);
      socket.off("disconnect", disconnect);
      socket.off("chat:message:updated", changed);
      socket.off("clans:read:updated", groupSeen);
    };
    // History belongs to the partner. A newly created conversation must not reset its viewport.
  }, [socket, partner.id, isClan, loadHistory]);

  // Receive handlers use the canonical conversation ID without fetching history again.
  const conversationRef = useRef(conversationId);
  conversationRef.current = conversationId;
  useEffect(() => {
    if (isClan) return;
    const read = data => {
      if (String(data.conversationId) !== String(conversationRef.current)) return;
      setMessages(previous => previous.map(m => String(m.senderId) === String(currentUserId) && (data.seq == null || m.seq <= data.seq) ? { ...m, readAt: m.readAt || new Date().toISOString() } : m));
    };
    socket.on("messages:read:confirmed", read);
    return () => socket.off("messages:read:confirmed", read);
  }, [socket, isClan, currentUserId]);

  useLayoutEffect(() => {
    const element = container.current;
    if (!element || loading) return;
    if (scroll.current.prependHeight != null) {
      element.scrollTop += element.scrollHeight - scroll.current.prependHeight;
      scroll.current.prependHeight = null;
    } else if (scroll.current.initial) {
      const saved = savedChatPositions.get(draftKey);
      const firstUnread = firstUnreadId && element.querySelector(`[data-message-id="${CSS.escape(firstUnreadId)}"]`);
      element.scrollTop = saved && !saved.bottom ? saved.top : firstUnread ? Math.max(0, firstUnread.offsetTop - element.offsetTop - 32) : element.scrollHeight;
      scroll.current.bottom = element.scrollHeight - element.scrollTop - element.clientHeight < 70;
      scroll.current.initial = false;
    } else if (scroll.current.bottom) element.scrollTop = element.scrollHeight;
  }, [messages, loading, firstUnreadId]);

  useLayoutEffect(() => {
    const element = container.current;
    if (!element || loading) return;
    viewportSize.current = { width: element.clientWidth, height: element.clientHeight };
    const observer = new ResizeObserver(() => {
      // Reflow changes message heights. Keep a reader at the latest message there,
      // while leaving someone reading older history in control of their scroll.
      if (scroll.current.bottom) element.scrollTop = element.scrollHeight;
      viewportSize.current = { width: element.clientWidth, height: element.clientHeight };
    });
    observer.observe(element);
    return () => { observer.disconnect(); viewportSize.current = null; };
  }, [loading]);

  useEffect(() => {
    const element = container.current;
    if (isClan || !conversationId || !element || loading || !connected || membersOpen || forwarding) return;
    let timer, visibleSeq = -1;
    const flush = async () => {
      if (document.hidden || visibleSeq <= readSeq.current || visibleSeq <= readingSeq.current) return;
      const seq = visibleSeq;
      readingSeq.current = seq;
      try {
        await socialRequest(socket, "messages:readUpTo", { conversationId, seq });
        readSeq.current = Math.max(readSeq.current, seq);
        onUpdateRef.current?.();
      } catch { /* The next visibility change or received message retries. */ }
      finally { readingSeq.current = -1; }
    };
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) visibleSeq = Math.max(visibleSeq, Number(entry.target.dataset.seq)); });
      clearTimeout(timer);
      timer = setTimeout(flush, 160);
    }, { root: element, threshold: 0.3 });
    element.querySelectorAll(".chat-message--incoming[data-seq]").forEach(message => observer.observe(message));
    document.addEventListener("visibilitychange", flush);
    return () => { clearTimeout(timer); observer.disconnect(); document.removeEventListener("visibilitychange", flush); };
  }, [socket, conversationId, messages, loading, connected, isClan, membersOpen, forwarding]);
  useEffect(() => {
    const element = container.current;
    if (!isClan || !element || loading || !connected || membersOpen || forwarding) return;
    let timer, latest = null;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const message = messages.find(item => item.id === entry.target.dataset.messageId);
        const at = message && new Date(message.createdAt).getTime();
        if (at && at > (latest?.at || 0) && !message.deletedAt) latest = { id: message.id, at };
      }
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (!latest || document.hidden || latest.at <= groupRead.current.at || latest.at <= groupRead.current.pending) return;
        const cursor = latest; groupRead.current.pending = cursor.at;
        try { await socialRequest(socket, "clans:readUpTo", { clanId: partner.id, messageId: cursor.id }); groupRead.current.at = Math.max(groupRead.current.at, cursor.at); }
        catch { /* Visibility or new messages retry. */ }
        finally { groupRead.current.pending = 0; }
      }, 300);
    }, { root: element, threshold: .3 });
    element.querySelectorAll('[data-message-id]').forEach(message => observer.observe(message));
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, [socket, partner.id, isClan, messages, loading, connected, membersOpen, forwarding]);
  const loadOlder = async () => {
    if (olderLoading || !messages.length) return;
    setOlderLoading(true);
    try {
      const result = await socialRequest(socket, isClan ? "clans:messages" : "messages:history", {
        ...(isClan ? { clanId: partner.id } : { conversationId }), before: messages[0].id, limit: 50,
      });
      if (!alive.current) return;
      scroll.current.prependHeight = container.current?.scrollHeight ?? null;
      setMessages(previous => mergeMessages(previous, result.messages || []));
      setHasMore(Boolean(result.hasMore));
    } catch (failure) { if (alive.current) setError(failure.message); }
    finally { if (alive.current) setOlderLoading(false); }
  };

  const send = async event => {
    event?.preventDefault();
    const content = draft.trim();
    if (!content || sendingRef.current || blocked || !connected) return;
    sendingRef.current = true;
    setSending(true);
    setError("");
    try {
      const result = editing
        ? await socialRequest(socket, "chat:message:edit", { scope: isClan ? "clan" : "direct", messageId: editing.id, content })
        : await socialRequest(socket, isClan ? "clans:message:send" : "messages:send", isClan ? { clanId: partner.id, content, replyToId: replying?.id } : { odlerId: partner.id, content, replyToId: replying?.id });
      if (!alive.current) return;
      if (!editing) scroll.current.bottom = true;
      if (result.message) setMessages(previous => mergeMessages(previous, [result.message]));
      if (result.conversationId) setConversationId(result.conversationId);
      if (editing) { setDraft(savedDraft.current); setEditing(null); }
      else { setDraft(previous => previous.trim() === content ? "" : previous); setReplying(null); }
      onUpdateRef.current?.();
      input.current?.focus();
    } catch (failure) { if (alive.current) setError(failure.message); }
    finally { sendingRef.current = false; if (alive.current) setSending(false); }
  };

  const editable = message => String(message.senderId) === String(currentUserId) && (message.type || "text") === "text" && !message.deletedAt && !message.forwardedFrom;
  const edit = message => {
    if (!editable(message)) return;
    if (!editing) savedDraft.current = draft;
    setEditing(message); setReplying(null); setDraft(message.content); setActionMenu(null); setError("");
    input.current?.focus({ preventScroll: true });
  };
  const cancelContext = () => {
    if (editing) { setDraft(savedDraft.current); setEditing(null); }
    setReplying(null); input.current?.focus({ preventScroll: true });
  };
  const reply = message => {
    if (editing) { setDraft(savedDraft.current); setEditing(null); }
    setReplying(message); setActionMenu(null); input.current?.focus({ preventScroll: true });
  };
  const remove = async message => {
    if (acting) return;
    setActing(true); setError("");
    try {
      const result = await socialRequest(socket, "chat:message:delete", { scope: isClan ? "clan" : "direct", messageId: message.id });
      if (!alive.current) return;
      setMessages(previous => mergeMessages(previous, [result.message])); closeActionMenu(true);
      if (editing?.id === message.id || replying?.id === message.id) cancelContext();
      onUpdateRef.current?.();
    } catch (failure) { if (alive.current) setError(failure.message); }
    finally { if (alive.current) setActing(false); }
  };
  const copy = async message => {
    closeActionMenu(true);
    try { await navigator.clipboard.writeText(message.content); setNotice("Сообщение скопировано"); }
    catch { setError("Не удалось скопировать. Выделите текст сообщения и нажмите Ctrl + C."); }
  };
  const preview = message => ({ id: message.id, nickname: message.sender?.nickname || partner.nickname, content: message.deletedAt ? "Сообщение удалено" : message.content });
  const toggleActions = (message, event) => {
    event.preventDefault();
    const context = event.type === "contextmenu";
    const opener = context ? event.currentTarget.querySelector('.social-message-actions-toggle') : event.currentTarget;
    const box = event.currentTarget.getBoundingClientRect();
    const anchor = context && (event.clientX || event.clientY) ? { x: event.clientX, y: event.clientY } : { x: box.right, y: box.bottom + 6, top: box.top - 6, align: "end" };
    setActionMenu(current => !context && current?.id === message.id ? null : { id: message.id, anchor, opener });
  };

  const invite = async () => {
    if (!activeGame || inviting || inviteSent) return;
    setInviting(true); setError("");
    try {
      const result = await socialRequest(socket, "messages:game:invite", { odlerId: partner.id, gameType: activeGame.type, roomCode: activeGame.code });
      if (!alive.current) return;
      scroll.current.bottom = true;
      if (result.message) setMessages(previous => mergeMessages(previous, [result.message]));
      if (result.conversationId) setConversationId(result.conversationId);
      setInviteSent(true);
      onUpdateRef.current?.();
    } catch (failure) { if (alive.current) setError(failure.message); }
    finally { if (alive.current) setInviting(false); }
  };
  useEffect(() => { setInviteSent(false); }, [activeGame?.code, activeGame?.type]);
  useEffect(() => { if (!loading && !membersOpen && !forwarding) input.current?.focus({ preventScroll: true }); }, [loading, membersOpen, forwarding]);
  useLayoutEffect(() => {
    if (!input.current) return;
    input.current.style.height = "auto";
    input.current.style.height = `${Math.min(128, Math.max(44, input.current.scrollHeight))}px`;
  }, [draft, loading]);
  return <section className="social-chat" aria-label={isClan ? `Чат клана ${partner.nickname}` : `Чат с ${partner.nickname}`}>
    <header className="social-chat__header">
      <SocialIconButton icon="back" label="К списку друзей" className="social-chat__back" onClick={onBack}/>
      {isClan ? <button type="button" className="social-chat__person" aria-label="Участники группового чата" aria-expanded={membersOpen} onClick={() => { setMembersOpen(value => !value); setForwarding(null); }}><SocialAvatar user={partner} presence={false}/><div className="social-chat__identity"><strong>{partner.nickname}</strong><span className="social-status">{groupInfo ? `${groupInfo.total} участников` : "Участники и приглашения"}</span></div><SocialIcon name="down" size={14}/></button> : <button type="button" className="social-chat__person" aria-label={`Открыть профиль ${partner.nickname}`} aria-haspopup="dialog" aria-expanded={Boolean(profileOpen)} onClick={event => onOpenProfile?.(partner, event)}><SocialAvatar user={partner}/><div className="social-chat__identity"><strong>{partner.nickname}</strong><span className={`social-status social-status--${partner.onlineStatus}`}>{presenceText(partner)}</span></div></button>}
      <SocialIconButton icon={isExpanded ? "collapse" : "expand"} label={isExpanded ? "Компактный вид чата" : "Развернуть чат"} aria-pressed={isExpanded} onClick={onToggleExpand}/>
      <SocialIconButton icon="minus" label="Свернуть друзей и чаты" onClick={onMinimize}/>
    </header>
    {activeGame && !isClan && !blocked && <div className="social-chat__game"><SocialIcon name="game" size={18}/><div><strong>{activeGame.name}</strong><span>Комната {activeGame.code}</span></div>{inviteSent ? <span className="social-chat__invite-confirmation" role="status">Приглашение отправлено</span> : <button type="button" className="social-button social-button--mint" onClick={invite} disabled={inviting || !connected}>{inviting ? "Отправляем…" : "Пригласить"}</button>}</div>}
    {membersOpen && <SocialGroupMembers clanId={partner.id} socket={socket} contacts={contacts} currentUserId={currentUserId} initialInfo={groupInfo} onBack={() => setMembersOpen(false)} onOpenProfile={onOpenProfile} onInfo={setGroupInfo}/>}
    {forwarding && <SocialForwardPicker socket={socket} message={forwarding} scope={isClan ? "clan" : "direct"} contacts={contacts} clan={clan} onClose={() => setForwarding(null)} onSent={target => { setForwarding(null); setNotice(`Переслано: ${target.nickname}`); onUpdateRef.current?.(); }}/>} 
    {notice && <div className="social-chat__notice" role="status">{notice}</div>}
    <div hidden={membersOpen || Boolean(forwarding)} className="social-chat__messages" ref={container} tabIndex={0} aria-label="История сообщений" aria-busy={loading} onScroll={event => { const el = event.currentTarget; const size = viewportSize.current; if (size && (size.width !== el.clientWidth || size.height !== el.clientHeight)) return; scroll.current.bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 70; }}>
      {loading ? <SocialSkeleton/> : !messages.length ? <SocialEmpty icon="chat" title="Начните разговор">Напишите {isClan ? "в чат компании" : partner.nickname} первое сообщение.</SocialEmpty> : <>
        {hasMore && <button type="button" className="social-chat__older" onClick={loadOlder} disabled={olderLoading}>{olderLoading ? "Загружаем…" : "Предыдущие сообщения"}</button>}
        {messages.map((message, index) => {
          const own = String(message.senderId) === String(currentUserId);
          const quoted = message.replyToId && messages.find(item => item.id === message.replyToId);
          const date = new Date(message.createdAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
          const previousDate = index ? new Date(messages[index - 1].createdAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) : null;
          return <Fragment key={message.id}>
            {date !== previousDate && <div className="social-chat__date">{date}</div>}
            {message.id === firstUnreadId && !isClan && <div className="social-chat__unread">Новые сообщения</div>}
            <div className={`social-chat__message ${own ? "is-own" : ""}`} data-message-id={message.id} onContextMenu={event => { if (!message.deletedAt) toggleActions(message, event); }}>
              {isClan && String(message.senderId) !== String(currentUserId) && <span className="social-chat__sender">{message.sender?.nickname || "Игрок"}</span>}
              <div className="social-message-row"><ChatMessage message={message} isOwn={own} showStatus={own} socket={socket} replyTo={quoted ? preview(quoted) : undefined}/>{!message.deletedAt && <SocialIconButton icon="more" label="Действия с сообщением" className="social-message-actions-toggle" aria-haspopup="menu" aria-controls={actionMenu?.id === message.id ? menuId : undefined} aria-expanded={actionMenu?.id === message.id} onClick={event => toggleActions(message, event)}/>}</div>
            </div>
          </Fragment>;
        })}
      </>}
    </div>
    {actionMessage && !actionMessage.deletedAt && <SocialMessageMenu key={actionMenu.id} id={menuId} message={actionMessage} anchor={actionMenu.anchor} opener={actionMenu.opener} canEdit={editable(actionMessage)} canDelete={String(actionMessage.senderId) === String(currentUserId) || isClan && ["leader", "moderator"].includes(groupInfo?.viewerRole)} busy={acting} onClose={closeActionMenu} onReply={reply} onCopy={copy} onForward={message => { setForwarding(message); setActionMenu(null); }} onEdit={edit} onDelete={remove}/>}
    {error && <div className="social-error" role="alert"><span>{error}</span>{!messages.length && <button type="button" onClick={loadHistory}>Повторить</button>}<SocialIconButton icon="close" label="Закрыть сообщение об ошибке" onClick={() => setError("")}/></div>}
    {blocked ? <div className="social-chat__notice"><SocialIcon name="shield" size={18}/>Отправка сообщений этому игроку недоступна.</div> : <form hidden={membersOpen || Boolean(forwarding)} className={`social-chat__composer ${composerFocused ? "is-focused" : ""}`} onSubmit={send}>
      {(editing || replying) && <div className="social-composer-context"><SocialIcon name={editing ? "edit" : "reply"} size={18}/><div><strong>{editing ? "Редактирование" : `Ответ: ${replying.sender?.nickname || partner.nickname}`}</strong><span>{(editing || replying).content}</span></div><SocialIconButton icon="close" label={editing ? "Отменить редактирование" : "Отменить ответ"} onClick={cancelContext}/></div>}
      <div className="social-chat__input"><textarea ref={input} aria-label={editing ? "Редактировать сообщение" : `Сообщение ${partner.nickname}`} placeholder={connected ? "Сообщение…" : "Ожидаем подключения…"} rows={1} maxLength={isClan ? 1000 : 2000} value={draft} disabled={!connected || loading} onFocus={() => setComposerFocused(true)} onBlur={() => setComposerFocused(false)} onChange={event => setDraft(event.target.value)} onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter" && !event.shiftKey) send(event);
        else if (event.key === "Escape" && (editing || replying)) { event.preventDefault(); event.stopPropagation(); cancelContext(); }
        else if (event.key === "ArrowUp" && !draft && !editing) { const last = [...messages].reverse().find(editable); if (last) { event.preventDefault(); edit(last); } }
      }}/><button type="submit" className="social-chat__send" title={editing ? "Сохранить изменения (Enter)" : "Отправить сообщение (Enter)"} aria-label={editing ? "Сохранить изменения" : "Отправить сообщение"} aria-busy={sending} disabled={!draft.trim() || sending || !connected || loading}><SocialIcon name={sending ? "more" : editing ? "check" : "send"} size={20}/></button></div>
      <span className="social-chat__hint" aria-hidden="true">{editing ? "Enter — сохранить · Esc — отменить" : "Enter — отправить · Shift + Enter — новая строка"}</span>
    </form>}
  </section>;
}
