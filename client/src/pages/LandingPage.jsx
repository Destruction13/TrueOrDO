import AccountMenu from "../components/profile/AccountMenu";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { SocialHeaderIcons } from "../components/social/SocialIntegration";
import { games } from "../data/games";
import "./LandingPage.css";

function PartyMark() {
  return (
    <img src="/brand/party-mark.svg" alt="" width="40" height="40" />
  );
}

function ArrowIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function LandingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, customization } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const firstGameRef = useRef(null);

  useEffect(() => {
    document.title = "PartyChaos — мини-игры для компании";
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const frame = requestAnimationFrame(() => firstGameRef.current?.focus({ preventScroll: true }));
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
        menuButtonRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  const closeMenu = () => {
    setMenuOpen(false);
    menuButtonRef.current?.focus({ preventScroll: true });
  };

  return (
    <div className="landing-page" data-menu-open={menuOpen}>
      <a className="landing-skip" href="#landing-main">К содержимому</a>

      {menuOpen && (
        <button className="landing-menu-backdrop" type="button" tabIndex={-1} aria-label="Закрыть меню игр" onClick={closeMenu} />
      )}

      <div className="landing-header-shell">
        <header
          className="landing-header"
          data-open={menuOpen}
          onBlur={(event) => {
            if (menuOpen && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
          }}
        >
          <div className="landing-header__row">
            <Link className="landing-brand" to="/" aria-label="PartyChaos — главная" onClick={() => setMenuOpen(false)}>
              <span className="landing-brand__mark"><PartyMark /></span>
              <span className="landing-brand__name">PartyChaos</span>
            </Link>

            <div className="landing-header__right">
              <button
                className="landing-menu-toggle"
                type="button"
                ref={menuButtonRef}
                aria-expanded={menuOpen}
                aria-controls="landing-games-menu"
                onClick={() => {
                  setMenuOpen((open) => !open);
                }}
              >
                Все игры
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>

              <div className="user-header">
                {user ? (
                  <>
                    <SocialHeaderIcons />
                    <AccountMenu />
                  </>
                ) : (
                  <button
                    className="landing-login"
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate("/login", { state: { backgroundLocation: location } });
                    }}
                  >Войти</button>
                )}
              </div>
            </div>
          </div>

          <div className="landing-games-menu" id="landing-games-menu" aria-hidden={!menuOpen} inert={menuOpen ? undefined : ""}>
            <div className="landing-games-menu__clip">
              <nav className="landing-games-menu__content" aria-label="Выбор игры">
                <ul className="landing-game-list">
                  {games.map((game, index) => (
                    <li key={game.id}>
                      {game.available !== false && !game.comingSoon ? (
                        <Link to={game.path} ref={index === 0 ? firstGameRef : undefined} onClick={() => setMenuOpen(false)}>{game.title}</Link>
                      ) : (
                        <span className="landing-game-unavailable">{game.title}<small>Скоро</small></span>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
            </div>
          </div>
        </header>
      </div>

      <main className="landing-hero" id="landing-main" aria-labelledby="landing-title">
        <div className="landing-content">
          <p className="landing-badge">Мини-игры для компании</p>
          <h1 className="landing-title" id="landing-title">
            Нормально посидеть<br />не получится.
          </h1>
          <Link className="landing-cta" to="/games">
            Выбрать игру<ArrowIcon />
          </Link>
        </div>

        <picture className="landing-world">
          <source media="(max-width: 640px)" srcSet="/illustrations/party-table-mobile.webp" />
          <source media="(max-width: 1100px)" srcSet="/illustrations/party-table-wide-small.webp" />
          <img src="/illustrations/party-table-wide.webp" alt="Друзья собрались за столом, чтобы играть вместе" fetchpriority="high" decoding="async" />
        </picture>
      </main>

      <footer className="landing-footer">
        <div className="landing-legal">
          <a href="/privacy.html">Конфиденциальность</a>
          <a href="/terms.html">Условия использования</a>
        </div>
      </footer>
    </div>
  );
}
