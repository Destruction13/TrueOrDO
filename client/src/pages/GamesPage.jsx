import AccountMenu from "../components/profile/AccountMenu";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { SocialHeaderIcons } from "../components/social/SocialIntegration";
import { games } from "../data/games";
import "./GamesPage.css";

function Icon({ name, ...props }) {
  const paths = {
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
    back: <path d="m10 5-7 7 7 7M3 12h18" />,
    chevron: <path d="m6 9 6 6 6-6" />,
  };
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name]}</svg>;
}

function GameCard({ game }) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const available = game.available !== false && !game.comingSoon;
  const titleId = `catalog-title-${game.id}`;
  return (
    <article className={`catalog-game catalog-game--${game.id}`} aria-labelledby={titleId}>
      {available ? (
        <Link className="catalog-game__cover" to={game.path} tabIndex={-1} aria-hidden="true"><span className="catalog-game__art" /></Link>
      ) : <div className="catalog-game__cover" aria-hidden="true"><span className="catalog-game__art" /></div>}
      <div className="catalog-game__body">
        <h2 id={titleId}>{game.title}</h2>
        <p className="catalog-game__kind">{game.category || "Для компании"}</p>
        <p className="catalog-game__description">{game.description}</p>
        <div className="catalog-game__actions">
          {available ? <Link className="catalog-game__play" to={game.path} aria-label={`Играть: ${game.title}`}>Играть<Icon name="arrow" /></Link> : <span className="catalog-game__soon">Скоро</span>}
          {game.rules && <button className="catalog-game__rules-toggle" type="button" aria-expanded={rulesOpen} aria-controls={`catalog-rules-${game.id}`} onClick={() => setRulesOpen((open) => !open)}>Как играть<Icon name="chevron" width="15" height="15" /></button>}
        </div>
      </div>
      {game.rules && <div className="catalog-game__rules" id={`catalog-rules-${game.id}`} hidden={!rulesOpen}><p>{game.rules}</p></div>}
    </article>
  );
}

export default function GamesPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, customization } = useAuth();

  useEffect(() => { document.title = "Игры — PartyChaos"; }, []);

  return (
    <div className="games-page">
      <a className="games-skip" href="#games-main">К играм</a>
      <header className="games-nav">
        <Link className="games-brand" to="/" aria-label="PartyChaos — главная"><img src="/brand/party-mark.svg" alt="" width="38" height="38" /><span>PartyChaos</span></Link>
        <div className="games-nav__right">
          <Link className="games-home" to="/" aria-label="На главную"><Icon name="back" width="16" height="16" /><span>На главную</span></Link>
          <div className="user-header">
            {user ? <>
              <SocialHeaderIcons />
              <AccountMenu />
            </> : <button className="games-login" type="button" onClick={() => navigate("/login", { state: { backgroundLocation: location } })}>Войти</button>}
          </div>
        </div>
      </header>

      <main className="games-main" id="games-main" aria-labelledby="games-title" tabIndex={-1}>
        <div className="games-intro">
          <h1 id="games-title">Во что играем?</h1>
        </div>
        <div className="games-grid">{games.map((game) => <GameCard key={game.id} game={game} />)}</div>
      </main>
      <footer className="games-footer"><div><a href="/privacy.html">Конфиденциальность</a><a href="/terms.html">Условия использования</a></div></footer>
    </div>
  );
}
