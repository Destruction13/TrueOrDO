import { AliasHudFrame } from "./AliasD10Game";
import AliasIcon from "../AliasIcon";
import AliasPartyParameters from "./AliasPartyParameters";
import { difficultyArt, difficultyNames, difficultyDescriptions } from "./AliasDifficultyPicker";
import "./AliasD10RoomScenes.css";
import "../v11/AliasV11Scenes.css";

function RoomSceneFrame({ phase, status, teamName, onRules, className = "", children }) {
  return <div className={`v11-room-panel ${className}`}>
    <div className="v11-room-panel__metal" aria-hidden="true"/>
    <header className="v11-room-panel__bar">
      <h2>{phase}</h2>
      {status && <span className="v11-room-panel__status">{status}</span>}
      {teamName && <span className="v11-room-panel__team">{teamName}</span>}
      {onRules && <button type="button" data-alias-rules-trigger onClick={onRules} aria-label="Правила Alias">
        <AliasIcon name="guide" size={17}/>Правила
      </button>}
    </header>
    <div className="v11-room-panel__content">{children}</div>
  </div>;
}

function Readiness({ label, value, total, action, pressed, disabled, preparing }) {
  return <div className="v11-ready">
    <div className="v11-ready__meter" role="status">
      <span>{preparing ? "Готовность команды" : "Игроки в команде"}</span>
      <strong>{value} / {total}</strong>
      <progress aria-label={preparing ? "Готовность команды" : "Игроки в команде"} max={total} value={Math.min(value, total)} />
    </div>
    {action && <button type="button" className="v11-ready__action" onClick={action} disabled={disabled} aria-pressed={pressed}>
      {label}<AliasIcon name={pressed ? "close" : "arrow"} size={16}/>
    </button>}
  </div>;
}

function SceneTitle({ title, children, headingRef }) {
  return <header className="d10-scene__head">
    <h2 ref={headingRef} tabIndex={-1}>{title}</h2>
    {children && <p>{children}</p>}
  </header>;
}

function SceneButton({ children, primary, ...props }) {
  return <button className={`d10-scene-button${primary ? " d10-scene-button--primary" : ""}`} type="button" {...props}>{children}</button>;
}

export function LobbyScene({
  room, players, hasTeams, myTeam, myOnlineCount, activeTeam, activeMembers, explainer, activeMe, isExplainer, me, isHost,
  readyCount, allReady, disabled, pending, headingRef, onReady, onStart, onChoose, onDifficulty, onSaveSettings, onRules,
  layoutPreview = false,
}) {
  const { difficulty } = room.settings;
  const level = difficultyNames[difficulty] || difficultyNames.normal;
  const chooseLabel = isHost ? "Выбрать сложность" : "Посмотреть сложности";
  const needsTeam = !myTeam;
  const isPreparing = Boolean(activeTeam && activeMembers.length >= 2);
  const waitingForPartner = Boolean(activeTeam && !isPreparing);
  const activeLabel = activeMe ? "Ваш ход" : activeTeam ? "Ожидание" : "";
  const canConfirm = Boolean(activeMe && activeMembers.some(player => player.id === me?.id));
  const canStart = canConfirm && isExplainer && allReady;
  let signalAction;
  let signalLabel;
  if (canStart) {
    signalAction = onStart;
    signalLabel = pending === "start" ? "Начинаем…" : "Начать ход";
  } else if (canConfirm) {
    signalAction = onReady;
    signalLabel = me.isReady ? "Отменить готовность" : "Я готов";
  }
  let guidance = myTeam ? "Пригласите напарника в свою команду." : "Для хода нужны двое в одной команде.";
  if (waitingForPartner) {
    guidance = `Ждём второго игрока команды «${activeTeam.name}».`;
  } else if (isPreparing) {
    if (!canConfirm) guidance = `Ход команды «${activeTeam.name}».`;
    else if (allReady) guidance = isExplainer ? "Запустите таймер, чтобы открыть слово." : "Таймер запускает объясняющий.";
    else guidance = me.isReady ? "Ждём готовности напарников." : "Отметьте готовность перед ходом.";
  }

  const plate = activeTeam?.name || myTeam?.name || (isHost ? "Ведущий" : "Участник");
  const Frame = layoutPreview ? AliasHudFrame : RoomSceneFrame;
  const participants = (players || []).filter(player => !player.isSpectator && player.connectionStatus !== "left");
  const online = participants.filter(player => player.connectionStatus === "online").length;
  return <Frame phase={room.gameStartedAt ? "Следующий ход" : "Лобби"} status={activeLabel} teamName={plate}
    className="d006-game--lobby" variant="lobby" onRules={onRules}>
    <section className="d10-scene d10-scene--lobby" aria-label="Подготовка к ходу">
      <div className="d006-lobby-hero" data-ready={isPreparing}>
        <img key={difficulty} {...difficultyArt(difficulty, "hero")} className="d006-lobby-art" alt="" />
        <div className="d006-lobby-body d10-scene__team-info">
          {!isPreparing && <span className="d006-lobby-label">Сложность слов</span>}
          <h2 ref={headingRef} tabIndex={-1} aria-label={isPreparing ? undefined : level}>
            {isPreparing ? (allReady ? "Команда готова" : "Перед ходом") : (
              <button type="button" className="d006-level-select" aria-label={chooseLabel}
                aria-description={level} aria-haspopup="dialog" title={chooseLabel} onClick={onDifficulty}>
                {level}<AliasIcon name={isHost ? "edit" : "chevron"} size={18} />
              </button>
            )}
          </h2>
          {!isPreparing && <p className="d006-lobby-synopsis">{difficultyDescriptions[difficulty]}</p>}
          {isPreparing && <p>Объясняет <strong>{explainer?.name || "участник команды"}</strong></p>}
          {!layoutPreview && <Readiness preparing={isPreparing}
            value={isPreparing ? readyCount : waitingForPartner ? activeMembers.length : myOnlineCount}
            total={isPreparing ? activeMembers.length : 2}
            action={signalAction} label={signalLabel} disabled={disabled}
            pressed={canConfirm && !canStart ? Boolean(me.isReady) : undefined} />}
        </div>
      </div>
      <AliasPartyParameters settings={room.settings} isHost={isHost} showDifficulty={isPreparing}
        disabled={disabled} onDifficulty={onDifficulty} onSave={onSaveSettings} />
      <div className="d006-lobby-next">
        <div className="d006-lobby-guidance">
          {needsTeam && <SceneButton onClick={onChoose}>{hasTeams ? "Выбрать команду" : "Добавить первую команду"}</SceneButton>}
          <p>{guidance}</p>
        </div>
        {!layoutPreview && <div className="v11-room-presence" role="status">
          <AliasIcon name="people" size={18}/><span>В комнате</span>
          <strong>{online === participants.length ? online : `${online} из ${participants.length}`} онлайн</strong>
        </div>}
      </div>
    </section>
  </Frame>;
}

export function ReviewScene({ team, history, points, guessed, skipPenalty, remaining, pending, disabled, canReview, headingRef, onUpdate, onConfirm }) {
  const skipped = history.filter((item) => !item.correct && !item.unanswered).length;
  return <RoomSceneFrame phase="Итоги хода" teamName={team?.name}><section className="d10-scene d10-scene--review" aria-label="Проверка слов">
    <SceneTitle title="Проверка слов" headingRef={headingRef}>
      Ход команды «{team?.name}» завершён. {canReview ? "Исправьте спорные ответы и подтвердите счёт." : "Ведущий и игроки команд проверяют ответы."}
    </SceneTitle>
    <div className="d10-review__total">
      <div><strong>{points > 0 ? "+" : ""}{points}</strong><span>за ход</span></div>
      <dl><div><dt>Угадано</dt><dd>{guessed}</dd></div><div><dt>Пропущено</dt><dd>{skipped}</dd></div></dl>
    </div>
    {history.length > 0
      ? <ul className="d10-review__words" aria-label="Слова прошедшего хода" data-editable={canReview}>
          {history.map((item, index) => {
            const value = item.points ?? (item.correct ? 1 : item.unanswered ? 0 : skipPenalty);
            return <li key={`${index}-${item.word}`}>
              <AliasIcon name={item.correct ? "check" : item.unanswered ? "clock" : "skip"} size={19} />
              <div><strong>{item.word}</strong><small>{item.correct ? "Угадано" : item.unanswered ? "Не успели · без штрафа" : "Пропуск"}</small></div>
              <b>{value > 0 ? "+" : ""}{value}</b>
              {canReview && <button type="button" disabled={disabled} onClick={() => onUpdate(index, !item.correct)}
                aria-label={`${item.correct ? "Не засчитывать" : "Засчитать"} слово «${item.word}»`} title={item.correct ? "Не засчитывать" : "Засчитать"}>
                <AliasIcon name={item.correct ? "close" : "plus"} size={18} />
              </button>}
            </li>;
          })}
        </ul>
      : <p>В этом ходу не было ответов. Можно переходить дальше.</p>}
    <footer className="d10-scene__toolbar">
      {canReview && <SceneButton primary disabled={disabled} onClick={onConfirm}>{pending === "report" ? "Сохраняем…" : "Подтвердить результат"}<AliasIcon name="arrow" size={17} /></SceneButton>}
      {remaining != null && <span role="timer" aria-live="off">Автоподтверждение через {remaining} сек</span>}
    </footer>
  </section></RoomSceneFrame>;
}

export function FinishScene({ teams, winners, isHost, disabled, headingRef, onReplay }) {
  const winnerNames = teams.filter((team) => winners.includes(team.id)).map((team) => team.name).join(" и ");
  const highest = teams[0]?.score;
  return <RoomSceneFrame phase="Итоги партии"><section className="d10-scene d10-scene--finish" aria-label="Итоги игры">
    <SceneTitle title={winners.length > 1 ? "Разделили победу" : "Победа команды"} headingRef={headingRef} />
    <div className="d10-finish__winner"><AliasIcon name="trophy" size={48} /><strong>{winnerNames}</strong></div>
    <p>{winners.length > 1 ? "Команды закончили круг с одинаковым лучшим счётом." : "Все команды доиграли круг. Победил лучший результат."}</p>
    <ol className="d10-finish__scores" aria-label="Итоговые места">{teams.map((team) => (
      <li key={team.id} data-winner={winners.includes(team.id)}>
        <span>{teams.findIndex((other) => other.score === team.score) + 1}</span><strong>{team.name}</strong>
        <b>{team.score} <small>очк.</small></b>{team.score === highest && <AliasIcon name="trophy" size={16} />}
      </li>
    ))}</ol>
    <div className="d10-scene__toolbar">
      {isHost ? <SceneButton primary disabled={disabled} onClick={onReplay}><AliasIcon name="reset" size={17} />Сыграть ещё</SceneButton>
        : <span>Ведущий может начать новую игру с теми же командами.</span>}
    </div>
  </section></RoomSceneFrame>;
}
