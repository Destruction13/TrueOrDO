import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useSocial } from "../social/SocialIntegration";
import useFocusTrap from "../../hooks/useFocusTrap";
import FullProfileModal from "./FullProfileModal";
import MiniProfileMoreMenu from "./MiniProfileMoreMenu";
import ProfileFriendship from "./ProfileFriendship";
import ProfileTooltip from "./ProfileTooltip";
import { transitionProfile } from './profileNavigation';
import usePresence from './usePresence';
import { AchievementStrip } from "./ProfileAchievements";
import { MiniActivity, MiniGameCollection, MiniMutualFriends, MiniStatusPicker } from "./MiniProfileContent";
import { placeCompanionProfile, profileLoadFailure } from "./profileModel";
import {
  normalizeProfile,
  profileRequest,
  observeProfile,
  getProfileSnapshot,
  ProfileIcon,
  ProfileIdentity,
} from "./ProfilePrimitives";
import "./ProfileSocial.css";
import "./MiniProfile.css";

export default function MiniProfile({
  targetUserId,
  socket: suppliedSocket,
  currentUserId,
  position,
  companionAnchor,
  opener,
  onClose,
  onOpenFullProfile,
  interactive = true,
  autoFocus = true,
  onPointerEnter,
  onPointerLeave,
  onInteract,
}) {
  const auth = useAuth(),
    social = useSocial(),
    navigate = useNavigate();
  const socket = suppliedSocket || social.socket || auth.socket;
  const ref = useRef(null),
    moreTrigger = useRef(null),
    trigger = useRef(opener || document.activeElement);
  const companion = Boolean(companionAnchor);
  const layerId = useId();
  const cachedProfile = () => getProfileSnapshot(socket, "social:profile:get", { targetUserId });
  const [profile, setProfile] = useState(() => {
    const cached = cachedProfile();
    return cached ? normalizeProfile(cached.profile) : null;
  }),
    [loading, setLoading] = useState(() => !cachedProfile()),
    [error, setError] = useState("");
  const [loadFailure, setLoadFailure] = useState(null),
    [loadVersion, setLoadVersion] = useState(0),
    [busy, setBusy] = useState(false);
  const [full, setFull] = useState(false),
    [fullTab, setFullTab] = useState("board"),
    [more, setMore] = useState(null);
  const [coordinates, setCoordinates] = useState({ top: 12, left: 12 });
  const morePresent=usePresence(Boolean(more)), lastMore=useRef(null);
  if(more) lastMore.current=more;
  const self = Boolean(
    profile?.isSelf ||
    ((currentUserId || auth.user?.id) &&
      String(profile?.id || targetUserId) ===
        String(currentUserId || auth.user?.id)),
  );
  const update = (updates) =>
    setProfile((current) => ({ ...current, ...updates }));
  useEffect(() => {
    const cached = cachedProfile();
    setProfile(cached ? normalizeProfile(cached.profile) : null);
    return observeProfile(
      socket,
      "social:profile:get",
      { targetUserId },
      {
        onLoading: (hasCached) => {
          setLoading(!hasCached);
          setError("");
          setLoadFailure(null);
        },
        onResult: (result) => {
          if (result.success) setProfile(normalizeProfile(result.profile));
          else {
            if (cached) setError(result.error || "Не удалось обновить профиль. Откройте его ещё раз.");
            setLoadFailure(profileLoadFailure(result));
            if (auth.user?.id && String(targetUserId) === String(auth.user.id))
              setProfile(
                normalizeProfile({
                  ...auth.user,
                  customization: auth.customization,
                }),
              );
          }
          setLoading(false);
        },
      },
    );
  }, [socket, targetUserId, auth.user?.id, loadVersion]);
  useLayoutEffect(() => {
    if (!ref.current || full) return;
    const place = () => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      const anchor = companionAnchor?.current?.getBoundingClientRect();
      if (anchor) {
        const next = placeCompanionProfile(anchor, box, { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight });
        setCoordinates(previous => Object.keys(next).every(key => previous[key] === next[key]) ? previous : next);
        return;
      }
      const left =
        position?.placement === "below"
          ? position.x - box.width
          : (position?.x || 12) + 10;
      const next = {
        left: Math.max(12, Math.min(left, innerWidth - box.width - 12)),
        top: Math.max(
          12,
          Math.min(position?.y || 12, innerHeight - box.height - 12),
        ),
      };
      setCoordinates(previous => previous.left === next.left && previous.top === next.top ? previous : next);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(ref.current);
    if (companionAnchor?.current) observer.observe(companionAnchor.current);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [position, loading, profile, full, companionAnchor]);
  useFocusTrap(ref, !full && !more && interactive && !companion);
  useEffect(() => {
    if (full) return;
    const card = ref.current;
    const close = (event) => {
      if (event.type === "keydown" && (event.key !== "Escape" || event.defaultPrevented)) return;
      if (event.type === "keydown") {
        event.preventDefault();
        if (more) setMore(null); else onClose?.();
        return;
      }
      if (
        event.type === "pointerdown" &&
        (card?.contains(event.target) ||
          opener?.contains(event.target) ||
          event.target.closest?.('[data-profile-layer]')?.getAttribute('data-profile-layer') === layerId)
      )
        return;
      onClose?.();
    };
    document.addEventListener("pointerdown", close, true);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close, true);
      document.removeEventListener("keydown", close);
    };
  }, [full, more, onClose, layerId, opener]);
  useEffect(() => {
    if (!autoFocus || full) return;
    const focus = setTimeout(() => ref.current?.focus({ preventScroll: true }), 0);
    return () => clearTimeout(focus);
  }, [autoFocus, full, loading]);
  useEffect(() => {
    const card = ref.current;
    return () => {
      if ((card?.contains(document.activeElement) || document.activeElement === document.body) && trigger.current?.isConnected)
        trigger.current.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const handler = (data) => {
      if (String(data.userId) === String(profile?.id))
        update({ onlineStatus: data.onlineStatus, ...(Object.hasOwn(data, "currentGameType") ? { currentGameType: data.currentGameType, currentRoomCode: data.currentRoomCode } : {}) });
    };
    socket?.on("profile:status:updated", handler);
    socket?.on("friends:status:update", handler);
    return () => {
      socket?.off("profile:status:updated", handler);
      socket?.off("friends:status:update", handler);
    };
  }, [socket, profile?.id]);
  const edit = (section) => {
    transitionProfile(()=>{onClose?.(); navigate(`/profile?tab=${section}`);});
  };
  const openFull = (tab = "board") => {
    if (onOpenFullProfile) onOpenFullProfile(profile?.id || targetUserId, tab);
    else {
      setFullTab(tab);
      setFull(true);
    }
  };
  const showMore = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    setMore(current => current ? null : { x: box.left, y: box.bottom + 6 });
  };
  const changeStatus = async (status) => {
    setBusy(true);
    setError("");
    const result = await profileRequest(socket, "social:status:set", { status });
    const success = Boolean(result.success || result.ok);
    if (success) update({ onlineStatus: status });
    else setError(result.error || "Не удалось сменить статус. Попробуйте ещё раз.");
    setBusy(false);
    return success;
  };
  const signOut = async () => {
    setError("");
    try {
      await auth.logout();
      onClose?.();
      return true;
    } catch {
      setError("Не удалось выйти. Попробуйте ещё раз.");
      return false;
    }
  };
  if (full)
    return (
      <FullProfileModal
        isOpen
        userId={profile?.id || targetUserId}
        isSelf={self}
        initialTab={fullTab}
        socket={socket}
        onClose={() => {
          setFull(false);
          setLoadVersion((version) => version + 1);
        }}
      />
    );
  const menuContent = (companion ? morePresent : more) && profile && <MiniProfileMoreMenu
    targetUserId={profile.id}
    profile={{ ...profile, friendshipStatus: profile.friendStatus }}
    socket={socket}
    position={more || lastMore.current}
    anchorRef={moreTrigger}
    inline={companion}
    layerId={layerId}
    onProfileChange={update}
    onSignOut={self ? signOut : undefined}
    onClose={() => {setMore(null);moreTrigger.current?.focus({preventScroll:true});}}
    onOpenFullProfile={() => { setMore(null); openFull(); }}
  />;
  const actions=companion ? <div className="pc-mini-actions-surface" data-open={Boolean(more)} aria-hidden={!more} inert={more?undefined:''}>{menuContent}</div> : menuContent;
  const showAliasClose =
    onClose && interactive && Boolean(document.querySelector?.(".alias-page[data-alias-theme]"));
  return createPortal(
    <>
      <section
        ref={ref}
        className={`pc-profile pc-mini pc-mini--social pc-mini--card${companion ? " pc-mini--companion" : ""}${interactive ? "" : " pc-mini--preview"}`}
        data-placement={coordinates.placement}
        data-profile-layer={layerId}
        style={{ top: coordinates.top, left: coordinates.left }}
        role="dialog"
        tabIndex={-1}
        aria-label={self ? "Карточка вашего профиля" : "Карточка игрока"}
        aria-busy={loading}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onPointerDownCapture={onInteract}
        onKeyDown={event => {
          if (event.key === "Escape" && !event.defaultPrevented) {
            event.preventDefault(); event.stopPropagation();
            if (more) setMore(null); else onClose?.();
          }
        }}
      >
        <div className="pc-mini__cover-tools">
        {profile && !self && <ProfileFriendship compact profile={profile} socket={social.socket || socket} authenticated={Boolean(auth.user)} onUpdate={update} onOpen={() => setMore(null)}/>}
        {profile && <ProfileTooltip content="Ещё" disabled={Boolean(more)}><button ref={moreTrigger} className="pc-icon" type="button" aria-label={self ? "Действия с профилем" : "Другие действия с игроком"} aria-haspopup={companion ? undefined : "menu"} aria-expanded={Boolean(more)} onClick={showMore}><ProfileIcon name="more" size={18} /></button></ProfileTooltip>}
        {showAliasClose && (
          <button
            className="pc-icon pc-mini__close pc-mini__close--alias"
            type="button"
            aria-label="Закрыть карточку"
            onClick={() => onClose()}
          >
            <ProfileIcon name="close" size={18} />
          </button>
        )}
        </div>
        {!profile ? (
          <div className="pc-mini-state">
            <ProfileIcon name="user" size={28} />
            <h2>{loading ? "Загружаем профиль…" : loadFailure?.title}</h2>
            <p role={loading ? "status" : "alert"}>
              {loading ? "Подождите немного." : loadFailure?.description}
            </p>
            {!loading && loadFailure?.canRetry && (
              <button
                className="pc-button"
                type="button"
                onClick={() => setLoadVersion((version) => version + 1)}
              >
                Повторить загрузку
              </button>
            )}
          </div>
        ) : (
          <>
            <ProfileIdentity
              profile={
                self
                  ? {
                      ...profile,
                      customization:
                        auth.customization || profile.customization,
                      avatarUrl: auth.user?.avatarUrl || profile.avatarUrl,
                      subscription: auth.subscription || profile.subscription,
                    }
                  : profile
              }
              compact
              statusBubble
              onSaveBio={self ? async (bio) => {
                const result = await auth.updateProfile({ bio });
                update({ bio: result?.user?.bio ?? bio });
              } : undefined}
              showPresence={false}
              onOpenProfile={() => openFull()}
              avatarStatus={self ? <MiniStatusPicker status={profile.onlineStatus} busy={busy} onChange={changeStatus} /> : undefined}
            >
              <AchievementStrip
                badgesOnly
                showEmpty={self}
                achievements={profile.achievements?.featured}
                total={profile.achievements?.total || 0}
                onOpen={() => openFull("achievements")}
              />
            </ProfileIdentity>
            {companion && morePresent ? actions : <div className="pc-mini__body">
              {!self && <MiniMutualFriends friends={profile.mutualFriends} count={profile.mutualFriendsCount} />}
              {profile.biography && profile.biography !== profile.bio && <p className="pc-mini-about">{profile.biography}</p>}
              {profile.discordUsername && <p className="pc-mini-contact"><ProfileIcon name="discord" size={15} />{profile.discordUsername}</p>}
              {!profile.isBlocked && <>
                <MiniGameCollection collection={profile.gameCollection} isSelf={self} onOpen={() => openFull()} />
                <MiniActivity profile={profile} onOpen={() => openFull("activity")} />
              </>}
              {self ? (
                <>
                  <div className="pc-mini-owner-actions">
                    <button className="pc-mini-edit" type="button" onClick={() => edit("identity")}>
                      <ProfileIcon name="edit" size={17} />
                      Редактировать профиль
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="pc-mini-contact-actions">
                    <button
                      className="pc-mini-compose"
                      type="button"
                      aria-label={`Написать ${profile.nickname}`}
                      disabled={
                        !auth.user ||
                        ["blocked", "blocked_by"].includes(profile.friendStatus)
                      }
                      onClick={() => {
                        onClose?.();
                        social.openChat(
                          profile.id,
                          profile.nickname,
                          profile.avatarUrl,
                        );
                      }}
                    >
                      <ProfileIcon name="message" size={18} />
                      <span>Сообщение</span>
                    </button>
                  </div>
                  <button
                    className="pc-button pc-mini-full-profile"
                    type="button"
                    aria-label="Открыть полный профиль"
                    onClick={() => openFull()}
                  >
                    <ProfileIcon name="user" size={17}/>
                    Полный профиль
                    <ProfileIcon name="arrow" size={16} />
                  </button>
                </>
              )}
            </div>}
          </>
        )}
        {profile && error && (
          <div className="pc-error" role="alert">
            {error}
          </div>
        )}
      </section>
      {!companion && actions}
    </>,
    document.body,
  );
}
