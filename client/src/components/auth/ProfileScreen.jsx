import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import ProfileAppearance, { preloadAppearance } from "../profile/ProfileAppearance";
import ProfileAccount from "../profile/ProfileAccount";
import "../profile/ProfileEditor.css";
import MiniProfilePreview from "../profile/MiniProfilePreview";
import FullProfileModal from "../profile/FullProfileModal";
import ProfileAchievements, { preloadAchievements } from "../profile/ProfileAchievements";
import ProfileLevelGuide from "../profile/ProfileLevelGuide";
import {
  ProfileIcon,
  observeProfile,
  normalizeProfileComment,
} from "../profile/ProfilePrimitives";

export default function ProfileScreen({ onBack }) {
  const auth = useAuth(),
    location = useLocation();
  const [tab, setTab] = useState(
      ["identity", "appearance", "achievements", "account"].includes(
        new URLSearchParams(location.search).get("tab"),
      )
        ? new URLSearchParams(location.search).get("tab")
        : "identity",
    ),
    [full, setFull] = useState(false),
    [profile, setProfile] = useState(null),
    [draft, setDraft] = useState({
      nickname: auth.user?.nickname || "",
      bio: normalizeProfileComment(auth.user?.bio || ""),
      biography: auth.user?.biography || "",
    }),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [busy, setBusy] = useState(false),
    [avatarBusy, setAvatarBusy] = useState(false),
    [loadVersion, setLoadVersion] = useState(0);
  const fileRef = useRef(null);
  useEffect(() => {
    setProfile(current => current && current.id === auth.user?.id
      ? { ...current, xp: auth.user.xp ?? current.xp, level: auth.user.level ?? current.level }
      : current);
  }, [auth.user?.id, auth.user?.xp, auth.user?.level]);
  useEffect(() => { preloadAppearance().catch(() => {}); preloadAchievements().catch(() => {}); }, []);
  useEffect(() => {
    const section = new URLSearchParams(location.search).get("tab");
    if (["identity", "appearance", "achievements", "account"].includes(section))
      setTab(section);
  }, [location.key, location.search]);
  useEffect(() => {
    return observeProfile(
      auth.socket,
      "profile:get",
      {
        targetUserId: auth.user?.id,
      },
      {
        onLoading: () => setError(""),
        onResult: (result) => {
          if (result.success) {
            setProfile(result.profile);
            setDraft({
              nickname: result.profile.nickname || "",
              bio: normalizeProfileComment(result.profile.bio || ""),
              biography: result.profile.biography || "",
            });
          } else setError(result.error);
        },
      },
      { cache: false },
    );
  }, [auth.user?.id, auth.socket, loadVersion]);
  useEffect(() => {
    document.title = "Ваш профиль — PartyChaos";
  }, []);
  const saveProfile = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await auth.updateProfile({
        nickname: draft.nickname.trim(),
        bio: draft.bio.trim(),
        biography: draft.biography.trim(),
      });
      setProfile((p) => ({ ...p, ...draft }));
      setSuccess("Профиль сохранён");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "image/gif", "image/webp"].includes(
        file.type,
      ) ||
      file.size > 10 * 1024 * 1024
    ) {
      setError("Выберите JPG, PNG, GIF или WebP размером до 10 МБ.");
      e.target.value = "";
      return;
    }
    setAvatarBusy(true);
    setError("");
    try {
      await auth.uploadAvatar(file);
      setSuccess("Аватар обновлён");
    } catch (e) {
      setError(e.message);
    } finally {
      setAvatarBusy(false);
      e.target.value = "";
    }
  };
  if (!auth.user) return null;
  return (
    <div className="pc-profile pc-editor-page">
      <header className="pc-site-header">
        <Link to="/" className="pc-brand">
          <img src="/brand/party-mark.svg" alt="" />
          <span>PartyChaos</span>
        </Link>
        <button
          className="pc-button pc-button--quiet"
          type="button"
          onClick={onBack}
        >
          <ProfileIcon name="back" size={17} />
          Назад к играм
        </button>
      </header>
      <main className="pc-editor">
        <div className="pc-editor__title">
          <div>
            <h1>Ваш профиль</h1>
            <p>Узнаваемый никнейм. Своя компания. Ваш стиль.</p>
          </div>
          <button
            type="button"
            className="pc-button"
            onClick={() => setFull(true)}
          >
            <ProfileIcon name="user" size={18} />
            Посмотреть профиль
          </button>
        </div>
        <div className="pc-editor__layout">
          <nav className="pc-editor__nav" aria-label="Настройки профиля">
            {[
              { id: "identity", name: "О себе", icon: "user" },
              { id: "appearance", name: "Оформление", icon: "palette" },
              { id: "achievements", name: "Достижения", icon: "trophy" },
              { id: "account", name: "Аккаунт", icon: "lock" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={tab === item.id}
                onClick={() => {
                  setTab(item.id);
                  setError("");
                  setSuccess("");
                }}
              >
                <ProfileIcon name={item.icon} size={19} />
                {item.name}
              </button>
            ))}
          </nav>
          <div className="pc-editor__panel"><div key={tab} className="pc-editor-section">
            {tab === "identity" && (
              <div className="pc-identity-editor">
                <form onSubmit={saveProfile}>
                  <h2>Расскажите о себе</h2>
                  <div className="pc-avatar-upload">
                    <div className="pc-avatar-upload__image">
                      {auth.user.avatarUrl ? (
                        <img src={auth.user.avatarUrl} alt="Текущий аватар" />
                      ) : (
                        <span>{auth.user.nickname?.[0]?.toUpperCase()}</span>
                      )}
                    </div>
                    <div>
                      <button
                        className="pc-button"
                        type="button"
                        disabled={avatarBusy}
                        onClick={() => fileRef.current?.click()}
                      >
                        <ProfileIcon name="image" size={17} />
                        {avatarBusy ? "Загружаем…" : "Изменить аватар"}
                      </button>
                      <p className="pc-hint">
                        JPG, PNG, GIF или WebP · до 10 МБ
                      </p>
                    </div>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/gif,image/webp"
                      onChange={upload}
                      hidden
                    />
                  </div>
                  <label className="pc-field">
                    Никнейм
                    <input
                      value={draft.nickname}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, nickname: e.target.value }))
                      }
                      minLength={1}
                      maxLength={30}
                      required
                      placeholder="Как вас называть?"
                    />
                    <small>До 30 символов. Можно использовать пробелы и эмодзи.</small>
                  </label>
                  <label className="pc-field">
                    Короткий статус
                    <textarea
                      rows={2}
                      maxLength={80}
                      value={draft.bio}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, bio: normalizeProfileComment(e.target.value) }))
                      }
                      placeholder="Например, собираю команду на вечер"
                    />
                    <small>
                      {draft.bio.length}/80 · до 4 строк · виден в карточке игрока
                    </small>
                  </label>
                  <label className="pc-field">
                    О себе
                    <textarea
                      rows={5}
                      maxLength={500}
                      value={draft.biography}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, biography: e.target.value }))
                      }
                      placeholder="Во что любите играть? Какой компании будете рады?"
                    />
                    <small>
                      {draft.biography.length}/500 · в полном профиле
                    </small>
                  </label>
                  <div className="pc-savebar">
                    <p>Изменения появятся после сохранения.</p>
                    <button
                      type="submit"
                      className="pc-button pc-button--primary"
                      disabled={busy || avatarBusy || !profile}
                    >
                      {busy ? "Сохраняем…" : "Сохранить профиль"}
                    </button>
                  </div>
                </form>
                <aside className="pc-preview">
                  <span className="pc-preview__label">
                    Предпросмотр карточки
                  </span>
                  <MiniProfilePreview
                    profile={{
                      ...profile,
                      ...auth.user,
                      ...draft,
                      customization: auth.customization,
                      onlineStatus: profile?.onlineStatus || auth.user.onlineStatus || "offline",
                      frameSlug: auth.customization?.frameAll,
                    }}
                  />
                  <p>Так профиль выглядит в компании друзей.</p>
                </aside>
              </div>
            )}
            {tab === "appearance" && <ProfileAppearance profile={profile} />}
            {tab === "achievements" && (
              <section className="pc-section">
                <h2>Ваши достижения</h2>
                <p className="pc-hint">Коллекция пополняется во время игры.</p>
                {profile && <>
                  <ProfileLevelGuide profile={{ ...profile, customization: profile.customization || auth.customization }} />
                  <ProfileAchievements
                    profile={profile}
                    isSelf
                    onUpdate={(updates) =>
                      setProfile((current) => ({ ...current, ...updates }))
                    }
                  />
                </>}
              </section>
            )}
            {tab === "account" && <ProfileAccount profile={profile}/>}
            {error && (
              <div className="pc-error" role="alert">
                {error}
                {!profile && (
                  <button
                    className="pc-button pc-button--quiet"
                    type="button"
                    onClick={() => setLoadVersion((v) => v + 1)}
                  >
                    Повторить загрузку профиля
                  </button>
                )}
              </div>
            )}
            {success && (
              <p className="pc-success" role="status">
                <ProfileIcon name="check" size={17} />
                {success}
              </p>
            )}
          </div></div>
        </div>
      </main>
      <FullProfileModal
        isOpen={full}
        onClose={() => setFull(false)}
        userId={auth.user.id}
        isSelf
        socket={auth.socket}
      />
    </div>
  );
}
