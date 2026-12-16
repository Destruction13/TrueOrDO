import { Children, useId, useRef, useState } from "react";
import GameMenuArtwork, { GameMenuThemeToggle, useGameMenuTheme } from "./GameMenuArtwork";
import "./IllustratedGameMenu.css";

const tabs = ["Создать комнату", "Войти по коду"];

export default function IllustratedGameMenu({
  game, title, description, onBackToGames, actions, children, connected, error,
}) {
  const theme = useGameMenuTheme();
  const id = useId();
  const [activeTab, setActiveTab] = useState(0);
  const tabButtons = useRef([]);
  const forms = Children.toArray(children);

  function handleTabKey(event) {
    const destinations = { ArrowLeft: 1 - activeTab, ArrowRight: 1 - activeTab, Home: 0, End: 1 };
    const next = destinations[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActiveTab(next);
    tabButtons.current[next]?.focus();
  }

  return (
    <main className="illustrated-game-menu" data-game={game} data-game-menu-theme={theme.theme}>
      <GameMenuArtwork game={game} />
      <div className="illustrated-game-menu__inner">
        <header className="illustrated-game-menu__nav">
          <button className="back-to-games-link" onClick={onBackToGames} type="button">
            ← Все игры
          </button>
          {actions}
          <GameMenuThemeToggle {...theme} />
        </header>
        <div className="illustrated-game-menu__body game-menu-layout">
          <section className="illustrated-game-menu__intro game-menu-console" aria-labelledby={`${id}-title`}>
            <h1 id={`${id}-title`}>{title}</h1>
            <p>{description}</p>
            <div className="game-menu-tabs" role="tablist" aria-label="Способ входа в игру">
              {tabs.map((label, index) => (
                <button
                  key={label}
                  ref={(node) => { tabButtons.current[index] = node; }}
                  type="button"
                  role="tab"
                  id={`${id}-tab-${index}`}
                  aria-controls={`${id}-panel-${index}`}
                  aria-selected={activeTab === index}
                  tabIndex={activeTab === index ? 0 : -1}
                  onClick={() => setActiveTab(index)}
                  onKeyDown={handleTabKey}
                >
                  {label}
                </button>
              ))}
            </div>
            {forms.map((form, index) => (
              <div
                key={form.key}
                role="tabpanel"
                id={`${id}-panel-${index}`}
                aria-labelledby={`${id}-tab-${index}`}
                hidden={activeTab !== index}
              >
                {form}
              </div>
            ))}
            <div className="status-bar" role="status">
              <span>{connected ? "Сервер на связи" : "Нет соединения с сервером"}</span>
              {error && <span className="error">{error}</span>}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
