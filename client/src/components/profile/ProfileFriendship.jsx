import { useEffect, useRef, useState } from "react";
import { ProfileIcon, profileRequest } from "./ProfilePrimitives";
import { friendshipAction, friendshipPresentation } from "./friendshipModel";
import ProfileTooltip from "./ProfileTooltip";

export default function ProfileFriendship({
  profile,
  socket,
  authenticated,
  onUpdate,
  compact = false,
  onOpen,
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pending = useRef(false);
  const [open, setOpen] = useState(false), [confirmRemove, setConfirmRemove] = useState(false);
  const root = useRef(null), trigger = useRef(null);
  const status = profile.friendStatus || "none";
  useEffect(() => {
    const received = (data) => {
      if (data.request?.sender?.id === profile.id)
        onUpdate({
          friendStatus: "pending_received",
          friendRequestId: data.request.id,
        });
    };
    const accepted = (data) => {
      if (data.friend?.id === profile.id)
        onUpdate({ friendStatus: "friends", friendRequestId: null });
    };
    const removed = (data) => {
      if (data.byUserId === profile.id)
        onUpdate({ friendStatus: "none", friendRequestId: null });
    };
    const updated = (data) => {
      if (data.friendId === profile.id && ["friends", "none"].includes(data.status))
        onUpdate({ friendStatus: data.status, friendRequestId: null });
    };
    socket?.on("friends:request:received", received);
    socket?.on("friends:request:accepted", accepted);
    socket?.on("friends:removed", removed);
    socket?.on("social:friends:updated", updated);
    return () => {
      socket?.off("friends:request:received", received);
      socket?.off("friends:request:accepted", accepted);
      socket?.off("friends:removed", removed);
      socket?.off("social:friends:updated", updated);
    };
  }, [socket, profile.id, onUpdate]);
  useEffect(() => {
    if (!compact || !open) return;
    root.current?.querySelector('.pc-friendship__popover button')?.focus({ preventScroll: true });
    const close = event => { if (!root.current?.contains(event.target)) { setOpen(false); setConfirmRemove(false); } };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [compact, open]);
  const act = async (kind) => {
    const action = friendshipAction(profile, kind);
    if (!authenticated || pending.current || !action) return;
    pending.current = true;
    setBusy(true);
    setError("");
    const result = await profileRequest(socket, action.event, action.payload);
    if (result.success || result.ok) {
      const nextStatus = result.friendship ? "friends" : action.status;
      onUpdate({
        friendStatus: nextStatus,
        friendRequestId:
          nextStatus === "pending_sent" ? result.request?.id || null : null,
      });
      setOpen(false); setConfirmRemove(false);
      if (compact) trigger.current?.focus({ preventScroll: true });
    } else { setError(result.error || "Не удалось изменить дружбу. Попробуйте ещё раз."); if (compact) setOpen(true); }
    pending.current = false;
    setBusy(false);
  };
  if (status === "self") return null;
  if (compact) {
    const presentation = friendshipPresentation(status);
    const unavailable = ["blocked", "blocked_by"].includes(status);
    return <div ref={root} className="pc-friendship pc-friendship--compact" data-status={status} onKeyDown={event => {
      if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); setConfirmRemove(false); trigger.current?.focus({ preventScroll: true }); }
    }}>
      <ProfileTooltip content={!authenticated ? "Войдите, чтобы добавить в друзья" : presentation.label} disabled={open}>
        <button ref={trigger} type="button" className="pc-icon pc-friendship__trigger" aria-label={presentation.label} aria-expanded={status !== 'none' ? open : undefined} disabled={busy || !authenticated || unavailable} onClick={() => {
          if (status === 'none') return act('send');
          else { onOpen?.(); setOpen(!open); setConfirmRemove(false); setError(''); }
        }}><ProfileIcon name={presentation.icon} size={18}/></button>
      </ProfileTooltip>
      {open && <div className="pc-friendship__popover" role="group" aria-label="Дружба">
        <strong>{presentation.label}</strong>
        {status === 'friends' && (confirmRemove ? <><p>Убрать {profile.nickname || 'игрока'} из друзей?</p><div className="pc-row"><button type="button" className="pc-text-button pc-friendship__remove" disabled={busy} onClick={() => act('remove')}>Удалить</button><button type="button" className="pc-text-button" disabled={busy} onClick={() => setConfirmRemove(false)}>Отмена</button></div></> : <button type="button" className="pc-text-button pc-friendship__remove" onClick={() => setConfirmRemove(true)}>Удалить из друзей</button>)}
        {status === 'pending_sent' && <button type="button" className="pc-text-button" disabled={busy || !profile.friendRequestId} onClick={() => act('cancel')}>Отменить заявку</button>}
        {status === 'pending_received' && <div className="pc-row"><button type="button" className="pc-button pc-button--primary" disabled={busy || !profile.friendRequestId} onClick={() => act('accept')}>Принять</button><button type="button" className="pc-text-button" disabled={busy || !profile.friendRequestId} onClick={() => act('reject')}>Отклонить</button></div>}
        {error && <p className="pc-error" role="alert">{error}</p>}
      </div>}
    </div>;
  }
  return (
    <div className="pc-friendship">
      {status === "friends" ? (
        <p className="pc-friendship__status">
          <ProfileIcon name="check" size={16} />У вас в друзьях
        </p>
      ) : status === "blocked" || status === "blocked_by" ? (
        <p className="pc-friendship__status">Дружба недоступна</p>
      ) : status === "pending_sent" ? (
        <>
          <p className="pc-friendship__status" role="status">
            <ProfileIcon name="clock" size={16} />
            Заявка отправлена
          </p>
          <button
            type="button"
            className="pc-text-button"
            disabled={busy || !profile.friendRequestId}
            onClick={() => act("cancel")}
          >
            Отменить заявку
          </button>
        </>
      ) : status === "pending_received" ? (
        <>
          <p className="pc-friendship__status">Хочет добавить вас в друзья</p>
          <div className="pc-row">
            <button
              type="button"
              className="pc-button pc-button--primary"
              disabled={busy || !authenticated || !profile.friendRequestId}
              onClick={() => act("accept")}
            >
              <ProfileIcon name="check" size={16} />
              Принять
            </button>
            <button
              className="pc-button"
              type="button"
              disabled={busy || !authenticated || !profile.friendRequestId}
              onClick={() => act("reject")}
            >
              Отклонить
            </button>
          </div>
        </>
      ) : (
        <button
          className="pc-button pc-button--primary"
          type="button"
          disabled={busy || !authenticated}
          onClick={() => act("send")}
        >
          <ProfileIcon name="userPlus" size={17} />
          {busy ? "Отправляем…" : "Добавить в друзья"}
        </button>
      )}
      {!authenticated && (
        <p className="pc-hint">Войдите, чтобы добавить игрока в друзья.</p>
      )}
      {error && (
        <p className="pc-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
