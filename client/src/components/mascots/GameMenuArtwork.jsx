import { useSyncExternalStore } from "react";
import { useSettings } from "../../context/SettingsContext";
import GameMenuLighting from "./GameMenuLighting";
import "./GameMenuArtwork.css";

const darkPreference = "(prefers-color-scheme: dark)";

const mascots = {
  "truth-or-dare": "Overlord предлагает запечатанный конверт и пульт с молнией",
  alias: "Вега объясняет слово с карточки, пока на столе идёт таймер",
  codenames: "Рифф у кейса с полем из двадцати пяти плиток",
  emotional: "Никси с карточками эмоций",
};

function subscribeToColorScheme(onChange) {
  const media = window.matchMedia(darkPreference);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getSystemTheme() {
  return window.matchMedia(darkPreference).matches ? "night" : "day";
}

export function useGameMenuTheme() {
  const { settings, updateSettings } = useSettings();
  const systemTheme = useSyncExternalStore(subscribeToColorScheme, getSystemTheme);
  const preference = settings.gameMenuTheme;
  return {
    theme: preference === "day" || preference === "night" ? preference : systemTheme,
    setTheme: (theme) => updateSettings({ gameMenuTheme: theme }),
  };
}

export function GameMenuThemeIcon({ day }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {day ? (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
        </>
      ) : (
        <path d="M20.5 15.3A8.7 8.7 0 0 1 8.7 3.5 9 9 0 1 0 20.5 15.3Z" />
      )}
    </svg>
  );
}

export function GameMenuThemeToggle({ theme, setTheme }) {
  return (
    <div className="game-menu-theme" role="group" aria-label="Цветовая тема">
      <button type="button" aria-label="День" title="Дневная тема" aria-pressed={theme === "day"} onClick={() => setTheme("day")}>
        <GameMenuThemeIcon day />
        <span>День</span>
      </button>
      <button type="button" aria-label="Ночь" title="Ночная тема" aria-pressed={theme === "night"} onClick={() => setTheme("night")}>
        <GameMenuThemeIcon />
        <span>Ночь</span>
      </button>
    </div>
  );
}

export default function GameMenuArtwork({ game }) {
  const asset = `/mascots/game-menus/${game}`;
  const image = `${asset}-ivory.webp`;
  return (
    <div className="game-menu-scene" style={{ "--stage-atmosphere-image": `url("${image}")` }}>
      <div className="game-menu-scene__plate">
        <div className="game-menu-scene__image">
          <img src={image} width="1672" height="941" alt={mascots[game]} fetchpriority="high" />
          <GameMenuLighting game={game} image={image} wardrobe={`${asset}-techwear.webp`} />
        </div>
      </div>
    </div>
  );
}
