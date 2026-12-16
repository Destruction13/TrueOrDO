import { useLayoutEffect, useState } from "react";
import SocialContextMenu from "./SocialContextMenu";
import { SocialIcon } from "./SocialPrimitives";

export default function SocialMessageMenu({ id, message, anchor, opener, canEdit, canDelete, busy, onClose, onReply, onCopy, onForward, onEdit, onDelete }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  useLayoutEffect(() => setConfirmDelete(false), [anchor]);
  return <SocialContextMenu id={id} label={confirmDelete ? "Подтверждение удаления сообщения" : "Действия с сообщением"} anchor={anchor} opener={opener} busy={busy} focusKey={confirmDelete} onClose={onClose}>
    {confirmDelete ? <><p className="social-message-menu__question">Удалить сообщение для всех?</p><button type="button" role="menuitem" className="social-text-danger" disabled={busy} onClick={() => onDelete(message)}><SocialIcon name="trash" size={17}/>{busy ? "Удаляем…" : "Удалить"}</button><button type="button" role="menuitem" data-menu-cancel disabled={busy} onClick={() => setConfirmDelete(false)}>Отмена</button></> : <>
      <button type="button" role="menuitem" onClick={() => onReply(message)}><SocialIcon name="reply" size={17}/>Ответить</button>
      <button type="button" role="menuitem" onClick={() => onCopy(message)}><SocialIcon name="copy" size={17}/>Копировать</button>
      <button type="button" role="menuitem" onClick={() => onForward(message)}><SocialIcon name="forward" size={17}/>Переслать</button>
      {canEdit && <button type="button" role="menuitem" onClick={() => onEdit(message)}><SocialIcon name="edit" size={17}/>Редактировать</button>}
      {canDelete && <><div className="social-message-menu__separator" role="separator"/><button type="button" role="menuitem" className="social-text-danger" onClick={() => setConfirmDelete(true)}><SocialIcon name="trash" size={17}/>Удалить</button></>}
    </>}
  </SocialContextMenu>;
}
