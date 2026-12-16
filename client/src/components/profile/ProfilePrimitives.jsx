import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import AvatarFrame from "../ui/AvatarFrame";
import StyledNickname from "../ui/StyledNickname";
import ProfileTooltip from "./ProfileTooltip";
import ProfileSubscriptionBadge from "./ProfileSubscriptionBadge";
import "./ProfileSystem.css";
import "./ProfilePolish.css";
export { profileRequest, observeProfile, getProfileSnapshot } from "./profileRequest";

export const presenceLabels = {
  online: "В сети",
  idle: "Отошёл",
  dnd: "Не беспокоить",
  invisible: "Невидимый",
  offline: "Не в сети",
  in_game: "В игре",
};
export const profileGames = {
  alias: "Alias",
  tod: "Правда или действие",
  "truth-or-dare": "Правда или действие",
  codenames: "Codenames",
  emotional: "Эмоциональный интеллект",
};
export function normalizeProfile(profile = {}) {
  const c = profile.customization || profile.nicknameStyle || {};
  return {
    ...profile,
    id: profile.id || profile.userId,
    nickname: profile.nickname || "Игрок",
    avatarUrl: profile.avatarUrl || profile.avatar,
    frameSlug: profile.frameSlug ?? c.frameSlug ?? c.frameAll,
    customization: {
      ...c,
      nicknameColorType: c.nicknameColorType || c.colorType || "basic",
      nicknameCustomColor: c.nicknameCustomColor || c.customColor,
      nicknameGradient: c.nicknameGradient || c.gradient,
      nicknameGlow: c.nicknameGlow || c.glow,
    },
    friendStatus: profile.friendStatus || profile.friendshipStatus || "none",
    friendRequestId: profile.friendRequestId || profile.friendshipRequestId,
  };
}
export function ProfileIcon({ name, size = 20 }) {
  const paths = {
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
      </>
    ),
    edit: <path d="m15 4 5 5M4 20l5-1L20 8a2 2 0 0 0-5-5L4 14Z" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" /></>,
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
    back: <path d="M20 12H4m6-6-6 6 6 6" />,
    check: <path d="m5 12 4 4L19 6" />,
    palette: (
      <>
        <path d="M12 3a9 9 0 0 0 0 18h1a2 2 0 0 0 0-4 2 2 0 0 1 0-4h3a5 5 0 0 0 0-10Z" />
        <path d="M7 8h.01M11 6h.01M6 12h.01M16 7h.01" />
      </>
    ),
    trophy: (
      <>
        <path d="M8 3h8v6a4 4 0 0 1-8 0Zm0 2H4v3a4 4 0 0 0 5 4m7-7h4v3a4 4 0 0 1-5 4m-3 1v5m-5 3h10m-8 0v-3h6v3" />
      </>
    ),
    exit: <path d="M10 4H4v16h6m5-13 5 5-5 5M9 12h11" />,
    message: <path d="M21 11a9 9 0 0 1-9 9H3l2-5a9 9 0 1 1 16-4Z" />,
    more: (
      <>
        <circle cx="5" cy="12" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="19" cy="12" r="1" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    up: <path d="M12 20V4m-6 6 6-6 6 6" />,
    userPlus: (
      <>
        <circle cx="9" cy="8" r="4" />
        <path d="M2 21v-2a7 7 0 0 1 13-4m5-8v8m-4-4h8" />
      </>
    ),
    userCheck: <><circle cx="9" cy="8" r="4" /><path d="M2 21v-2a7 7 0 0 1 10-6m2 5 3 3 5-6" /></>,
    games: (
      <>
        <path d="M7 7h10a4 4 0 0 1 4 3l1 7a3 3 0 0 1-5 2l-2-2H9l-2 2a3 3 0 0 1-5-2l1-7a4 4 0 0 1 4-3Z" />
        <path d="M6 12h4m-2-2v4m7-2h.01m3 2h.01" />
      </>
    ),
    sparkle: <path d="m12 3 3 6 6 3-6 3-3 6-3-6-6-3 6-3Z" />,
    medal: (
      <>
        <circle cx="12" cy="9" r="6" />
        <path d="m8 14-2 8 6-3 6 3-2-8" />
      </>
    ),
    discord: (
      <>
        <path d="m8 5-4 2-2 11 6 3 2-3m6-13 4 2 2 11-6 3-2-3M8 6a14 14 0 0 1 8 0M7 17a13 13 0 0 0 10 0" />
        <circle cx="8" cy="12" r="1" />
        <circle cx="16" cy="12" r="1" />
      </>
    ),
    eye: (
      <>
        <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    flag: <path d="M5 22V3c5-4 9 4 14 0v11c-5 4-9-4-14 0" />,
    lock: (
      <>
        <rect x="5" y="10" width="14" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" />
      </>
    ),
    image: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <circle cx="8" cy="8" r="2" />
        <path d="m3 17 6-5 4 4 3-3 5 5" />
      </>
    ),
    chevron: <path d="m8 10 4 4 4-4" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.user}
    </svg>
  );
}
export function ProfileDiscordLink({ profile }) {
  const discordId = profile.discordId;
  if (typeof discordId !== "string" || !/^\d{17,20}$/.test(discordId)) return null;
  return <ProfileTooltip content="Открыть Discord">
    <a
      className="pc-discord-link"
      href={`https://discord.com/users/${discordId}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Открыть профиль ${profile.nickname || "игрока"} в Discord`}
    ><ProfileIcon name="discord" size={16} /></a>
  </ProfileTooltip>;
}
export const PROFILE_COMMENT_LIMIT = 80;
export const PROFILE_COMMENT_LINES = 4;
export const normalizeProfileComment = (value = "") => String(value)
  .replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ")
  .split("\n").slice(0, PROFILE_COMMENT_LINES).join("\n").slice(0, PROFILE_COMMENT_LIMIT);
export const profileLevelStages = [
  { min: 1, max: 9, name: "Орбита" },
  { min: 10, max: 24, name: "Реактор" },
  { min: 25, max: 49, name: "Кристалл" },
  { min: 50, max: 99, name: "Сверхновая" },
  { min: 100, max: null, name: "Портал" },
];
export function ProfileLevel({ level }) {
  const id = `pc-level-${useId().replace(/:/g, "")}`;
  const value = Math.max(1, Math.floor(Number(level) || 1));
  const tier = profileLevelStages.reduce((current, stage) => value >= stage.min ? stage.min : current, 1);
  const core = {
    1: "M24 6h5q13 0 13 13v6q0 13-13 13h-5q-13 0-13-13v-6Q11 6 24 6Z",
    10: "M43 22a17 17 0 1 1-34 0 17 17 0 0 1 34 0Z",
    25: "M26 3 43 12v20L26 41 9 32V12Z",
    50: "m26 2 6 8 10-3-3 10 10 5-10 5 3 10-10-3-6 8-6-8-10 3 3-10-10-5 10-5-3-10 10 3Z",
    100: "M23 3q3-3 6 0l17 16q3 3 0 6L29 41q-3 3-6 0L6 25q-3-3 0-6Z",
  }[tier];
  return <ProfileTooltip content={`Уровень ${value}`}>
    <span className="pc-profile-level" data-tier={tier} data-digits={String(value).length} role="img" aria-label={`Уровень ${value}`}>
      <svg viewBox="0 0 52 44" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-material`} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="var(--pc-level-highlight)" /><stop offset=".48" stopColor="var(--pc-level-surface)" /><stop offset="1" stopColor="var(--pc-level-line)" />
          </linearGradient>
          <linearGradient id={`${id}-hologram`} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#a7e6f0" /><stop offset=".35" stopColor="#dec4ff" /><stop offset=".65" stopColor="#ffd9eb" /><stop offset="1" stopColor="#fff0b6" />
          </linearGradient>
          <pattern id={`${id}-etch`} width="4" height="4" patternUnits="userSpaceOnUse">
            <path d={tier === 10 ? "M1 1h1M3 3h1" : "M0 4 4 0"} fill="none" stroke="currentColor" strokeWidth=".55" opacity=".2" />
          </pattern>
          <clipPath id={`${id}-clip`}><path d={core} /></clipPath>
        </defs>
        {tier === 1 && <>
          <ellipse className="pc-profile-level__orbit" cx="26" cy="22" rx="24" ry="10" transform="rotate(-28 26 22)" />
          <circle className="pc-profile-level__particle" cx="44" cy="11" r="2.5" />
        </>}
        {tier === 10 && <g className="pc-profile-level__rotor">
          <circle className="pc-profile-level__orbit pc-profile-level__segments" cx="26" cy="22" r="21" />
          <circle className="pc-profile-level__particle" cx="26" cy="1" r="2.1" />
          <circle className="pc-profile-level__particle" cx="26" cy="43" r="1.6" />
        </g>}
        {tier === 25 && <g className="pc-profile-level__circuit">
          <path d="M14 9V5H6v7M38 35v4h8v-7M9 22H3m40 0h6" />
          <rect x="3" y="10" width="5" height="5" rx="1" /><rect x="44" y="29" width="5" height="5" rx="1" />
        </g>}
        {tier === 50 && <g className="pc-profile-level__energy">
          <path d="m4 5 2 3 3 1-3 1-2 3-1-3-2-1 2-1Zm42 26 2 3 3 1-3 1-2 3-1-3-2-1 2-1Z" />
          <circle cx="47" cy="6" r="1.5" /><circle cx="6" cy="37" r="1.4" />
        </g>}
        {tier === 100 && <g className="pc-profile-level__portal">
          <ellipse className="pc-profile-level__orbit" cx="26" cy="22" rx="25" ry="11" transform="rotate(-35 26 22)" />
          <ellipse className="pc-profile-level__orbit pc-profile-level__orbit--extra" cx="26" cy="22" rx="25" ry="11" transform="rotate(35 26 22)" />
          <path className="pc-profile-level__particle" d="m45 5 1.5 3.5L50 10l-3.5 1.5L45 15l-1.5-3.5L40 10l3.5-1.5Z" />
        </g>}
        <path className="pc-profile-level__core" d={core} fill={`url(#${id}-${tier === 100 ? "hologram" : "material"})`} />
        <g clipPath={`url(#${id}-clip)`}>
          {tier >= 10 && <rect width="52" height="44" fill={`url(#${id}-etch)`} />}
          {tier === 10 && <circle className="pc-profile-level__inlay" cx="26" cy="22" r="13.5" />}
          {tier === 25 && <g className="pc-profile-level__facets"><path d="M26 3v12L9 12ZM43 12 35 22l8 10ZM26 41V29L9 32Z" /><path className="pc-profile-level__facet-light" d="m26 3 17 9-17 3ZM9 12l8 10-8 10ZM26 41l17-9-17-3Z" /></g>}
          {tier === 50 && <g className="pc-profile-level__facets"><path d="m26 2 1 11-7-3ZM49 22l-11 1 1-6ZM26 42l-1-11 7 3ZM3 22l11-1-1 6Z" /></g>}
          {tier === 100 && <g className="pc-profile-level__facets"><path d="M26 0v11L5 22ZM52 22H40L26 44v-9Z" /><path className="pc-profile-level__facet-light" d="M26 0 52 22H40ZM5 22l21 22v-9L14 22Z" /></g>}
          {(tier === 25 || tier === 100) && <g className="pc-profile-level__sheen"><path d="m-15-4 12-2 16 54-12 2Z" /></g>}
        </g>
        {tier === 1 && <path className="pc-profile-level__orbit pc-profile-level__orbit--front" d="M4 27c2 7 18 3 30-2" />}
      </svg>
      <b className="pc-profile-level__number" aria-hidden="true">{value}</b>
    </span>
  </ProfileTooltip>;
}
export function ProfileStatusBubble({ bio, status, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(normalizeProfileComment(bio || ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const expandTimer = useRef(null);
  const saving = useRef(false);
  const editButton = useRef(null);
  const textId = useId();
  const textRef = useRef(null);
  const editorRef = useRef(null);
  const bubbleRef = useRef(null), previousHeight = useRef(0), heightMotion = useRef(null);
  useLayoutEffect(() => {
    const element=bubbleRef.current;
    if(!element) return;
    heightMotion.current?.cancel();
    const next=element.getBoundingClientRect().height;
    if(previousHeight.current && Math.abs(next-previousHeight.current)>1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      heightMotion.current=element.animate?.([{height:`${previousHeight.current}px`},{height:`${next}px`}],{duration:180,easing:'cubic-bezier(.16,1,.3,1)'});
    }
    previousHeight.current=next;
    return()=>heightMotion.current?.cancel();
  },[editing,bio,expanded]);
  const [textHeight, setTextHeight] = useState(36);
  const text = normalizeProfileComment(bio || "");
  useEffect(() => () => clearTimeout(expandTimer.current), []);
  useLayoutEffect(() => {
    if (!textRef.current) return;
    const measure = () => setTextHeight(Math.ceil(textRef.current?.getBoundingClientRect().height || 18));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(textRef.current);
    return () => observer.disconnect();
  }, [text, editing]);
  useLayoutEffect(() => {
    if (!editing || !editorRef.current) return;
    const field = editorRef.current;
    field.style.height = "0px";
    field.style.height = `${field.scrollHeight}px`;
  }, [editing, draft]);
  if (!text && !onSave) return null;
  const close = () => {
    setEditing(false);
    setError("");
    requestAnimationFrame(() => editButton.current?.focus({ preventScroll: true }));
  };
  const save = async (value) => {
    if (!onSave || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      if (await onSave(value) === false) throw new Error("Не удалось сохранить комментарий. Попробуйте ещё раз.");
      close();
    } catch (failure) {
      setError(failure.message || "Не удалось сохранить комментарий. Попробуйте ещё раз.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const edit = () => { setDraft(normalizeProfileComment(bio || "")); setError(""); setEditing(true); };
  return <div ref={bubbleRef}
    className={`pc-status-bubble${expanded ? " pc-status-bubble--expanded" : ""}${editing ? " pc-status-bubble--editing" : ""}`}
    onPointerEnter={(event) => {
      clearTimeout(expandTimer.current);
      if (event.pointerType !== "touch") expandTimer.current = setTimeout(() => setExpanded(true), 450);
    }}
    onPointerLeave={(event) => {
      clearTimeout(expandTimer.current);
      if (!event.currentTarget.querySelector(":focus-visible")) setExpanded(false);
    }}
    onFocusCapture={(event) => {
      if (event.target.matches(":focus-visible")) { clearTimeout(expandTimer.current); setExpanded(true); }
    }}
    onBlurCapture={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
    }}
  >
    {editing ? <form className="pc-status-editor" onSubmit={(event) => { event.preventDefault(); save(draft.trim()); }} onKeyDown={(event) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); }
    }}>
      <label className="pc-field"><span className="pc-visually-hidden">Комментарий</span>
        <textarea ref={editorRef} autoFocus rows={3} maxLength={PROFILE_COMMENT_LIMIT} aria-description="Shift+Enter — новая строка, Enter — сохранить. До 80 символов и 4 строк." value={draft} disabled={busy} onChange={(event) => setDraft(normalizeProfileComment(event.target.value))} onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent?.isComposing) { event.preventDefault(); event.currentTarget.form.requestSubmit(); }
        }} />
      </label>
      <div className="pc-status-editor__actions">
        <ProfileTooltip content="Сохранить комментарий"><button type="submit" className="pc-icon" aria-label="Сохранить комментарий" disabled={busy}><ProfileIcon name="check" size={17} /></button></ProfileTooltip>
        <ProfileTooltip content="Удалить комментарий"><button type="button" className="pc-icon" aria-label="Удалить комментарий" disabled={busy} onClick={() => save("")}><ProfileIcon name="trash" size={16} /></button></ProfileTooltip>
      </div>
      <span className="pc-status-editor__count">{draft.length}/{PROFILE_COMMENT_LIMIT}</span>
    </form> : <>
      {bio ? <button
        type="button"
        className="pc-status-bubble__toggle"
        aria-label={expanded ? "Свернуть комментарий" : "Раскрыть комментарий"}
        aria-expanded={expanded}
        aria-describedby={textId}
        onClick={() => { clearTimeout(expandTimer.current); setExpanded((current) => !current); }}
      ><span className={`pc-status-bubble__viewport${!expanded && textHeight > 36 ? " pc-status-bubble__viewport--truncated" : ""}`} style={{ height: expanded ? textHeight : Math.min(36, textHeight) }}><span ref={textRef} id={textId} className="pc-status-bubble__text">{text}</span></span></button> : onSave ? <button ref={editButton} className="pc-status-bubble__add" type="button" onClick={edit}>Добавить комментарий</button> : <p className="pc-status-bubble__text">{presenceLabels[status] || presenceLabels.offline}</p>}
      {bio && onSave && <div className="pc-status-bubble__tools">
        <ProfileTooltip content="Изменить комментарий"><button ref={editButton} type="button" className="pc-icon" aria-label="Изменить комментарий" disabled={busy} onClick={edit}><ProfileIcon name="edit" size={15} /></button></ProfileTooltip>
        <ProfileTooltip content="Удалить комментарий"><button type="button" className="pc-icon" aria-label="Удалить комментарий" disabled={busy} onClick={() => save("")}><ProfileIcon name="trash" size={15} /></button></ProfileTooltip>
      </div>}
    </>}
    {error && <p className="pc-error" role="alert">{error}</p>}
  </div>;
}
export function ProfileIdentity({
  profile: source,
  compact = false,
  variant = "default",
  statusBubble = false,
  onSaveBio,
  avatarStatus,
  showPresence = !statusBubble,
  nameActions,
  onOpenProfile,
  children,
}) {
  const profile = normalizeProfile(source);
  const status = profile.onlineStatus || "offline";
  return (
    <div
      className={`pc-identity${compact ? " pc-identity--compact" : ""}${variant === "sidebar" ? " pc-identity--sidebar" : ""}${statusBubble ? " pc-identity--bubble" : ""}`}
    >
      <div className="pc-cover" aria-hidden="true">
        <img src="/brand/party-mark.svg" alt="" />
        <span />
        <span />
      </div>
      <div className="pc-identity__body">
        <div className="pc-identity__portrait">
          <div className="pc-identity__avatar">
            <AvatarFrame
              size={compact ? "m" : "l"}
              frameSlug={profile.frameSlug}
            >
              {profile.avatarUrl ? (
                <img className="pc-avatar" src={profile.avatarUrl} alt="" />
              ) : (
                <span className="pc-avatar pc-avatar--fallback">
                  {profile.nickname[0]?.toUpperCase()}
                </span>
              )}
            </AvatarFrame>
            {avatarStatus || (statusBubble && (
              <i
                className={`pc-avatar-status pc-avatar-status--${status}`}
                title={presenceLabels[status] || presenceLabels.offline}
                role={!showPresence ? "img" : undefined}
                aria-label={!showPresence ? presenceLabels[status] || presenceLabels.offline : undefined}
              />
            ))}
            {onOpenProfile && (
              <ProfileTooltip content="Открыть полный профиль"><button
                className="pc-identity__avatar-link"
                type="button"
                onClick={onOpenProfile}
                aria-label={`Открыть полный профиль ${profile.nickname}`}
              /></ProfileTooltip>
            )}
          </div>
          {statusBubble && (
            <ProfileStatusBubble bio={profile.bio} status={status} onSave={onSaveBio} />
          )}
        </div>
        <div className="pc-identity__name">
          <h2>
            {onOpenProfile ? (
              <button
                className="pc-identity__name-link"
                type="button"
                onClick={onOpenProfile}
              >
                <StyledNickname
                  name={profile.nickname}
                  customization={profile.customization}
                />
              </button>
            ) : (
              <StyledNickname
                name={profile.nickname}
                customization={profile.customization}
              />
            )}
          </h2>
          {profile.level != null && <ProfileLevel level={profile.level} />}
          <ProfileSubscriptionBadge subscription={profile.subscription} />
          <ProfileDiscordLink profile={profile} />
          {profile.tag && <span className="pc-tag">#{profile.tag}</span>}
        </div>
        {nameActions && <div className="pc-name-actions">{nameActions}</div>}
        {showPresence && <div className="pc-identity__meta">
          {showPresence && <span className={`pc-presence pc-presence--${status}`}>
          <i aria-hidden="true" />
          {profileGames[profile.currentGameType] && status === "in_game"
            ? `Играет в ${profileGames[profile.currentGameType]}`
            : presenceLabels[status] || presenceLabels.offline}
          </span>}
        </div>}
        {profile.bio && !statusBubble && (
          <p className="pc-bio">{profile.bio}</p>
        )}
        {children}
      </div>
    </div>
  );
}
export function ProfileDialog({
  open,
  onClose,
  title,
  children,
  className = "",
}) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (!open) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = old;
    };
  }, [open]);
  return createPortal(
    <dialog
      ref={ref}
      className={`pc-profile pc-dialog ${className}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target !== ref.current) return;
        const b = ref.current.getBoundingClientRect();
        if (
          e.clientX < b.left ||
          e.clientX > b.right ||
          e.clientY < b.top ||
          e.clientY > b.bottom
        )
          onClose();
      }}
    >
      <button
        className="pc-icon pc-dialog__close"
        type="button"
        onClick={onClose}
        aria-label="Закрыть профиль"
      >
        <ProfileIcon name="close" />
      </button>
      {open && children}
    </dialog>,
    document.body,
  );
}
