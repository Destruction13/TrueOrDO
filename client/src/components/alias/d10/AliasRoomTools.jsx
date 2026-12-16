import { Link } from "react-router-dom";
import AliasIcon from "../AliasIcon";

export default function AliasRoomTools({ navigation, inRoom = false, onReset, resetDisabled, onRules }) {
  const { sound, onToggleSound, motionPaused, reducedMotion, onToggleMotion } = navigation;
  return (
    <nav className="alias-room-tools" aria-label="Управление интерфейсом">
      {!inRoom && <Link to="/games"><AliasIcon name="back" size={16} />К играм</Link>}
      {onRules && <button type="button" onClick={onRules} data-alias-rules-trigger><AliasIcon name="guide" size={16} />Правила Alias</button>}
      <button type="button" aria-label="Звук игры" aria-pressed={sound} onClick={onToggleSound} title={sound ? "Выключить звук" : "Включить звук"}>
        <AliasIcon name={sound ? "sound" : "mute"} size={16} /><span>Звук</span>
      </button>
      <button type="button" aria-label="Анимация интерфейса" aria-pressed={!motionPaused && !reducedMotion}
        disabled={reducedMotion} onClick={onToggleMotion}
        title={reducedMotion ? "Движение ограничено системной настройкой" : motionPaused ? "Включить анимацию" : "Выключить анимацию"}>
        <i className="alias-motion-glyph" aria-hidden="true" />Анимация
      </button>
      {onReset && <button type="button" className="d006-parameters-reset" disabled={resetDisabled} onClick={onReset}>
        <AliasIcon name="reset" size={16} />Сбросить игру
      </button>}
    </nav>
  );
}
