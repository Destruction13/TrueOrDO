import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import AvatarFrame from "../ui/AvatarFrame";
import StyledNickname from "../ui/StyledNickname";
import AliasIcon from "./AliasIcon";
import AliasEntryMetal from "./v11/AliasEntryMetal";
import "./d10/AliasD10Entry.css";
import "./v11/AliasV11Scenes.css";
import "./v11/AliasEntryStage.css";

const roomCodePattern = /^[A-Z0-9]{6}$/;

export default function AliasJoinScreen({
  connected,
  error,
  onCreate,
  onJoin,
  onRules,
  user,
  customization,
  onClearError,
  initialCode,
  invitedTeamId,
  connectionFailed,
  onReconnect,
}) {
  const id = useId();
  const [mode, setMode] = useState(initialCode ? "join" : null);
  const [name, setName] = useState("");
  const [code, setCode] = useState(() => initialCode?.toUpperCase() ?? "");
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState("");
  const [invalidField, setInvalidField] = useState(null);
  const stage = useRef(null);
  const createAction = useRef(null);
  const joinAction = useRef(null);
  const nameInput = useRef(null);
  const codeInput = useRef(null);
  const submitButton = useRef(null);
  const nextFocus = useRef(null);
  const submitting = useRef(false);
  const isJoining = mode === "join";
  const teamInvitation = isJoining && code === initialCode && invitedTeamId;
  const activeError = localError || error;
  const errorId = `${id}-error`;
  const codeHintId = `${id}-code-hint`;

  useEffect(() => {
    if (mode) return;
    const page = stage.current.closest(".alias-page");
    if (!page) return;
    const pointer = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    function moveRoom(event) {
      if (event.pointerType !== "mouse" || !pointer.matches || page.dataset.aliasEffects !== "enabled") return;
      const x = (0.5 - event.clientX / window.innerWidth) * 10;
      const y = (0.5 - event.clientY / window.innerHeight) * 6;
      page.style.setProperty("--entry-room-offset", `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`);
    }
    function centerRoom() {
      page.style.removeProperty("--entry-room-offset");
    }
    page.addEventListener("pointermove", moveRoom, { passive: true });
    page.addEventListener("pointerleave", centerRoom);
    return () => {
      page.removeEventListener("pointermove", moveRoom);
      page.removeEventListener("pointerleave", centerRoom);
      centerRoom();
    };
  }, [mode]);

  useLayoutEffect(() => {
    const target = nextFocus.current;
    nextFocus.current = null;
    if (target) (target.current ?? submitButton.current)?.focus();
  }, [mode]);

  function clearError() {
    setLocalError("");
    setInvalidField(null);
    onClearError?.();
  }

  function openForm(nextMode) {
    nextFocus.current = nextMode === "join" ? codeInput : nameInput;
    clearError();
    setMode(nextMode);
  }

  function closeForm() {
    if (submitting.current) return;
    nextFocus.current = isJoining ? joinAction : createAction;
    clearError();
    setMode(null);
  }

  function showFieldError(field, message, ref) {
    setInvalidField(field);
    setLocalError(message);
    ref.current?.focus();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!connected || submitting.current) return;

    clearError();
    const playerName = user?.nickname || name.trim();
    if (isJoining && !roomCodePattern.test(code)) {
      showFieldError("code", "Введите 6 букв или цифр из приглашения.", codeInput);
      return;
    }
    if (!playerName) {
      showFieldError("name", "Введите имя, чтобы друзья могли вас узнать.", nameInput);
      return;
    }

    submitting.current = true;
    setLoading(true);
    try {
      const frame = customization?.frameAll;
      if (isJoining) {
        const result = await onJoin(playerName, code, user?.avatarUrl, frame, teamInvitation || undefined);
        if (result?.errorCode === "ROOM_NOT_FOUND") {
          showFieldError("code", result.error || "Комната не найдена. Проверьте код приглашения.", codeInput);
        }
      } else {
        await onCreate(playerName, user?.avatarUrl, frame);
      }
    } catch {
      setLocalError("Не удалось связаться с сервером. Попробуйте ещё раз.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <main ref={stage} className="d10-entry" data-mode={mode || "choose"} id="alias-main" tabIndex={-1} aria-labelledby={`${id}-title`}>
      {!mode && <div className="v11-entry-portrait" aria-hidden="true">
        <img className="v11-entry-ronin" src="/alias-v11/entry-ronin.webp"
          width="1024" height="1536" alt="" draggable="false" />
      </div>}
      <div className="d10-entry__intro">
        <div className="v11-entry-panel">
          {mode ? <div className="v11-entry-panel__art" aria-hidden="true" /> : <AliasEntryMetal />}
          <button className="v11-entry-panel__rules" type="button" data-alias-rules-trigger onClick={onRules}>
            <AliasIcon name="guide" size={16} />Правила Alias
          </button>
          <div className="d10-entry__title">
            <h1 id={`${id}-title`}>ALIAS</h1>
            <p>Объясняйте слова своей команде на время.</p>
          </div>
        </div>
      </div>
      <div className="d10-entry__content">
        {mode ? (
          <form
            className="d10-entry__form"
            aria-labelledby={`${id}-form-title`}
            aria-busy={loading}
            noValidate
            onSubmit={handleSubmit}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                closeForm();
              }
            }}
          >
            <div className="d10-entry__form-head">
              <h2 id={`${id}-form-title`}>{isJoining ? "Вход по коду" : "Новая комната"}</h2>
              <button className="d10-entry__back" type="button" disabled={loading} onClick={closeForm}>
                <AliasIcon name="back" size={16} />
                Назад
              </button>
            </div>
            {initialCode && isJoining && code === initialCode.toUpperCase() && (
              <p className="d10-entry__invite">{teamInvitation ? "Вас пригласили в команду" : "Вас пригласили в комнату"}</p>
            )}
            {isJoining && (
              <label className="d10-entry__field">
                <span id={`${id}-code-label`}>Код комнаты</span>
                <input
                  ref={codeInput}
                  className="d10-entry__code"
                  name="roomCode"
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6));
                    clearError();
                  }}
                  placeholder="ABC123"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  minLength={6}
                  maxLength={6}
                  pattern="[A-Z0-9]{6}"
                  required
                  readOnly={loading}
                  aria-labelledby={`${id}-code-label`}
                  aria-invalid={invalidField === "code" || undefined}
                  aria-describedby={invalidField === "code" ? `${codeHintId} ${errorId}` : codeHintId}
                />
                <small id={codeHintId}>6 букв и цифр из приглашения</small>
              </label>
            )}
            {user?.nickname ? (
              <div className="d10-entry__identity">
                <span>Вы играете как</span>
                <div>
                  <AvatarFrame size="xs" frameSlug={customization?.frameAll}>
                    {user.avatarUrl ? (
                      <img src={user.avatarUrl} alt="" />
                    ) : (
                      <span className="d10-entry__avatar">{user.nickname[0]?.toUpperCase()}</span>
                    )}
                  </AvatarFrame>
                  <StyledNickname name={user.nickname} customization={customization} />
                </div>
              </div>
            ) : (
              <label className="d10-entry__field">
                <span>Ваше имя</span>
                <input
                  ref={nameInput}
                  name="playerName"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    clearError();
                  }}
                  placeholder="Как вас называть?"
                  autoComplete="nickname"
                  maxLength={30}
                  required
                  readOnly={loading}
                  aria-invalid={invalidField === "name" || undefined}
                  aria-describedby={invalidField === "name" ? errorId : undefined}
                />
              </label>
            )}
            {activeError && <p id={errorId} className="d10-entry__error" role="alert">{activeError}</p>}
            <button
              ref={submitButton}
              className="d10-entry__action d10-entry__action--submit"
              type="submit"
              disabled={!connected || loading}
            >
              <span>{loading ? "Подключаемся…" : teamInvitation ? "Принять приглашение" : isJoining ? "Войти в комнату" : "Открыть комнату"}</span>
            </button>
          </form>
        ) : (
          <>
            <div className="d10-entry__actions">
              <button ref={createAction} className="d10-entry__action" type="button" onClick={() => openForm("create")}>
                Создать комнату
              </button>
              <button ref={joinAction} className="d10-entry__action d10-entry__action--secondary"
                type="button" onClick={() => openForm("join")}>
                Войти по коду
              </button>
            </div>
            {activeError && <p className="d10-entry__error" role="alert">{activeError}</p>}
          </>
        )}
        <div className="d10-entry__connection" role="status">
          {loading && "Подключаемся к комнате…"}
          {!loading && !connected && (
            connectionFailed ? "Сервер недоступен. Проверьте соединение." : "Подключаемся к серверу…"
          )}
        </div>
        {!connected && (
          <button className="d10-entry__back d10-entry__retry" type="button" onClick={onReconnect}>
            <AliasIcon name="reset" size={16} />
            Повторить
          </button>
        )}
      </div>
    </main>
  );
}
