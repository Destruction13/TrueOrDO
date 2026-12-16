import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import MiniProfile from "../profile/MiniProfile";
import SocialChat from "./SocialChat";
import SocialAddFriend from "./SocialAddFriend";
import SocialFriendMenu from "./SocialFriendMenu";
import useSocialDirectory from "./useSocialDirectory";
import useSocialOutsideDismiss from './useSocialOutsideDismiss';
import { SocialAvatar, SocialEmpty, SocialIcon, SocialIconButton, SocialSkeleton } from "./SocialPrimitives";
import { activeSocialGame, friendGroups, PRESENCE_LABELS, presenceText, readSocialStorage, socialGamePath, socialRequest, socialUser, writeSocialStorage } from "./socialModel";
import "./SocialPanel.css";

export default function SocialPanel({ user, socket, isOpen, onOpen, onClose, initialPartner, initialTab = "friends", isConnected, unreadCount, pendingCount, onlineCount, onActivePartnerChange, onPendingCountChange }) {
  const directory = useSocialDirectory(socket, isConnected);
  const [view, setView] = useState(initialTab);
  const [query, setQuery] = useState("");
  const [partner, setPartner] = useState(null);
  const [favorites, setFavorites] = useState(() => {
    const saved = readSocialStorage(`partychaos:social-favorites:${user.id}`, []);
    return Array.isArray(saved) ? saved.filter(id => typeof id === "string") : [];
  });
  const [collapsed, setCollapsed] = useState({ offline: false });
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchRetry, setSearchRetry] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);
  const busyRef = useRef(false);
  const [notice, setNotice] = useState("");
  const [rowMenu, setRowMenu] = useState(null);
  const rowMenuRef = useRef(null);
  rowMenuRef.current = rowMenu;
  const rowMenuId = useId();
  const closeRowMenu = useCallback((restoreFocus = false) => {
    if (rowMenuRef.current !== rowMenu) return;
    if (restoreFocus && rowMenu?.opener?.isConnected) rowMenu.opener.focus({ preventScroll: true });
    setRowMenu(null);
  }, [rowMenu]);
  const [statusMenu, setStatusMenu] = useState(false);
  const [status, setStatus] = useState(user.onlineStatus || "online");
  useEffect(() => setStatus(user.onlineStatus || "online"), [user.onlineStatus]);
  const [wide, setWide] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [profile, setProfile] = useState(null);
  const panel = useRef(null), statusRoot = useRef(null), searchInput = useRef(null);
  useSocialOutsideDismiss(panel, isOpen, onClose);
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement;
    if (partner) panel.current?.querySelector(".social-chat textarea")?.focus({ preventScroll: true });
    else if (!initialPartner) searchInput.current?.focus({ preventScroll: true });
    return () => {
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) {
          const trigger = previous?.isConnected ? previous : document.querySelector(".social-launcher, .social-header-toggle");
          trigger?.focus({ preventScroll: true });
        }
      });
    };
  }, [isOpen]);
  const navigate = useNavigate();
  const location = useLocation();
  const game = activeSocialGame(location.pathname, location.search) || activeSocialGame(socialGamePath(user.currentGameType, user.currentRoomCode) || "");
  const contacts = directory.contacts;
  const menuContact = contacts.find(contact => contact.id === rowMenu?.id);
  const friendContacts = contacts.filter(contact => contact.isFriend);
  const pinned = favorites.map(id => friendContacts.find(friend => friend.id === id)).filter(Boolean);
  const selected = !partner ? null : partner.kind === "clan" ? partner : contacts.find(contact => contact.id === partner.id || contact.odlerId === partner.id) || partner;
  const notifications = unreadCount + pendingCount;

  useEffect(() => { if (initialPartner) { setPartner(socialUser({ ...initialPartner, id: initialPartner.id || initialPartner.odlerId })); setView("friends"); } }, [initialPartner]);
  useEffect(() => { setView(initialTab); setQuery(""); }, [initialTab]);
  useEffect(() => { if (!directory.loading && !directory.error && isOpen) onPendingCountChange?.(directory.incoming.length + directory.clanInvites.length); }, [directory.incoming.length, directory.clanInvites.length, directory.loading, directory.error, isOpen, onPendingCountChange]);
  useEffect(() => { writeSocialStorage(`partychaos:social-favorites:${user.id}`, favorites); }, [favorites, user.id]);
  useEffect(() => {
    const update = data => { if (String(data.userId) === String(user.id)) setStatus(data.onlineStatus); };
    socket.on("profile:status:updated", update);
    return () => socket.off("profile:status:updated", update);
  }, [socket, user.id]);
  useEffect(() => {
    if (!isOpen) return;
    const dismiss = event => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        if (statusMenu) setStatusMenu(false);
        else if (rowMenu) closeRowMenu(true);
        else if (!profile) onClose();
      }
    };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [isOpen, statusMenu, rowMenu, profile, onClose, closeRowMenu]);
  useEffect(() => {
    if (!statusMenu) return;
    const dismiss = event => { if (!statusRoot.current?.contains(event.target)) setStatusMenu(false); };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [statusMenu]);
  useEffect(() => {
    if (view === "clans") searchInput.current?.focus();
    setResults([]); setSearchError("");
  }, [view]);

  useEffect(() => {
    if (!isOpen || !["clans", "blocked"].includes(view)) return;
    let active = true;
    const term = query.trim();
    setResults([]); setSearchError("");
    if (view === "add" && term.length < 2) { setSearching(false); return; }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const result = await socialRequest(socket,
          view === "blocked" ? "friends:blocked:list" : view === "clans" ? (term ? "clans:search" : "clans:popular") : "friends:search",
          { query: term, limit: 20 });
        if (active) setResults(result.users || result.clans || result.blocked || []);
      } catch (failure) { if (active) setSearchError(failure.message); }
      finally { if (active) setSearching(false); }
    }, view === "blocked" || !term ? 0 : 300);
    return () => { active = false; clearTimeout(timer); };
  }, [socket, isOpen, view, query, searchRetry]);

  const toggleFavorite = useCallback(id => setFavorites(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]), []);
  const action = async (key, event, payload, successMessage, refreshDirectory = true) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(key); setError(""); setNotice("");
    try {
      const result = await socialRequest(socket, event, payload);
      if (successMessage) setNotice(successMessage);
      if (refreshDirectory) directory.refresh();
      return result;
    } catch (failure) { setError(failure.message); return false; }
    finally { busyRef.current = false; setBusy(null); }
  };
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(""), 5000); return () => clearTimeout(timer); }, [notice]);
  const changeView = next => { setView(next); setQuery(""); setRowMenu(null); setError(""); };
  const closeProfile = useCallback(() => setProfile(null), []);
  useEffect(() => { if (!isOpen) { closeProfile(); setRowMenu(null); setStatusMenu(false); } }, [isOpen, closeProfile]);
  const openContact = contact => { closeProfile(); setPartner(contact); if (view === "add") setView("friends"); setRowMenu(null); };
  const openRowMenu = (contact, event) => {
    event.preventDefault();
    closeProfile(); setStatusMenu(false);
    const context = event.type === "contextmenu";
    const opener = context ? event.currentTarget.querySelector('.social-contact__menu-toggle') || event.currentTarget : event.currentTarget;
    const box = event.currentTarget.getBoundingClientRect();
    const anchor = context && (event.clientX || event.clientY) ? { x: event.clientX, y: event.clientY } : { x: box.right, y: box.bottom + 6, top: box.top - 6, align: "end" };
    setRowMenu(current => !context && current?.id === contact.id ? null : { id: contact.id, anchor, opener });
  };
  const openProfile = useCallback((contact, event) => {
    const trigger = event.currentTarget;
    setProfile(current => current?.id === contact.id ? null : { id: contact.id, trigger });
    setRowMenu(null);
  }, []);
  const changeStatus = async next => {
    if (await action(`status:${next}`, "social:status:set", { status: next }, null, false)) { setStatus(next); setStatusMenu(false); }
  };
  const invite = async contact => {
    if (!game || !isConnected || contact.isBlocked) return;
    if (await action(`invite:${contact.id}`, "messages:game:invite", { odlerId: contact.id, gameType: game.type, roomCode: game.code }, `Приглашение для ${contact.nickname} отправлено`)) closeRowMenu(true);
  };
  const joinGame = contact => {
    const type = contact.currentGameType;
    const code = contact.currentRoomCode;
    const path = socialGamePath(type, code);
    if (path) { closeRowMenu(); closeProfile(); navigate(path); }
  };
  const removeFriend = async contact => {
    if (await action(`remove:${contact.id}`, "friends:remove", { odlerId: contact.id })) {
      setFavorites(ids => ids.filter(id => id !== contact.id));
      closeRowMenu(true);
    }
  };

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("ru");
    return contacts.filter(contact => (view === "chats" ? contact.conversationId : contact.isFriend) && (!term || contact.nickname.toLocaleLowerCase("ru").includes(term)));
  }, [contacts, query, view]);
  const chats = [...filtered].sort((a, b) => Boolean(b.unreadCount) - Boolean(a.unreadCount) || new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0));
  const groups = friendGroups(filtered);
  const incomingRequests = directory.incoming.filter(request => request.sender?.nickname?.toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru")));
  const outgoingRequests = directory.outgoing.filter(request => request.receiver?.nickname?.toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru")));
  

  function contactRow(contact, preview = false) {
    const menuOpen = rowMenu?.id === contact.id;
    return <div className={`social-contact ${selected?.id === contact.id ? "is-selected" : ""} ${menuOpen ? "is-menu-open" : ""}`} key={contact.id} onContextMenu={event => openRowMenu(contact, event)}>
      <div className="social-contact__row" draggable={contact.isFriend} onDragStart={event => { event.dataTransfer.setData("application/partychaos-friend", contact.id); event.dataTransfer.effectAllowed = "copy"; }}>
        <button type="button" className="social-contact__open" onClick={() => openContact(contact)} aria-label={`Открыть чат: ${contact.nickname}, ${presenceText(contact)}`}>
          <SocialAvatar user={contact}/><span className="social-contact__info"><strong>{contact.nickname}</strong><span className={`social-status social-status--${contact.onlineStatus}`}>{preview ? (contact.lastMessage?.type === "game_invite" ? "Приглашение в игру" : contact.lastMessage?.content || "Начать диалог") : presenceText(contact)}</span></span>
        </button>
        {contact.unreadCount > 0 && <span className="social-count" aria-label={`${contact.unreadCount} непрочитанных`}>{contact.unreadCount > 99 ? "99+" : contact.unreadCount}</span>}

        <SocialIconButton icon="more" label={`Действия: ${contact.nickname}`} className="social-contact__menu-toggle" aria-haspopup="menu" aria-controls={menuOpen ? rowMenuId : undefined} aria-expanded={menuOpen} onClick={event => openRowMenu(contact, event)}/>
      </div>
    </div>;
  }

  function requestRow(request, incoming) {
    const contact = socialUser(incoming ? request.sender : request.receiver);
    return <div className={`social-request ${incoming ? "social-request--incoming" : ""}`} key={request.id}>
      <SocialAvatar user={contact}/><div><button type="button" className="social-text-button" onClick={event => openProfile(contact, event)}>{contact.nickname}</button><span>{incoming ? "Хочет добавить вас в друзья" : "Заявка отправлена"}</span></div>
      {incoming ? <div className="social-request__actions"><button type="button" className="social-button" disabled={Boolean(busy)} aria-label={`Принять заявку ${contact.nickname}`} onClick={() => action(request.id, "friends:request:accept", { requestId: request.id }, `${contact.nickname} теперь в друзьях`)}>Принять</button><button type="button" className="social-text-link" disabled={Boolean(busy)} aria-label={`Отклонить заявку ${contact.nickname}`} onClick={() => action(request.id, "friends:request:reject", { requestId: request.id })}>Отклонить</button></div> : <button type="button" className="social-text-link" disabled={Boolean(busy)} aria-label={`Отменить заявку ${contact.nickname}`} onClick={() => action(request.id, "friends:request:cancel", { requestId: request.id })}>Отменить</button>}
    </div>;
  }

  const title = { friends: "Друзья", chats: "Сообщения", add: "Добавить друга", requests: "Заявки в друзья", blocked: "Заблокированные", clans: "Найти клан" }[view] || "Друзья";
  return createPortal(<>
    {!isOpen && <button type="button" className="social-launcher" onClick={onOpen} aria-label={`Открыть друзей и чаты${notifications ? `, уведомлений: ${notifications}` : ""}`} aria-expanded="false" aria-controls="partychaos-social"><SocialIcon name="friends"/><span>Друзья и чаты</span>{notifications > 0 ? <b className="social-count">{notifications > 99 ? "99+" : notifications}</b> : onlineCount > 0 ? <span className="social-launcher__online" title={`${onlineCount} друзей в сети`}><i/></span> : null}</button>}
    {isOpen && <aside ref={panel} id="partychaos-social" className={`social-panel ${selected ? "has-chat" : ""} ${wide ? "is-expanded" : ""}`} aria-label="Друзья и чаты">
      {!selected && <header className="social-panel__header">
        <button type="button" className="social-panel__account" aria-label={`Открыть профиль ${user.nickname}`} onClick={event => openProfile(socialUser(user), event)}><SocialAvatar user={{ ...user, onlineStatus: isConnected ? status : "offline" }} size="large" presence={false}/></button>
        <div className="social-panel__self"><strong>{user.nickname || "Мой профиль"}</strong><div ref={statusRoot} className="social-panel__status-picker"><button type="button" onClick={() => setStatusMenu(!statusMenu)} aria-expanded={statusMenu} aria-controls="social-status-options" disabled={!isConnected}><i className={`social-presence social-presence--${isConnected ? status : "offline"}`}/>{isConnected ? presenceText({ ...user, onlineStatus: status }) : "Подключаемся…"}<SocialIcon name="down" size={13}/></button>{statusMenu && <div id="social-status-options" className="social-panel__status-options" role="group" aria-label="Ваш статус">{["online", "idle", "dnd"].map(value => <button type="button" key={value} aria-pressed={status === value} disabled={Boolean(busy)} onClick={() => changeStatus(value)}><i className={`social-presence social-presence--${value}`}/>{PRESENCE_LABELS[value]}{status === value && <SocialIcon name="check" size={15}/>}</button>)}</div>}</div></div>
        <SocialIconButton icon="minus" label="Свернуть друзей и чаты" onClick={onClose}/>
      </header>}
      {!isConnected && <div className="social-panel__connection" role="status">Восстанавливаем соединение. Переписка сохранена.</div>}
      <div className="social-panel__body">
        <section className="social-directory" aria-label="Список друзей и диалогов">
          {["friends", "chats", "requests"].includes(view) ? <div className="social-directory__controls">
            <div className="social-search"><SocialIcon name="search" size={17}/><input ref={searchInput} type="search" aria-label="Поиск по списку" placeholder={view === "requests" ? "Поиск заявок" : view === "chats" ? "Поиск диалогов" : "Поиск друзей"} value={query} onChange={event => setQuery(event.target.value)}/>{query && <SocialIconButton icon="close" label="Очистить поиск" onClick={() => { setQuery(""); searchInput.current?.focus(); }}/>}</div>
            <button type="button" className="social-directory__add" onClick={() => changeView("add")}><SocialIcon name="request" size={17}/>Добавить</button>
          </div> : <div className="social-directory__heading"><SocialIconButton icon="back" label="Назад к друзьям" onClick={() => changeView("friends")}/><h2>{title}</h2></div>}
          {view === "clans" && <div className="social-search"><SocialIcon name="search" size={17}/><input ref={searchInput} type="search" aria-label="Найти клан по названию" placeholder="Название клана" value={query} onChange={event => setQuery(event.target.value)}/></div>}
          {["friends", "chats", "requests"].includes(view) && <nav className="social-directory__tabs" aria-label="Разделы общения">
            <button type="button" aria-pressed={view === "friends"} onClick={() => changeView("friends")}>Друзья <span className="social-tab-total">{friendContacts.length}</span></button>
            <button type="button" aria-pressed={view === "chats"} onClick={() => changeView("chats")}>Чаты{unreadCount > 0 && <b>{unreadCount > 99 ? "99+" : unreadCount}</b>}</button>
            <button type="button" aria-pressed={view === "requests"} onClick={() => changeView("requests")}>Заявки{pendingCount > 0 && <b>{pendingCount}</b>}</button>
          </nav>}
          {view === "friends" && !query && pinned.length > 0 && <div className={`social-favorites ${dropActive ? "is-drag-over" : ""}`} onDragOver={event => { if (event.dataTransfer.types.includes("application/partychaos-friend")) { event.preventDefault(); setDropActive(true); } }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDropActive(false); }} onDrop={event => { event.preventDefault(); setDropActive(false); const id = event.dataTransfer.getData("application/partychaos-friend"); if (friendContacts.some(friend => friend.id === id)) setFavorites(ids => ids.includes(id) ? ids : [...ids, id]); }}>
            <div className="social-favorites__label"><SocialIcon name="star" size={14}/><span>Избранное</span></div>
            {pinned.length ? <div className="social-favorites__people">{pinned.map(contact => <button type="button" key={contact.id} title={`Открыть чат: ${contact.nickname}`} onClick={() => openContact(contact)} onContextMenu={event => openRowMenu(contact, event)}><SocialAvatar user={contact}/><span>{contact.nickname}</span></button>)}</div> : <p>Закрепите друзей звёздочкой<br/><span>или перетащите их сюда</span></p>}
          </div>}
          {(error || directory.error || searchError) && <div className="social-error" role="alert"><span>{error || searchError || directory.error}</span><button type="button" onClick={() => { setError(""); setSearchRetry(value => value + 1); directory.refresh(false); }}>Повторить</button></div>}
          {notice && <div className="social-notice" role="status">{notice}</div>}
          <div className="social-directory__scroll">
            {directory.loading && ["friends", "chats", "requests"].includes(view) ? <SocialSkeleton/> : <>
              {view === "friends" && (filtered.length ? groups.filter(group => group.users.length).map(group => <section className="social-friend-group" key={group.id}><button type="button" className={`social-section-title ${collapsed[group.id] ? "is-collapsed" : ""}`} onClick={() => setCollapsed(previous => ({ ...previous, [group.id]: !previous[group.id] }))} aria-expanded={!collapsed[group.id]}><SocialIcon name="down" size={14}/><span>{group.label}</span><b>{group.users.length}</b></button>{!collapsed[group.id] && group.users.map(contact => contactRow(contact))}</section>) : <SocialEmpty title={query ? "Друг не найден" : "Компания начинается с друга"}>{query ? "Попробуйте другой никнейм." : "Добавьте друзей, чтобы общаться и собираться в играх."}{!query && <button type="button" className="social-button" onClick={() => changeView("add")}><SocialIcon name="plus" size={16}/>Добавить друга</button>}</SocialEmpty>)}
              {view === "chats" && (chats.length ? chats.map(contact => contactRow(contact, true)) : <SocialEmpty icon="chat" title={query ? "Чат не найден" : "Пока тихо"}>Выберите друга и напишите первое сообщение.<button type="button" className="social-button" onClick={() => changeView("friends")}>К списку друзей</button></SocialEmpty>)}
              {view === "requests" && <>{directory.clanInvites.length > 0 && <><h3 className="social-section-title">Приглашения в группы</h3>{directory.clanInvites.filter(invite => invite.clan.name.toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru"))).map(invite => <div className="social-request social-request--incoming" key={invite.id}><SocialAvatar user={{ nickname: invite.clan.name, avatarUrl: invite.clan.avatarUrl }} presence={false}/><div><strong>{invite.clan.name}</strong><span>Приглашает {invite.inviter.nickname}</span></div><div className="social-request__actions"><button type="button" className="social-button" disabled={Boolean(busy) || Boolean(directory.clan)} onClick={async () => { if (await action(invite.id, "clan:invite:accept", { inviteId: invite.id })) openContact({ kind: "clan", id: invite.clan.id, nickname: invite.clan.name, avatarUrl: invite.clan.avatarUrl }); }}>Вступить</button><button type="button" className="social-text-link" disabled={Boolean(busy)} onClick={() => action(invite.id, "clan:invite:decline", { inviteId: invite.id })}>Отклонить</button></div></div>)}</>}{incomingRequests.length > 0 && <><h3 className="social-section-title">Входящие <b>{incomingRequests.length}</b></h3>{incomingRequests.map(request => requestRow(request, true))}</>}{outgoingRequests.length > 0 && <><h3 className="social-section-title">Отправленные <b>{outgoingRequests.length}</b></h3>{outgoingRequests.map(request => requestRow(request, false))}</>}{!incomingRequests.length && !outgoingRequests.length && !directory.clanInvites.length && <SocialEmpty icon="request" title={query ? "Заявка не найдена" : "Все заявки разобраны"}>{query ? "Попробуйте другой никнейм." : "Найдите знакомых по коду или никнейму и позовите в компанию."}<button type="button" className="social-button" onClick={() => changeView("add")}>Найти друзей</button></SocialEmpty>}</>}
              {view === "add" && <SocialAddFriend socket={socket} isConnected={isConnected} onOpenProfile={openProfile} onOpenChat={openContact} onChanged={directory.refresh} onBlocked={() => changeView("blocked")}/>}

              {view === "blocked" && (searching ? <SocialSkeleton/> : results.length ? results.map(raw => { const contact = socialUser(raw.user || raw.blocked || raw); return <div className="social-request" key={contact.id}><SocialAvatar user={contact} presence={false}/><div><strong>{contact.nickname}</strong><span>Заблокирован</span></div><button type="button" className="social-button" disabled={Boolean(busy)} onClick={async () => { if (await action(contact.id, "friends:unblock", { odlerId: contact.id }, "Игрок разблокирован")) setResults(previous => previous.filter(item => item !== raw)); }}>Разблокировать</button></div>; }) : <SocialEmpty icon="shield" title="Список пуст">Здесь появятся заблокированные игроки.</SocialEmpty>)}
              {view === "clans" && (searching ? <SocialSkeleton/> : results.length ? results.map(clan => <div className="social-clan-result" key={clan.id}><SocialAvatar user={{ nickname: clan.name, avatarUrl: clan.avatarUrl }} presence={false}/><div><strong>{clan.name}</strong><span>{clan._count?.members ?? clan.memberCount ?? 0} участников{clan.isOpen === false ? " · Закрытый клан" : ""}</span></div><button type="button" className="social-button" disabled={Boolean(busy) || Boolean(directory.clan)} onClick={async () => { if (await action(clan.id, clan.isOpen === false ? "clans:request:send" : "clans:join", { clanId: clan.id }, clan.isOpen === false ? "Заявка в клан отправлена" : "Вы вступили в клан")) changeView("friends"); }}>{directory.clan?.id === clan.id ? "Ваш клан" : clan.isOpen === false ? "Заявка" : "Вступить"}</button></div>) : <SocialEmpty icon="friends" title="Кланы не найдены">Попробуйте другое название.</SocialEmpty>)}
            </>}
          </div>
          {["friends", "chats"].includes(view) && <section className="social-groups"><div className="social-groups__heading"><button type="button" className={`social-section-title ${collapsed.clans ? "is-collapsed" : ""}`} aria-expanded={!collapsed.clans} onClick={() => setCollapsed(previous => ({ ...previous, clans: !previous.clans }))}><SocialIcon name="down" size={14}/>Групповые чаты <b>{directory.clan ? 1 : 0}</b></button>{!directory.clan && <SocialIconButton icon="plus" label="Найти клан для группового чата" onClick={() => changeView("clans")}/>}</div>{!collapsed.clans && (directory.clan ? <button type="button" className={`social-groups__clan ${selected?.kind === "clan" ? "is-selected" : ""}`} onClick={() => openContact({ kind: "clan", id: directory.clan.id, nickname: directory.clan.name, avatarUrl: directory.clan.avatarUrl })}><SocialAvatar user={{ nickname: directory.clan.name, avatarUrl: directory.clan.avatarUrl }} presence={false}/><span><strong>{directory.clan.name}</strong><small>Чат клана · {directory.clan._count?.members ?? 0} участников</small></span><SocialIcon name="chevron" size={16}/></button> : <p>Общайтесь всей компанией в <button type="button" onClick={() => changeView("clans")}>чате клана</button>.</p>)}</section>}

        </section>
        {selected && <SocialChat key={`${selected.kind}:${selected.id}`} partner={selected} socket={socket} currentUserId={user.id} onBack={() => { closeProfile(); setPartner(null); }} onActivePartnerChange={onActivePartnerChange} onUpdate={directory.refresh} isExpanded={wide} onToggleExpand={() => setWide(value => !value)} onMinimize={onClose} onOpenProfile={openProfile} profileOpen={profile?.id === selected.id} contacts={contacts} clan={directory.clan}/>}
      </div>
    </aside>}
    {isOpen && menuContact && <SocialFriendMenu key={rowMenu.id} id={rowMenuId} contact={menuContact} anchor={rowMenu.anchor} opener={rowMenu.opener} game={game} isFavorite={favorites.includes(menuContact.id)} isConnected={isConnected} busy={busy} onClose={closeRowMenu} onMessage={openContact} onInvite={invite} onFavorite={contact => { toggleFavorite(contact.id); closeRowMenu(true); }} onProfile={contact => openProfile(contact, { currentTarget: rowMenu.opener })} onJoin={joinGame} onRemove={removeFriend}/>}
    {isOpen && profile && <MiniProfile key={profile.id} targetUserId={profile.id} currentUserId={user.id} socket={socket} companionAnchor={panel} opener={profile.trigger} onClose={closeProfile}/>}
  </>, document.body);
}
