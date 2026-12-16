import { useEffect, useId, useRef, useState } from "react";
import { games } from "../../data/games";
import { ProfileIcon, presenceLabels } from "./ProfilePrimitives";
import ProfileTooltip from "./ProfileTooltip";
import usePresence from './usePresence';

function MiniCover({ game }) {
  const [failed, setFailed] = useState(false);
  const known = games.find(item => item.id === game.id);
  const source = game.coverUrl || known?.image;
  return <span className="pc-mini-cover">{source && !failed ? <img src={source} alt="" draggable={false} onError={() => setFailed(true)} /> : <span>{game.name?.[0] || "?"}</span>}</span>;
}

export function MiniGameCollection({ collection = [], isSelf, onOpen }) {
  if (!collection.length && !isSelf) return null;
  const Tag = onOpen ? "button" : "div";
  return <Tag type={onOpen ? "button" : undefined} className="pc-mini-collection" onClick={onOpen}>
    <span><strong>{collection.length ? "Коллекция игр" : "Добавить игры"}</strong></span>
    <span className="pc-mini-collection__covers" aria-hidden="true">
      {collection.slice(0, 3).map(game => <MiniCover key={game.id} game={game} />)}
      {collection.length > 3 ? <b>+{collection.length - 3}</b> : !collection.length && <ProfileIcon name="plus" size={15} />}
    </span>
    {collection.length > 0 && <span className="pc-visually-hidden">{collection.map(game => game.name).join(", ")}</span>}
  </Tag>;
}

export function MiniActivity({ profile, onOpen }) {
  if (!profile.currentGameType || profile.onlineStatus === 'offline' || profile.onlineStatus === 'invisible' && !profile.isSelf) return null;
  const gameId = profile.currentGameType === "tod" ? "truth-or-dare" : profile.currentGameType;
  const game = games.find(item => item.id === gameId);
  if (!game) return null;
  const Tag = onOpen ? "button" : "div";
  return <Tag type={onOpen ? "button" : undefined} className="pc-mini-activity" onClick={onOpen}>
    <span className="pc-mini-activity__heading"><span className="pc-mini-live-dot" />Сейчас играет<ProfileIcon name="arrow" size={14} /></span>
    <span className="pc-mini-activity__game"><MiniCover game={{ id: game.id, name: game.title, coverUrl: game.image }} /><span><strong>{game.title}</strong><small>В игре · PartyChaos</small></span></span>
  </Tag>;
}

export function MiniMutualFriends({ friends = [], count = 0 }) {
  if (!count) return null;
  return <div className="pc-mini-mutual">
    {friends.length > 0 && <span className="pc-mini-mutual__avatars" aria-hidden="true">{friends.slice(0, 3).map(friend => <span key={friend.id}>{friend.avatarUrl ? <img src={friend.avatarUrl} alt="" /> : friend.nickname?.[0]}</span>)}</span>}
    <span>Общих друзей: {count}</span>
  </div>;
}

export function MiniStatusPicker({ status, busy, onChange }) {
  const [open, setOpen] = useState(false);
  const present = usePresence(open);
  const root = useRef(null), trigger = useRef(null), options = useRef(null), restoreFocus = useRef(false), session = useRef(0);
  const optionsId = useId();
  const selected = ["online", "idle", "dnd", "invisible"].includes(status) ? status : "online";
  const displayed = presenceLabels[status] ? status : "offline";
  useEffect(() => {
    if (!open) return;
    const firstOption = options.current?.querySelector('[aria-pressed="true"]:not(:disabled)') || options.current?.querySelector('button:not(:disabled)');
    firstOption?.focus({ preventScroll: true });
    const dismiss = event => {
      if (!root.current?.contains(event.target)) {
        session.current += 1;
        restoreFocus.current = false;
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open, busy]);
  useEffect(() => {
    if (!open && restoreFocus.current) {
      restoreFocus.current = false;
      trigger.current?.focus({ preventScroll: true });
    }
  }, [open]);
  const closeAndFocus = () => {
    session.current += 1;
    restoreFocus.current = true;
    setOpen(false);
  };
  return <div ref={root} className="pc-mini-status" onKeyDown={event => {
    if (open && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeAndFocus();
    }
  }}>
    <ProfileTooltip content="Сменить статус" disabled={open}><button ref={trigger} type="button" className="pc-mini-status__trigger" aria-busy={busy} aria-label={`Сменить статус. Сейчас: ${presenceLabels[displayed]}`} aria-expanded={open} aria-controls={optionsId} onClick={() => {
      session.current += 1;
      restoreFocus.current = false;
      setOpen(!open);
    }}>
      <span className={`pc-mini-status__dot pc-avatar-status--${displayed}`} aria-hidden="true" />
    </button></ProfileTooltip>
    {present && <div ref={options} id={optionsId} data-open={open} aria-hidden={!open} inert={open?undefined:''} className="pc-mini-status__options" role="group" aria-label="Ваш статус">
      {["online", "idle", "dnd"].map(value => <button type="button" key={value} disabled={busy} aria-pressed={selected === value} onClick={async () => {
        const requestSession = session.current;
        if (await onChange(value) && requestSession === session.current) closeAndFocus();
      }}><span className={`pc-presence pc-presence--${value}`}><i aria-hidden="true" />{presenceLabels[value]}</span>{selected === value && <ProfileIcon name="check" size={15} />}</button>)}
    </div>}
  </div>;
}
