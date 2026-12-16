import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { GameMenuThemeToggle } from "../mascots/GameMenuArtwork";
import AccountMenu from "../profile/AccountMenu";
import AliasIcon from "./AliasIcon";

export default function AliasEntryNavigation({
  user,
  onLogin,
  onRules,
  sound,
  onToggleSound,
  menuTheme,
  inGame,
  motionPaused,
  reducedMotion,
  onToggleMotion,
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const menu = useRef(null);
  const trigger = useRef(null);
  const effectsOff = motionPaused || reducedMotion;

  useEffect(() => {
    if (!open) return;

    function dismissOutside(event) {
      if (!menu.current?.contains(event.target)) setOpen(false);
    }

    function dismissOnEscape(event) {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    }

    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("focusin", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("focusin", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  return (
    <header className="alias-entrance__header">
      <Link className="alias-entrance__brand" to="/" aria-label="PartyChaos — главная">
        <img src="/brand/party-mark.svg" alt="" width="28" height="28" />
        <span>PartyChaos</span>
      </Link>
      <div className="alias-entrance__tools">
        <GameMenuThemeToggle {...menuTheme} />
        {user ? (
          <AccountMenu className="alias-account alias-entrance__account" />
        ) : (
          <button className="alias-entrance__login" type="button" onClick={onLogin} aria-label="Войти в аккаунт">
            Войти
          </button>
        )}
        <div ref={menu} className="alias-entrance__menu">
          <button
            ref={trigger}
            className="alias-entrance__menu-trigger"
            type="button"
            aria-label="Меню"
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen(!open)}
          >
            <AliasIcon name={open ? "close" : "menu"} size={22} />
            <span>Меню</span>
          </button>
          <div className="alias-entrance__menu-panel" id={menuId} hidden={!open}>
            <nav className="alias-entrance__menu-rows" aria-label="Навигация PartyChaos">
              <Link to="/games">
                <AliasIcon name="cards" size={19} />
                <span>Все игры</span>
                <AliasIcon name="arrow" size={17} />
              </Link>
              <button
                type="button"
                onClick={() => {
                  trigger.current?.focus();
                  setOpen(false);
                  onRules();
                }}
              >
                <AliasIcon name="help" size={19} />
                <span>Правила Alias</span>
                <AliasIcon name="arrow" size={17} />
              </button>
            </nav>
            <div className="alias-entrance__menu-rows alias-entrance__menu-settings" role="group" aria-label="Настройки Alias">
              <button type="button" aria-pressed={sound} onClick={onToggleSound}>
                <AliasIcon name={sound ? "sound" : "mute"} size={19} />
                <span>Звук игры</span>
                <small aria-hidden="true">{sound ? "Вкл." : "Выкл."}</small>
              </button>
              <button
                type="button"
                aria-pressed={!effectsOff}
                aria-describedby={reducedMotion || inGame ? `${menuId}-motion` : undefined}
                disabled={reducedMotion}
                onClick={onToggleMotion}
              >
                <AliasIcon name={effectsOff ? "play" : "pause"} size={17} />
                <span>{inGame ? "Движение фона" : "Световые эффекты"}</span>
                <small aria-hidden="true">{effectsOff ? "Выкл." : inGame ? "Авто" : "Вкл."}</small>
              </button>
              {reducedMotion ? (
                <p id={`${menuId}-motion`}>Движение ограничено системной настройкой.</p>
              ) : inGame && !motionPaused ? (
                <p id={`${menuId}-motion`}>Управляет фоном и эффектами карточки. На телефоне фон статичный.</p>
              ) : inGame ? (
                <p id={`${menuId}-motion`}>Фон и карточка статичны.</p>
              ) : null}
            </div>
            <div className="alias-entrance__about">
              <h2>О PartyChaos</h2>
              <p>Онлайн-игры для компании друзей.</p>
              <div>
                <a href="/privacy.html">Конфиденциальность</a>
                <a href="/terms.html">Условия использования</a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
