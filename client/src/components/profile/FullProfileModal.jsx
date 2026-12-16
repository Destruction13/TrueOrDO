import { useEffect, useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useSocial } from "../social/SocialIntegration";
import MiniProfileMoreMenu from "./MiniProfileMoreMenu";
import ProfileFriendship from "./ProfileFriendship";
import ProfileScrollArea from "./ProfileScrollArea";
import { AchievementStrip } from "./ProfileAchievements";
import ProfileBoard, {
  ProfileGameWidget,
  ProfileActivity,
  ProfileAchievements,
} from "./ProfileBoard";
import { boardWidgets } from "./boardModel";
import {
  normalizeProfile,
  profileRequest,
  observeProfile,
  getProfileSnapshot,
  ProfileDialog,
  ProfileIcon,
  ProfileIdentity,
} from "./ProfilePrimitives";
import "./ProfileFull.css";
import ProfileWishlist from './ProfileWishlist';
import { transitionProfile } from './profileNavigation';

const initialSection = (tab) =>
  ["activity", "wishlist", "achievements"].includes(tab) ? tab : "board";

export default function FullProfileModal({
  isOpen,
  onClose,
  userId,
  isSelf = false,
  initialTab = "board",
  socket: suppliedSocket,
}) {
  const auth = useAuth(),
    social = useSocial(),
    navigate = useNavigate(),
    id = useId();
  const socket = suppliedSocket || social.socket || auth.socket;
  const cachedProfile = () => getProfileSnapshot(socket, "profile:get", { targetUserId: userId });
  const [profile, setProfile] = useState(() => {
    const cached = cachedProfile();
    return cached ? normalizeProfile(cached.profile) : null;
  }),
    [loading, setLoading] = useState(() => !cachedProfile()),
    [error, setError] = useState("");
  const [tab, setTab] = useState(initialSection(initialTab)),
    [more, setMore] = useState(null),
    [loadVersion, setLoadVersion] = useState(0);
  const [note, setNote] = useState(""),
    [noteSaving, setNoteSaving] = useState(false),
    [noteStatus, setNoteStatus] = useState("");
  const self = Boolean(
    profile?.isSelf ||
    isSelf ||
    (auth.user?.id && String(profile?.id || userId) === String(auth.user.id)),
  );
  useEffect(() => {
    if (!isOpen) return;
    const cached = cachedProfile();
    setProfile(cached ? normalizeProfile(cached.profile) : null);
    setNote(cached?.profile.userNote || "");
    setTab(initialSection(initialTab));
    setMore(null);
    setNoteStatus("");
    return observeProfile(
      socket,
      "profile:get",
      { targetUserId: userId },
      {
        onLoading: (hasCached) => {
          setLoading(!hasCached);
          setError("");
        },
        onResult: (result) => {
          if (result.success) {
            setProfile(normalizeProfile(result.profile));
            setNote(current => !cached || current === (cached.profile.userNote || "") ? result.profile.userNote || "" : current);
          } else setError(result.error);
          setLoading(false);
        },
      },
    );
  }, [isOpen, socket, userId, initialTab, loadVersion]);
  const update = (updates) =>
    setProfile((current) => ({ ...current, ...updates }));
  useEffect(() => {
    if (!isOpen || !socket) return;
    const presence = data => {
      if (String(data.userId) !== String(userId)) return;
      setProfile(current => {
        if (!current) return current;
        const gameType = Object.prototype.hasOwnProperty.call(data, "currentGameType") ? data.currentGameType : current.currentGameType;
        const roomCode = Object.prototype.hasOwnProperty.call(data, "currentRoomCode") ? data.currentRoomCode : current.currentRoomCode;
        const hidden = data.onlineStatus === "offline" || (data.onlineStatus === "invisible" && !self);
        return { ...current, ...data, currentActivity: gameType && !hidden
          ? { ...(current.currentActivity?.gameType === gameType ? current.currentActivity : {}), type: "playing", gameType, roomCode, isLive: true }
          : null };
      });
    };
    socket.on('friends:status:update', presence); socket.on('profile:status:updated', presence);
    return () => { socket.off('friends:status:update', presence); socket.off('profile:status:updated', presence); };
  }, [isOpen, socket, userId, self]);
  const edit = (section = "identity") => {
    transitionProfile(()=>{onClose();navigate(`/profile?tab=${section}`);});
  };
  const friendship = profile?.friendStatus;
  const appearance = self ? auth.customization : null;
  const identity = profile && {
    ...profile,
    ...(appearance
      ? { customization: appearance, frameSlug: appearance.frameAll }
      : {}),
    ...(self && auth.user
      ? { avatarUrl: auth.user.avatarUrl, nickname: auth.user.nickname }
      : {}),
    ...(self && auth.subscription ? { subscription: auth.subscription } : {}),
  };
  return (
    <>
      <ProfileDialog
        open={isOpen}
        onClose={onClose}
        title={profile ? `Профиль ${profile.nickname}` : "Профиль игрока"}
        className={`pc-full pc-full--discord${loading || (!profile && error) ? " pc-full--pending" : ""}`}
      >
        {loading ? (
          <div className="pc-loading" role="status">
            <ProfileIcon name="user" size={36} />
            <h2>Загружаем профиль</h2>
            <p>Собираем игры и достижения…</p>
          </div>
        ) : error && !profile ? (
          <div className="pc-loading">
            <ProfileIcon name="user" size={32} />
            <h2>Профиль не загрузился</h2>
            <p role="alert">{error}</p>
            <button
              className="pc-button pc-button--primary"
              type="button"
              onClick={() => setLoadVersion((version) => version + 1)}
            >
              Попробовать снова
            </button>
          </div>
        ) : (
          profile && (
            <ProfileScrollArea className="pc-full__layout">
              <ProfileScrollArea as="aside" className="pc-full__sidebar" aria-label="Об игроке">
                <ProfileIdentity
                  profile={identity}
                  variant="sidebar"
                  statusBubble
                  onSaveBio={self ? async (bio) => {
                    const result = await auth.updateProfile({ bio });
                    update({ bio: result?.user?.bio ?? bio });
                  } : undefined}
                  nameActions={
                    self && (
                      <>
                        <button type="button" onClick={() => edit("identity")}>
                          <ProfileIcon name="edit" size={15} />
                          Редактировать профиль
                        </button>
                      </>
                    )
                  }
                >
                  <AchievementStrip
                    showEmpty={self}
                    achievements={profile.achievements?.featured}
                    total={profile.achievements?.total || 0}
                    onOpen={() => setTab("achievements")}
                  />
                  {!self && (
                    <>
                      <ProfileFriendship
                        profile={profile}
                        socket={social.socket || socket}
                        authenticated={Boolean(auth.user)}
                        onUpdate={update}
                      />
                      <div className="pc-profile-actions">
                        <button
                          className="pc-button"
                          type="button"
                          disabled={
                            !auth.user ||
                            ["blocked", "blocked_by"].includes(friendship)
                          }
                          onClick={() => {
                            onClose();
                            social.openChat(
                              profile.id,
                              profile.nickname,
                              profile.avatarUrl,
                            );
                          }}
                        >
                          <ProfileIcon name="message" size={17} />
                          Сообщение
                        </button>
                        {auth.user && (
                          <button
                            className="pc-icon"
                            type="button"
                            aria-label="Другие действия с игроком"
                            onClick={(event) => {
                              const box =
                                event.currentTarget.getBoundingClientRect();
                              setMore({
                                x: box.left,
                                y: box.bottom + 6,
                                container:
                                  event.currentTarget.closest("dialog"),
                              });
                            }}
                          >
                            <ProfileIcon name="more" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                  <section className="pc-sidebar-section">
                    <h3>Биография</h3>
                    {profile.biography ? (
                      <p className="pc-biography">{profile.biography}</p>
                    ) : self ? (
                      <button
                        className="pc-sidebar-placeholder"
                        type="button"
                        onClick={() => edit()}
                      >
                        Опишите свою жизнь одним предложением
                      </button>
                    ) : (
                      <p className="pc-sidebar-placeholder">
                        Игрок пока ничего о себе не рассказал.
                      </p>
                    )}
                  </section>
                  {profile.memberSince && (
                    <section className="pc-sidebar-section">
                      <h3>В числе участников с</h3>
                      <p>
                        {new Intl.DateTimeFormat("ru-RU", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        }).format(new Date(profile.memberSince))}
                      </p>
                    </section>
                  )}
                  <section className="pc-sidebar-section">
                    <h3>Интеграции</h3>
                    {profile.discordUsername ? (
                      <div className="pc-integration">
                        <ProfileIcon name="discord" size={20} />
                        <span>@{profile.discordUsername}</span>
                      </div>
                    ) : self ? (
                      <button
                        className="pc-text-button"
                        type="button"
                        onClick={() => edit("account")}
                      >
                        <ProfileIcon name="plus" size={16} />
                        Добавить контакт
                      </button>
                    ) : (
                      <p className="pc-sidebar-placeholder">
                        Контакты не указаны.
                      </p>
                    )}
                  </section>
                  {!self && auth.user && (
                    <form
                      className="pc-sidebar-section pc-sidebar-note"
                      onSubmit={async (event) => {
                        event.preventDefault();
                        if (noteSaving) return;
                        setNoteSaving(true);
                        setNoteStatus("");
                        const result = await profileRequest(
                          socket,
                          "profile:note:set",
                          { targetUserId: profile.id, note: note.trim() },
                        );
                        setNoteStatus(
                          result.success ? "Заметка сохранена" : result.error,
                        );
                        setNoteSaving(false);
                        if (result.success) update({ userNote: note.trim() });
                      }}
                    >
                      <label htmlFor={`${id}-note`}>
                        Заметка <span>(видна только вам)</span>
                      </label>
                      <textarea
                        id={`${id}-note`}
                        rows={2}
                        maxLength={500}
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                        placeholder="Нажмите, чтобы добавить заметку"
                      />
                      {note !== (profile.userNote || "") && (
                        <button
                          className="pc-text-button"
                          type="submit"
                          disabled={noteSaving}
                        >
                          {noteSaving ? "Сохраняем…" : "Сохранить заметку"}
                        </button>
                      )}
                      {noteStatus && (
                        <p role="status" className="pc-hint">
                          {noteStatus}
                        </p>
                      )}
                    </form>
                  )}
                </ProfileIdentity>
              </ProfileScrollArea>
              <main className="pc-full__main" aria-label="Игровой профиль">
                {error && <p className="pc-error" role="alert">{error}</p>}
                <nav
                  className="pc-tabs pc-full__tabs"
                  aria-label="Разделы профиля"
                >
                  {[
                    { key: "board", name: "Доска" },
                    { key: "activity", name: "Активность" },
                    { key: "wishlist", name: "Вишлист" },
                  ].map((item) => (
                    <button
                      type="button"
                      key={item.key}
                      aria-pressed={tab === item.key}
                      onClick={() => setTab(item.key)}
                    >
                      {item.name}
                    </button>
                  ))}
                </nav>
                <div className="pc-full__panel" key={tab}>
                  {tab === "board" && (
                    <ProfileBoard
                      profile={profile}
                      isSelf={self}
                      socket={socket}
                      onUpdate={update}
                      onOpenAchievements={() => setTab("achievements")}
                    />
                  )}
                  {tab === "activity" && <ProfileActivity profile={profile} socket={socket} isSelf={self} />}
                  {tab === "wishlist" && (
                    <section className="pc-widget">
                      <ProfileWishlist profile={profile} isSelf={self}/>
                    </section>
                  )}
                  {tab === "achievements" && (
                    <section className="pc-profile-achievements">
                      <div className="pc-board__toolbar">
                        <h2>Достижения</h2>
                        <button
                          className="pc-text-button"
                          type="button"
                          onClick={() => setTab("board")}
                        >
                          <ProfileIcon name="back" size={16} />
                          На доску
                        </button>
                      </div>
                      <ProfileAchievements
                        profile={profile}
                        isSelf={self}
                        onUpdate={update}
                      />
                    </section>
                  )}
                </div>
              </main>
            </ProfileScrollArea>
          )
        )}
      </ProfileDialog>
      {more && profile && (
        <MiniProfileMoreMenu
          targetUserId={profile.id}
          profile={{ ...profile, friendshipStatus: profile.friendStatus }}
          socket={socket}
          position={more}
          portalTarget={more.container}
          onProfileChange={update}
          onClose={() => setMore(null)}
        />
      )}
    </>
  );
}
