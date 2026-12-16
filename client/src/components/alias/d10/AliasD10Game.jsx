import { useContext } from "react";
import { AliasHudArt } from "./AliasHudArt";
import { RoninLayoutContext } from "./RoninHardware";
import AliasIcon from "../AliasIcon";
import "./AliasD10Game.css";

export function AliasHudFrame({ phase, status, teamName, headingRef, className = "", variant, onRules, children }) {
  const editor = useContext(RoninLayoutContext);
  const fitted = variant === "lobby" && !editor;
  const nextTurn = fitted && phase === "Следующий ход";
  return (
    <div className={`d10-game ${className}${fitted ? " d006-game--fitted" : ""}`}>
      <div className="d10-game__field">
        <AliasHudArt kind="frame" hasGuide={Boolean(onRules)} fitted={fitted}/>
        <header className="d10-game__sky">
          <h2 ref={headingRef} tabIndex={-1} className="d10-game__phase" data-next-turn={nextTurn || undefined}>
            {nextTurn ? <span title={phase}><span className="d006-turn-full">{phase}</span><abbr className="d006-turn-short" title={phase}>След. ход</abbr></span> : <span>{phase}</span>}
            {status && <><span className="d10-game__phase-dot" aria-hidden="true">·</span><em>{status}</em></>}
          </h2>
          {teamName && <span className="d10-game__team" title={teamName}>{teamName}</span>}
          {onRules && <div className="d006-guide-bay">
            <button type="button" className="d006-guide-button" data-alias-rules-trigger
              aria-label="Правила Alias" title="Правила Alias" onClick={onRules}>
              <AliasIcon className="d006-guide-book" name="guide" size={18}/>
              <AliasIcon className="d006-guide-help" name="help" size={22}/>
              <span>Правила<span className="d006-guide-game"> Alias</span></span>
            </button>
          </div>}
        </header>
        <div className="d006-hud__content">{children}</div>
      </div>
    </div>
  );
}
