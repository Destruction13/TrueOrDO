import { useLayoutEffect, useRef } from "react";


function FittedWord({ word }) {
  const boxRef = useRef(null);
  const labelRef = useRef(null);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const label = labelRef.current;
    let active = true;
    function fit() {
      if (!active || !box.clientWidth) return;
      label.style.removeProperty("font-size");
      delete label.dataset.wrap;
      const natural = label.getBoundingClientRect().width;
      if (natural <= box.clientWidth) return;
      const base = parseFloat(getComputedStyle(label).fontSize);
      const single = Math.floor(base * box.clientWidth / natural);
      if (single >= 24) {
        label.style.fontSize = single + "px";
        return;
      }
      label.dataset.wrap = "";
      const prompt = box.parentElement;
      const labels = [...prompt.children].filter(node => node !== box);
      const margins = getComputedStyle(label);
      const availableHeight = prompt.clientHeight - labels.reduce((sum, node) =>
        sum + node.getBoundingClientRect().height, 0) -
        parseFloat(margins.marginTop) - parseFloat(margins.marginBottom);
      let size = Math.min(base, Math.max(24, Math.floor(single * 1.8)));
      label.style.fontSize = size + "px";
      while (size > 16 && label.getBoundingClientRect().height > availableHeight) {
        label.style.fontSize = --size + "px";
      }

    }
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    document.fonts?.ready.then(fit);
    fit();
    return () => { active = false; observer.disconnect(); };
  }, [word]);
  return <div ref={boxRef} className="word-measure v11-round__word-box"><h1 id="word" lang="ru" ref={labelRef}
    className={`d10-game__word v11-round__word${word.length > 12 ? " long" : ""}`}>{word}</h1></div>;
}

function TurnClock({ remaining, duration, paused }) {
  const known = Number.isFinite(remaining);
  const seconds = known ? Math.max(0, Math.ceil(remaining)) : null;
  const elapsed = known && Number.isFinite(duration) && duration > 0
    ? Math.max(0, Math.min(duration, duration - remaining)) : null;
  const digits = (value) => String(value).padStart(2, "0");
  return <div className="timer v11-round__clock" data-urgent={known && seconds <= 10 && !paused}>
    <div><time role="timer" aria-live="off" aria-label={known ? `Осталось ${seconds} секунд` : "Ожидаем время хода"} className="v11-round__timer">{known ? `${digits(Math.floor(seconds / 60))}:${digits(seconds % 60)}` : "—:—"}</time>
      {elapsed != null && <progress className="v11-round__progress" value={elapsed} max={duration} aria-label="Прошедшее время хода"
        aria-valuetext={`${Math.floor(elapsed)} из ${duration} секунд`}/>}
    </div>
  </div>;
}

function AnswerButton({ correct, penalty, disabled, onClick }) {
  const label = correct ? "Угадано" : "Пропустить";
  const delta = correct ? "+1" : penalty === -1 ? "−1" : "0";
  const deltaId = correct ? "v11-correct-delta" : "v11-skip-delta";
  return <button type="button" id={correct ? "guess" : "skip"} className={`v11-round__action v11-round__action--${correct ? "correct" : "skip"}`}
    aria-label={label} aria-describedby={deltaId} aria-keyshortcuts={correct ? "ArrowLeft" : "ArrowRight"} disabled={disabled}
    title={`${label} (${correct ? "←" : "→"}) · ${delta}`}
    onClick={event => { if (event.detail < 2) onClick(); }}>
    <span className="v11-round__action-text">{label} <small id={deltaId}>{delta}</small></span>
  </button>;
}

export default function AliasV11Round({
  teamName, explainerName, isExplainer, activeMe, isHost, isPaused,
  timerRemaining, turnSeconds, currentWord, disabled, skipPenalty, guessed, skipped,
  roundNumber, headingRef, onSkip, onCorrect, onResume,
}) {
  const visibleWord = isExplainer && !isPaused && currentWord;
  const actionsDisabled = disabled || isPaused || !currentWord || timerRemaining === 0;
  let prompt = "Объясните слово";
  let message = "Загрузка слова…";
  let hint = "Не называйте однокоренные слова.";
  if (isPaused) {
    prompt = "Пауза";
    message = "Ход приостановлен";
    hint = isHost ? "Продолжите, когда все будут готовы." : "Ведущий продолжит игру, когда все будут готовы.";
  } else if (!isExplainer) {
    prompt = `Объясняет ${explainerName || "игрок команды"}`;
    message = activeMe ? "Слушайте и угадывайте!" : "Ход другой команды";
    hint = activeMe ? "Называйте варианты вслух." : "Следите за временем и счётом.";
  }
  return <>
    <section className="wordpanel v11-round__panel v11-round__shell" aria-labelledby="v11-round-title">
      <img className="crest v11-round__crest" src="/alias-v11/round/blade-crest.webp" alt="" />
      <h2 id="v11-round-title" tabIndex={-1} ref={headingRef} className="round v11-round__roundplate" title={teamName}>
        Раунд {roundNumber ?? "—"} · Ход: <em>{teamName || "команды"}</em>
      </h2>
      <TurnClock remaining={timerRemaining} duration={turnSeconds} paused={isPaused} />
      <div className="prompt" aria-live="polite" aria-atomic="true">
        <span className="instruction">{prompt}</span>
        {visibleWord ? <FittedWord word={currentWord} /> : <h1 className="d10-game__message v11-round__message round-message">{message}</h1>}
        <span className="hint">{hint}</span>
      </div>
    </section>
    {isPaused && isHost
      ? <div className="actions round-resume">
          <button type="button" className="v11-round__action v11-round__action--correct" disabled={disabled} onClick={onResume}>
            <span className="v11-round__action-text">Продолжить</span>
          </button>
        </div>
      : isExplainer && <div className="actions v11-round__actions">
          <AnswerButton correct onClick={onCorrect} disabled={actionsDisabled} />
          <AnswerButton penalty={skipPenalty} onClick={onSkip} disabled={actionsDisabled} />
        </div>}
    <div className="stats v11-round__stats" aria-label="Статистика текущего хода">
      <span>Угадано <b>{guessed}</b></span><i aria-hidden="true">·</i><span>Пропущено <b>{skipped}</b></span>
    </div>
  </>;
}
