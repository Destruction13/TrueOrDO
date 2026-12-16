import { useLayoutEffect, useState } from "react";
import SocialContextMenu from "./SocialContextMenu";
import { SocialIcon } from "./SocialPrimitives";
import { presenceText, socialGamePath } from "./socialModel";

export default function SocialFriendMenu({ id, contact, anchor, opener, game, isFavorite, isConnected, busy, onClose, onMessage, onInvite, onFavorite, onProfile, onJoin, onRemove }) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  useLayoutEffect(() => setConfirmRemove(false), [anchor]);
  const joinable = !contact.isBlocked && !["offline", "invisible"].includes(contact.onlineStatus) && socialGamePath(contact.currentGameType, contact.currentRoomCode);
  const inviteHint = !isConnected ? "Нет соединения" : contact.isBlocked ? "Недоступно для этого игрока" : game ? `${game.name} · ${game.code}` : "Сначала откройте комнату";
  return <SocialContextMenu id={id} label={confirmRemove ? `Удалить ${contact.nickname} из друзей` : `Действия: ${contact.nickname}`} anchor={anchor} opener={opener} busy={Boolean(busy)} focusKey={confirmRemove} onClose={onClose}>
    <div className="social-context-menu__identity" role="presentation"><strong>{contact.nickname}</strong><span>{presenceText(contact)}</span></div>
    {confirmRemove ? <><p className="social-message-menu__question">Удалить из друзей?</p><button type="button" role="menuitem" className="social-text-danger" disabled={Boolean(busy)} onClick={() => onRemove(contact)}><SocialIcon name="trash" size={17}/>{busy === `remove:${contact.id}` ? "Удаляем…" : "Удалить"}</button><button type="button" role="menuitem" data-menu-cancel disabled={Boolean(busy)} onClick={() => setConfirmRemove(false)}>Отмена</button></> : <>
      <button type="button" role="menuitem" onClick={() => onMessage(contact)}><SocialIcon name="chat" size={17}/>Написать сообщение</button>
      <button type="button" role="menuitem" disabled={!game || !isConnected || contact.isBlocked || Boolean(busy)} title={inviteHint} onClick={() => onInvite(contact)}><SocialIcon name="game" size={17}/><span className="social-context-menu__item-label"><span>{busy === `invite:${contact.id}` ? "Отправляем…" : "Пригласить в игру"}</span><small>{inviteHint}</small></span></button>
      {joinable && <button type="button" role="menuitem" disabled={!isConnected} onClick={() => onJoin(contact)}><SocialIcon name="game" size={17}/>Присоединиться</button>}
      {contact.isFriend && <button type="button" role="menuitem" onClick={() => onFavorite(contact)}><SocialIcon name="star" size={17}/>{isFavorite ? "Убрать из избранного" : "В избранное"}</button>}
      <button type="button" role="menuitem" onClick={() => onProfile(contact)}><SocialIcon name="user" size={17}/>Профиль</button>
      {contact.isFriend && <><div className="social-message-menu__separator" role="separator"/><button type="button" role="menuitem" className="social-text-danger" disabled={!isConnected || Boolean(busy)} onClick={() => setConfirmRemove(true)}><SocialIcon name="trash" size={17}/>Удалить из друзей</button></>}
    </>}
  </SocialContextMenu>;
}
