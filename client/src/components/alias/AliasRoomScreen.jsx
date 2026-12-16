import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import AliasIcon from "./AliasIcon";
import AliasDialog from "./AliasDialog";
import AliasDifficultyDialog from "./d10/AliasDifficultyDialog";
import "./v11/AliasRoundSurface.css";
import "./v11/roundEffects.css";
import { mountAliasRoundEffects } from "./v11/roundEffects";
import AliasV11Round from "./v11/AliasV11Round";
import AliasD10Roster from "./d10/AliasD10Roster";
import AliasD10Header from "./d10/AliasD10Header";
import EmailVerifyBanner from "../auth/EmailVerifyBanner";
import "./d10/AliasD10.css";
import { LobbyScene, ReviewScene, FinishScene } from "./d10/AliasD10RoomScenes";
import "./AliasRoomScreen.css";

const CyberRunner = lazy(() => import("./CyberRunner"));
export default function AliasRoomScreen({
  trainingOpen,
  connected,
  error,
  meId,
  aliasState,
  invitedTeamId,
  navigationProps,
  timerRemaining,
  currentWord,
  isPaused,
  gameFinishedData,
  roundHistory = [],
  reviewTimeRemaining,
  actions,
  cyberLeaderboard = [],
  socket,
  onReconnect,
}) {
  const { room, teams, players } = aliasState;
  const [difficultyOpen, setDifficultyOpen] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [shuffleStatus, setShuffleStatus] = useState("");
  const [pending, setPending] = useState("");
  const [localError, setLocalError] = useState("");
  const [copyFeedback, setCopyFeedback] = useState(null);
  const [runnerOpen, setRunnerOpen] = useState(false);
  const surfaceRef = useRef(null);
  const busy = useRef(false);
  const headingRef = useRef(null);
  const teamsRef = useRef(null);
  const copyTimer = useRef(null);
  const copyRequest = useRef(0);
  const me = players.find((p) => p.id === meId);
  const isHost = room.hostId === meId;
  const playing = room.status === "playing",
    reviewing = room.status === "reviewing",
    finished = room.status === "finished",
    lobby = room.status === "lobby";
  const isExplainer = room.currentExplainerId === meId;
  useEffect(() => {
    if (!playing || !surfaceRef.current) return undefined;
    return mountAliasRoundEffects(surfaceRef.current);
  }, [playing, isExplainer, isHost, isPaused]);
  const myTeam = teams.find((t) => t.id === me?.teamId);
  const membersByTeam = new Map();
  const unassigned = [];
  for (const player of players) {
    if (!player.teamId) {
      unassigned.push(player);
      continue;
    }
    if (!membersByTeam.has(player.teamId)) membersByTeam.set(player.teamId, []);
    membersByTeam.get(player.teamId).push(player);
  }
  const eligiblePlayers = (teamId) =>
    (membersByTeam.get(teamId) ?? []).filter(
      (p) => p.connectionStatus === "online" && !p.isSpectator,
    );
  const activeTeam =
    teams.find((t) => t.id === room.currentTeamId) ||
    teams.find((team) => eligiblePlayers(team.id).length >= 2);
  const activeMembers = activeTeam ? eligiblePlayers(activeTeam.id) : [];
  const explainer =
    players.find((p) => p.id === room.currentExplainerId) ||
    [...activeMembers].sort((a, b) => a.explainOrder - b.explainOrder)[0];
  const readyCount = activeMembers.filter((p) => p.isReady).length;
  const allReady =
    activeMembers.length >= 2 && readyCount === activeMembers.length;
  const activeMe = Boolean(myTeam && myTeam.id === activeTeam?.id && !me?.isSpectator);
  const points = roundHistory.reduce(
    (sum, item) =>
      sum +
      (item.points ??
        (item.correct ? 1 : item.unanswered ? 0 : room.settings.skipPenalty)),
    0,
  );
  const guessed = roundHistory.filter((item) => item.correct).length;
  const skipped = roundHistory.filter((item) => !item.correct && !item.unanswered).length;
  const ranked = [...(gameFinishedData?.finalScores || teams)].sort(
    (a, b) => b.score - a.score || (a.turnOrder || 0) - (b.turnOrder || 0),
  );
  const winners =
    gameFinishedData?.winnerIds ||
    ranked.filter((t) => t.score === ranked[0]?.score).map((t) => t.id);
  const disabled = !connected || Boolean(pending);
  const canReview = isHost || Boolean(myTeam && !me?.isSpectator && me?.connectionStatus === "online");
  useEffect(() => {
    if ((confirm === "skip" && (!playing || !isHost)) ||
        (confirm === "shuffle" && (!lobby || !isHost || room.gameStartedAt)) ||
        (confirm === "reset" && !isHost) ||
        (confirm === "start" && (!lobby || !allReady || !isExplainer))) setConfirm(null);
  }, [lobby, confirm, playing, isHost, room.gameStartedAt, allReady, isExplainer]);
  const operate = useCallback(async (name, fn) => {
    if (busy.current) return { ok: false };
    busy.current = true;
    setPending(name);
    setLocalError("");
    try {
      const result = await fn();
      if (result?.ok === false)
        setLocalError(
          result.error || "Не удалось выполнить действие. Попробуйте ещё раз.",
        );
      return result;
    } catch {
      setLocalError("Не удалось выполнить действие. Попробуйте ещё раз.");
      return { ok: false };
    } finally {
      busy.current = false;
      setPending("");
    }
  }, []);
  const previousPhase = useRef(room.status);
  useEffect(() => {
    if (previousPhase.current !== room.status && !document.querySelector("dialog[open]")) {
      headingRef.current?.focus({ preventScroll: true });
    }
    previousPhase.current = room.status;
    if (room.status !== "playing" || activeMe || isPaused) setRunnerOpen(false);
  }, [room.status, activeMe, isPaused]);
  useEffect(() => () => {
    copyRequest.current += 1;
    clearTimeout(copyTimer.current);
  }, []);
  useEffect(() => {
    if (
      trainingOpen || !playing ||
      !isExplainer ||
      isPaused ||
      !connected ||
      !currentWord ||
      timerRemaining === 0 ||
      confirm
    )
      return;
    const handler = (event) => {
      if (
        event.repeat ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        document.querySelector("dialog[open], #alias-main ~ [role=dialog], header [aria-expanded=true]") ||
        !(event.target instanceof Element) ||
        event.target.closest("input,textarea,select,summary,[contenteditable=true],a,[role=dialog]") ||
        (event.target.closest("button,[role=button]") && !event.target.closest(".v11-round__action"))
      )
        return;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        operate(
          "word",
          event.key === "ArrowLeft" ? actions.nextWord : actions.skipWord,
        );
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [
    playing, trainingOpen,
    isExplainer,
    isPaused,
    connected,
    currentWord,
    timerRemaining,
    confirm,
    actions,
    operate,
  ]);
  const copyInvite = async (teamId, roomLink = false) => {
    const request = ++copyRequest.current;
    clearTimeout(copyTimer.current);
    const source = teamId || (roomLink ? "roomLink" : "header");
    const url = new URL(`/alias/${room.code}`, window.location.origin);
    if (teamId) url.searchParams.set("team", teamId);
    let feedback;
    try {
      await navigator.clipboard.writeText(teamId || roomLink ? url.href : room.code);
      feedback = { source, message: teamId || roomLink ? "Ссылка скопирована" : "Код скопирован" };
    } catch {
      feedback = teamId
        ? { source, message: "Скопируйте ссылку вручную.", url: url.href }
        : roomLink ? { source, message: `Скопируйте ссылку вручную — ${url.href}`, url: url.href }
          : { source, message: `Скопируйте код вручную — ${room.code}.` };
    }
    if (request !== copyRequest.current) return;
    setCopyFeedback(feedback);
    if (!feedback.url) copyTimer.current = setTimeout(() => setCopyFeedback(null), 5000);
  };
  const executeConfirm = async () => {
    const fn =
      confirm === "leave"
        ? actions.leaveRoom
        : confirm === "skip"
          ? actions.skipTurn
          : confirm === "shuffle"
            ? actions.shuffleTeams
            : actions.resetRoom;
    const result = await operate(confirm, fn);
    if (result?.ok && confirm === "shuffle") setShuffleStatus("Игроки распределены по командам.");
    if (result?.ok) setConfirm(null);
  };
  const handleRunnerScore = useCallback(
    (score) => actions.updateCyberScore(score),
    [actions],
  );
  const incompleteTeams = teams.filter((team) => eligiblePlayers(team.id).length === 1);
  const onlineDrawCount = players.filter(player => !player.isSpectator && player.connectionStatus === "online").length;
  const chooseTeam = () => {
    const teamsPanel = teamsRef.current;
    if (!teamsPanel) return;
    const control = teamsPanel.querySelector(".d10-roster__membership:enabled")
      ?? teamsPanel.querySelector(".d006-create-trigger:enabled");
    if (control?.matches(".d006-create-trigger[aria-expanded=false]")) control.click();
    else if (control) control.focus();
    else teamsPanel.scrollIntoView({ block: "nearest" });
  };
  const management = lobby ? {
    myTeamId: myTeam?.id,
    disabled,
    onCreate: (name) => operate("create", () => actions.createTeam(name)),
    onJoin: (id) => operate("team", () => actions.joinTeam(id)),
    onLeave: () => operate("team", actions.leaveTeam),
    onRename: actions.renameTeam,
    shuffleStatus,
    onShuffle: isHost && !room.gameStartedAt ? () => { setShuffleStatus(""); setConfirm("shuffle"); } : undefined,
  } : null;
  return (
    <div ref={surfaceRef} data-alias-round-surface={playing ? "" : undefined} className={playing ? "alias-round-surface" : "alias-room-shell"}>
      <AliasD10Header
        roundSurface={playing}
        {...navigationProps}
        roomSettings={room.settings}
        canEditSettings={lobby && isHost && !disabled}
        onSaveSettings={actions.updateSettings}
        onDifficulty={lobby ? () => setDifficultyOpen(true) : undefined}
        roomControls={isHost && !finished ? <>
          {playing && <>
            <button type="button" disabled={disabled} onClick={() => operate("pause", actions.togglePause)}>
              <AliasIcon name={isPaused ? "play" : "pause"} size={16} />{isPaused ? "Продолжить" : "Пауза"}
            </button>
            <button type="button" disabled={disabled} onClick={() => setConfirm("skip")}>Завершить ход</button>
          </>}
          <button type="button" disabled={disabled} onClick={() => setConfirm("reset")}>
            <AliasIcon name="reset" size={16} />Сбросить игру
          </button>
        </> : undefined}
        code={room.code}
        onCopy={() => copyInvite()}
        onCopyRoomLink={() => copyInvite(null, true)}
        copyLinkStatus={copyFeedback?.source === "roomLink" ? copyFeedback.message : ""}
        copyStatus={copyFeedback?.source === "header" ? copyFeedback.message : ""}
        onLeave={() => setConfirm("leave")}
      />
      <EmailVerifyBanner />
      <main className={`d10-room al-room--${room.status}`} id="alias-main" tabIndex={-1} aria-labelledby="al-room-title">
      {!connected && (
        <div className="al-connection" role="status">
          <AliasIcon name="reset" size={18} />
          <div>
            <strong>Восстанавливаем соединение</strong>
            <p>
              Ваше место сохранено. Действия станут доступны после подключения.
            </p>
          </div>
          {onReconnect && (
            <button
              className="alias-button alias-button--secondary"
              type="button"
              onClick={onReconnect}
            >
              Повторить
            </button>
          )}
        </div>
      )}
      {(error || localError) && (
        <div className="alias-error" role="alert">
          {localError || error}
        </div>
      )}
      <nav className="d006-room-shortcuts" aria-label="Навигация по комнате">
        <a href="#alias-roster"><AliasIcon name="people" size={17} />К командам</a>
      </nav>
      <div className="d10-round-layout">
        <div className="d10-round-field">
          {lobby && <LobbyScene room={room} players={players} hasTeams={teams.length > 0} myTeam={myTeam}
            myOnlineCount={myTeam ? eligiblePlayers(myTeam.id).length : 0} activeTeam={activeTeam} activeMembers={activeMembers}
            explainer={explainer} activeMe={activeMe} isExplainer={isExplainer} me={me} readyCount={readyCount}
            allReady={allReady} disabled={disabled} pending={pending} headingRef={headingRef}
            onReady={() => operate("ready", () => actions.setReady(!me?.isReady))}
            onStart={() => incompleteTeams.length ? setConfirm("start") : operate("start", actions.startTurn)}
            onChoose={chooseTeam} isHost={isHost} onDifficulty={() => setDifficultyOpen(true)}
            onSaveSettings={actions.updateSettings} onRules={navigationProps.onRules} />}
          {reviewing && <ReviewScene team={activeTeam} history={roundHistory} points={points} guessed={guessed}
            skipPenalty={room.settings.skipPenalty} remaining={reviewTimeRemaining} pending={pending} disabled={disabled} canReview={canReview}
            headingRef={headingRef} onUpdate={(index, correct) => operate("history", () => actions.updateHistory(index, correct))}
            onConfirm={() => operate("report", actions.confirmReport)} />}
          {finished && <FinishScene teams={ranked} winners={winners} isHost={isHost} disabled={disabled}
            headingRef={headingRef} onReplay={() => setConfirm("reset")} />}
          {playing && <>
            <AliasV11Round
              teamName={activeTeam?.name}
              explainerName={explainer?.name}
              isExplainer={isExplainer}
              activeMe={activeMe}
              isHost={isHost}
              isPaused={isPaused}
              timerRemaining={timerRemaining}
              turnSeconds={room.settings.turnSeconds}
              currentWord={isExplainer ? currentWord : null}
              disabled={disabled}
              skipPenalty={room.settings.skipPenalty}
              roundNumber={room.roundNumber}
              guessed={guessed}
              skipped={skipped}
              headingRef={headingRef}
              onResume={() => operate("pause", actions.togglePause)}
              onSkip={() => operate("word", actions.skipWord)}
              onCorrect={() => operate("word", actions.nextWord)}
            />
            {!activeMe && !isPaused && (
              <div className="al-waiting-game">
                <button
                  className="alias-button alias-button--quiet"
                  type="button"
                  onClick={() => setRunnerOpen(!runnerOpen)}
                  aria-expanded={runnerOpen}
                >
                  <AliasIcon name="play" size={16} />
                  {runnerOpen ? "Скрыть мини-игру" : "Мини-игра, пока ждёте"}
                </button>
                {runnerOpen && (
                  <Suspense fallback={<p>Загрузка мини-игры…</p>}>
                    <CyberRunner
                      roomCode={room.code}
                      playerName={me?.name}
                      onScoreUpdate={handleRunnerScore}
                      onClose={() => setRunnerOpen(false)}
                    />
                    {cyberLeaderboard.length > 0 && (
                      <div className="al-runner-scores">
                        <h3>Рекорды этой комнаты</h3>
                        {[...cyberLeaderboard]
                          .sort((a, b) => b.score - a.score)
                          .slice(0, 5)
                          .map((item, index) => (
                            <div key={`${item.playerName}-${index}`}>
                              <span>{item.playerName}</span>
                              <strong>{item.score}</strong>
                            </div>
                          ))}
                      </div>
                    )}
                  </Suspense>
                )}
              </div>
            )}
          </>}
        </div>
        <AliasD10Roster room={room} teams={teams} membersByTeam={membersByTeam} unassigned={unassigned}
          meId={meId} socket={socket} panelRef={teamsRef} management={management}
          onInvite={copyInvite} inviteFeedback={copyFeedback} invitedTeamId={invitedTeamId} />
      </div>
      <AliasDifficultyDialog open={difficultyOpen} onClose={() => setDifficultyOpen(false)}
        value={room.settings.difficulty} isHost={isHost} canEdit={lobby} connected={connected} onSave={actions.updateSettings} />
      <AliasDialog
        open={Boolean(confirm)}
        onClose={() => !pending && setConfirm(null)}
        title={
          confirm === "leave"
            ? "Выйти из комнаты?"
            : confirm === "skip"
              ? "Завершить этот ход?"
              : confirm === "shuffle"
                ? "Перемешать игроков?"
                : confirm === "start"
                  ? "Начать без неполных команд?"
                  : "Начать игру заново?"
        }
        description={
          confirm === "leave"
            ? "Вы покинете свою команду. По приглашению можно будет вернуться."
            : confirm === "skip"
              ? "Текущие ответы сохранятся. Затем вы сможете проверить слова."
              : confirm === "shuffle"
                  ? [
                    teams.length === 0 ? "Создадим две команды и распределим игроков между ними."
                      : teams.length === 1 ? "Добавим вторую команду и распределим игроков между ними."
                      : "Случайно распределим игроков между командами как можно поровну.",
                    onlineDrawCount < Math.max(teams.length, 2) * 2 ? "Для хода в команде нужны двое онлайн." : "",
                    "Готовность игроков сбросится."
                  ].filter(Boolean).join(" ")
                : confirm === "start"
                  ? `В командах ${incompleteTeams.map((t) => `«${t.name}»`).join(", ")} пока по одному игроку. Их очередь будет пропущена, пока не появится напарник.`
                  : "Счёт и история обнулятся. Игроки, команды и параметры останутся в комнате."
        }
        footer={
          <>
            <button
              className="alias-button alias-button--quiet"
              type="button"
              disabled={Boolean(pending)}
              onClick={() => setConfirm(null)}
            >
              Отмена
            </button>
            <button
              className={`alias-button alias-button--${confirm === "leave" || confirm === "reset" ? "danger" : "primary"}`}
              type="button"
              disabled={disabled}
              onClick={
                confirm === "start"
                  ? async () => {
                      const result = await operate("start", actions.startTurn);
                      if (result?.ok) setConfirm(null);
                    }
                  : executeConfirm
              }
            >
              {pending
                ? "Выполняем…"
                : confirm === "leave"
                  ? "Выйти"
                  : confirm === "skip"
                    ? "Завершить ход"
                    : confirm === "shuffle"
                      ? "Перемешать"
                      : confirm === "start"
                        ? "Начать ход"
                        : "Сбросить и начать"}
            </button>
          </>
        }
      >
        {localError && (
          <p className="alias-error" role="alert">
            {localError}
          </p>
        )}
      </AliasDialog>
      </main>
    </div>
  );
}
