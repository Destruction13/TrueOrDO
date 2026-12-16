import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import { useAuth, getOrCreateGlobalVisitorId } from "../context/AuthContext";
import { GAME_IDS, useSettings } from "../context/SettingsContext";
import AliasJoinScreen from "../components/alias/AliasJoinScreen";
import AliasRoomTools from "../components/alias/d10/AliasRoomTools";
import AliasD10Header from "../components/alias/d10/AliasD10Header";
import { useAliasMotionPreference } from "../components/alias/useAliasMotionPreference";
import AliasRoomScreen from "../components/alias/AliasRoomScreen";
import AliasTraining from "../components/alias/AliasTraining";
import AliasIcon from "../components/alias/AliasIcon";
import EmailVerifyBanner from "../components/auth/EmailVerifyBanner";
import { useGameMenuTheme } from "../components/mascots/GameMenuArtwork";
import "../components/alias/AliasTheme.css";
import "../components/alias/AliasMiniProfile.css";
import "./AliasPage.css";
import "../components/alias/AliasNightTypography.css";
import "../components/alias/v11/AliasV11.css";

const socket = io(import.meta.env.VITE_SERVER_URL || "/", {
  autoConnect: false,
});
const SESSION_KEYS = {
  PLAYER_ID: "alias:playerId",
  ROOM_CODE: "alias:roomCode",
  PLAYER_NAME: "alias:playerName",
  REJOIN_TOKEN: "alias:rejoinToken",
};
function newActionId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
}
function ticketKey(code) {
  return `alias:roomTicket:${code}`;
}
function loadSession(code) {
  try {
    const lastCode = localStorage.getItem(SESSION_KEYS.ROOM_CODE);
    const roomCode = code || lastCode;
    if (!roomCode) return null;
    const raw = localStorage.getItem(ticketKey(roomCode));
    if (raw) {
      try {
        const ticket = JSON.parse(raw);
        if (ticket?.roomCode === roomCode && ticket.playerId) return ticket;
      } catch { /* Fall back to the previous storage format. */ }
    }
    if (roomCode !== lastCode) return null;
    const playerId = localStorage.getItem(SESSION_KEYS.PLAYER_ID);
    if (!playerId) return null;
    return {
      playerId, roomCode,
      playerName: localStorage.getItem(SESSION_KEYS.PLAYER_NAME),
      rejoinToken: localStorage.getItem(SESSION_KEYS.REJOIN_TOKEN),
    };
  } catch {
    return null;
  }
}
function saveSession(playerId, roomCode, playerName, token) {
  try {
    const previous = loadSession();
    if (previous && previous.roomCode !== roomCode && !localStorage.getItem(ticketKey(previous.roomCode))) {
      localStorage.setItem(ticketKey(previous.roomCode), JSON.stringify(previous));
    }
    localStorage.setItem(ticketKey(roomCode), JSON.stringify({ playerId, roomCode, playerName, rejoinToken: token }));
    localStorage.setItem(SESSION_KEYS.PLAYER_ID, playerId);
    localStorage.setItem(SESSION_KEYS.ROOM_CODE, roomCode);
    if (token) localStorage.setItem(SESSION_KEYS.REJOIN_TOKEN, token);
    else localStorage.removeItem(SESSION_KEYS.REJOIN_TOKEN);
    if (playerName) localStorage.setItem(SESSION_KEYS.PLAYER_NAME, playerName);
    else localStorage.removeItem(SESSION_KEYS.PLAYER_NAME);
  } catch {
    /* Storage may be disabled. */
  }
}
function clearSession(roomCode) {
  try {
    localStorage.removeItem(ticketKey(roomCode));
    if (localStorage.getItem(SESSION_KEYS.ROOM_CODE) === roomCode) {
      Object.values(SESSION_KEYS).forEach((key) => localStorage.removeItem(key));
    }
  } catch {}
}
function readSound() {
  try {
    return localStorage.getItem("alias:sound") === "true";
  } catch {
    return false;
  }
}
function request(event, payload = {}) {
  if (!socket.connected)
    return Promise.resolve({
      ok: false,
      transient: true,
      error: "Соединение потеряно. Дождитесь подключения и попробуйте ещё раз.",
    });
  return new Promise((resolve) =>
    socket.timeout(8000).emit(event, payload, (error, result) =>
      resolve(
        error
          ? {
              ok: false,
              transient: true,
              error: "Сервер не ответил. Попробуйте ещё раз.",
            }
          : result || { ok: false, error: "Не удалось выполнить действие." },
      ),
    ),
  );
}

export default function AliasPage() {
  const menuTheme = useGameMenuTheme();
  const { motionPaused, reducedMotion, toggleMotion } = useAliasMotionPreference();
  const { isShadersDisabled, toggleShaders } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const { roomCode: rawCode } = useParams();
  const urlRoomCode = rawCode?.toUpperCase();
  const invitedTeamId = urlRoomCode ? new URLSearchParams(location.search).get("team") : null;
  const explicitEntry = !urlRoomCode && location.state?.aliasEntry === true;
  const { user, customization } = useAuth();
  const [connected, setConnected] = useState(socket.connected);
  const [connectionFailed, setConnectionFailed] = useState(false);
  const [aliasState, setAliasState] = useState(null);
  const [meId, setMeId] = useState(null);
  const [error, setError] = useState("");
  const [restoring, setRestoring] = useState(() => !explicitEntry && Boolean(loadSession(urlRoomCode)));
  const [wordCard, setWordCard] = useState(null);
  const wordRef = useRef(null);
  const retryKeys = useRef(new Map());
  const setWord = useCallback((card) => {
    wordRef.current = card;
    setWordCard(card);
  }, []);
  const [timerRemaining, setTimerRemaining] = useState(null);
  const [isPaused, setPaused] = useState(false);
  const [roundHistory, setHistory] = useState([]);
  const [reviewTimeRemaining, setReviewTime] = useState(null);
  const [finishedData, setFinishedData] = useState(null);
  const [cyberLeaderboard, setCyberLeaderboard] = useState([]);
  const showRules = location.hash === "#training";
  const rulesReturn = useRef(null);
  const wasTraining = useRef(showRules);
  const [sound, setSound] = useState(readSound);
  const stateRef = useRef(null);
  const routeRef = useRef(urlRoomCode);
  const entryRef = useRef(explicitEntry);
  const previousRoute = useRef(urlRoomCode);
  const subscribedCode = useRef(null);
  const navigateRef = useRef(navigate);
  const restoreVersion = useRef(0);
  const soundRef = useRef(sound);
  const audioRef = useRef(null);
  routeRef.current = urlRoomCode;
  entryRef.current = explicitEntry;
  navigateRef.current = navigate;
  soundRef.current = sound;
  useEffect(() => {
    document.title = "Alias — PartyChaos";
  }, []);
  const playTone = useCallback((end = false) => {
    if (!soundRef.current) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      const context = audioRef.current || (audioRef.current = new Audio());
      if (context.state !== "running") {
        context.resume();
        return;
      }
      const osc = context.createOscillator(),
        gain = context.createGain();
      osc.connect(gain);
      gain.connect(context.destination);
      osc.frequency.setValueAtTime(end ? 440 : 660, context.currentTime);
      osc.frequency.exponentialRampToValueAtTime(
        end ? 220 : 880,
        context.currentTime + 0.13,
      );
      gain.gain.setValueAtTime(0.06, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.2);
      osc.start();
      osc.stop(context.currentTime + 0.21);
    } catch {
      /* Audio is optional. */
    }
  }, []);
  const applyState = useCallback((state) => {
    if (!state?.room) return;
    const previous = stateRef.current;
    stateRef.current = state;
    setAliasState(state);
    setPaused(Boolean(state.room.isPaused));
    if (state.room.timerRemaining != null)
      setTimerRemaining(state.room.timerRemaining);
    if (state.room.status !== "playing") {
      setWord(null);
      setTimerRemaining(null);
    }
    if (state.room.status === "reviewing") {
      setHistory(state.roundHistory || []);
      setReviewTime(state.room.reviewTimeRemaining);
    }
    if (state.room.status === "playing" && previous?.room.status !== "playing")
      setHistory([]);
    if (state.room.status === "lobby" && previous?.room.status !== "lobby") {
      setHistory([]);
      setReviewTime(null);
    }
  }, []);
  const myTeamId = aliasState?.players.find(player => player.id === meId)?.teamId;
  const closeTeamInvitation = useCallback(() => {
    if (!invitedTeamId) return;
    const params = new URLSearchParams(location.search);
    params.delete("team");
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
  }, [invitedTeamId, location.pathname, location.search, navigate]);
  useEffect(() => {
    if (invitedTeamId && aliasState?.room.code === urlRoomCode && myTeamId === invitedTeamId) {
      closeTeamInvitation();
    }
  }, [invitedTeamId, myTeamId, aliasState?.room.code, urlRoomCode, closeTeamInvitation]);
  const resetRoomView = useCallback(() => {
    subscribedCode.current = null;
    stateRef.current = null;
    retryKeys.current.clear();
    setAliasState(null);
    setMeId(null);
    setWord(null);
    setHistory([]);
    setFinishedData(null);
    setCyberLeaderboard([]);
    setPaused(false);
    setTimerRemaining(null);
    setReviewTime(null);
    setError("");
  }, [setWord]);
  const restore = useCallback(async () => {
    const version = ++restoreVersion.current;
    const session = entryRef.current ? null : loadSession(routeRef.current);
    if (!session) {
      setRestoring(false);
      return;
    }
    subscribedCode.current = session.roomCode;
    const result = await request("alias:room:rejoin", {
      playerId: session.playerId,
      roomCode: session.roomCode,
      rejoinToken: session.rejoinToken,
      visitorId: getOrCreateGlobalVisitorId(),
    });
    if (version !== restoreVersion.current) return;
    if (result.ok) {
      applyState(result.state);
      setMeId(result.playerId);
      setError("");
      saveSession(result.playerId, result.state.room.code, session.playerName, result.rejoinToken || session.rejoinToken);
      if (!routeRef.current)
        navigateRef.current(`/alias/${result.state.room.code}`, { replace: true });
    } else if (!result.transient && socket.connected) {
      resetRoomView();
      setError(
        result.error || "Не удалось восстановить участие. Проверьте приглашение и попробуйте ещё раз.",
      );
    } else setError(result.error);
    setRestoring(false);
  }, [applyState, resetRoomView]);
  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      setConnectionFailed(false);
      restore();
    };
    const onDisconnect = () => {
      ++restoreVersion.current;
      setConnected(false);
    };
    const onConnectError = () => {
      setConnected(false);
      setConnectionFailed(true);
      setRestoring(false);
    };
    const onWord = (card) => setWord(card);
    const onTimer = ({ remaining }) => setTimerRemaining(remaining);
    const onPause = ({ isPaused: paused }) => setPaused(paused);
    const onHistory = ({ history }) => setHistory(history || []);
    const onReview = ({ remaining }) => setReviewTime(remaining);
    const onStart = () => {
      setHistory([]);
      setWord(null);
      setPaused(false);
    };
    const onEnd = (data) => {
      setWord(null);
      setTimerRemaining(null);
      setHistory(data?.roundHistory || []);
      playTone(true);
    };
    const onFinished = (data) => {
      setFinishedData(data);
      setWord(null);
      setHistory([]);
      playTone(true);
    };
    const onReset = () => {
      setFinishedData(null);
      setHistory([]);
      setReviewTime(null);
      setWord(null);
      setTimerRemaining(null);
      setPaused(false);
    };
    const onConfirmed = () => {
      setReviewTime(null);
    };
    const onCyber = ({ leaderboard }) => setCyberLeaderboard(leaderboard || []);
    const handlers = {
      connect: onConnect,
      disconnect: onDisconnect,
      connect_error: onConnectError,
      "alias:state:sync": (state) => {
        // The room acknowledges entry separately, after broadcasting a state snapshot.
        if (stateRef.current?.room.code === state?.room?.code) applyState(state);
      },
      "alias:word:current": onWord,
      "alias:timer:tick": onTimer,
      "alias:paused": onPause,
      "alias:history:updated": onHistory,
      "alias:review:tick": onReview,
      "alias:turn:started": onStart,
      "alias:turn:ended": onEnd,
      "alias:game:finished": onFinished,
      "alias:reset": onReset,
      "alias:report:confirmed": onConfirmed,
      "alias:cyber:leaderboard": onCyber,
    };
    const listeners = Object.entries(handlers).map(([event, handler]) => {
      const listener = event.startsWith("alias:") ? (data) => {
        if (subscribedCode.current) handler(data);
      } : handler;
      socket.on(event, listener);
      return [event, listener];
    });
    if (socket.connected) onConnect();
    else socket.connect();
    const connectionTimeout = setTimeout(() => {
      if (!socket.connected) setRestoring(false);
    }, 5000);
    return () => {
      ++restoreVersion.current;
      clearTimeout(connectionTimeout);
      listeners.forEach(([event, handler]) =>
        socket.off(event, handler),
      );
      socket.disconnect();
    };
  }, [applyState, playTone, restore]);
  useLayoutEffect(() => {
    if (previousRoute.current === urlRoomCode) return;
    previousRoute.current = urlRoomCode;
    if (urlRoomCode && stateRef.current?.room.code === urlRoomCode) return;
    if (explicitEntry && !subscribedCode.current) return;
    const ticket = explicitEntry ? null : loadSession(urlRoomCode);
    if (!urlRoomCode && ticket && stateRef.current?.room.code === ticket.roomCode) {
      navigateRef.current(`/alias/${ticket.roomCode}`, { replace: true });
      return;
    }
    ++restoreVersion.current;
    resetRoomView();
    setRestoring(Boolean(ticket));
    // Detach this socket temporarily. Its old membership remains available via its ticket.
    socket.disconnect();
    socket.connect();
  }, [urlRoomCode, explicitEntry, resetRoomView]);
  useEffect(() => {
    if (!aliasState || !meId || !user?.nickname) return;
    const player = aliasState.players.find((p) => p.id === meId);
    const nicknameStyle = customization
      ? {
          colorType: customization.nicknameColorType,
          customColor: customization.nicknameCustomColor,
          gradient: customization.nicknameGradient,
          glow: customization.nicknameGlow,
        }
      : null;
    if (
      player &&
      (player.name !== user.nickname ||
        player.avatarUrl !== user.avatarUrl ||
        JSON.stringify(player.nicknameStyle) !== JSON.stringify(nicknameStyle))
    )
      socket.emit("alias:player:update_profile", {
        nickname: user.nickname,
        avatarUrl: user.avatarUrl,
        nicknameStyle,
      });
  }, [aliasState, meId, user?.nickname, user?.avatarUrl, customization]);
  const actions = useMemo(() => {
    const run = async (event, payload, { guardPhase = true } = {}) => {
      const version = restoreVersion.current;
      const phase = guardPhase ? stateRef.current?.room.phaseKey : null;
      const body = phase ? { ...payload, expectedPhase: phase } : { ...payload };
      const signature = JSON.stringify(body);
      const previous = retryKeys.current.get(event);
      const actionId = previous?.signature === signature ? previous.actionId : newActionId();
      retryKeys.current.set(event, { signature, actionId });
      const result = await request(event, { ...body, actionId });
      if (version !== restoreVersion.current) return { ok: false, transient: true };
      if (!result.transient && retryKeys.current.get(event)?.actionId === actionId) retryKeys.current.delete(event);
      if (!result.ok && result.state) applyState(result.state);
      setError(
        result.ok ? "" : result.error || "Не удалось выполнить действие.",
      );
      return result;
    };
    const enter = async (event, name, code, avatarUrl, frameSlug, difficulty, teamId) => {
      const version = ++restoreVersion.current;
      subscribedCode.current = code || null;
      const result = await run(event, {
        name,
        code,
        avatarUrl,
        frameSlug,
        difficulty,
        rejoinToken: code ? loadSession(code)?.rejoinToken : undefined,
        visitorId: getOrCreateGlobalVisitorId(),
      }, { guardPhase: false });
      if (version !== restoreVersion.current) return { ok: false, transient: true };
      if (result.ok) {
        const { room, players, teams } = result.state;
        subscribedCode.current = room.code;
        saveSession(result.playerId, room.code, name, result.rejoinToken);
        const newcomer = players.find(member => member.id === result.playerId);
        let confirmedState = result.state;
        if (teamId && newcomer && !newcomer.teamId && room.status === "lobby" && teams.some(team => team.id === teamId)) {
          // Keep the entry form until the server confirms the team, including any sync received before its acknowledgement.
          stateRef.current = result.state;
          await run("alias:teams:join", { teamId });
          if (version !== restoreVersion.current) return { ok: false, transient: true };
          confirmedState = stateRef.current;
        }
        applyState(confirmedState);
        setMeId(result.playerId);
        setFinishedData(null);
        setRestoring(false);
        if (!teamId) navigate(`/alias/${room.code}`, { replace: true });
      } else subscribedCode.current = null;
      return result;
    };
    const answer = async (event) => {
      const card = wordRef.current;
      if (!card?.word || !card.wordKey) return { ok: false, error: "Дождитесь следующего слова." };
      const result = await run(event, { expectedWord: card.wordKey });
      // The private word event may arrive before its action acknowledgement.
      if (result.ok && wordRef.current === card) setWord(null);
      return result;
    };
    const chooseTeam = async (event, payload) => {
      const result = await run(event, payload);
      if (result.ok) closeTeamInvitation();
      return result;
    };
    return {
      createRoom: (name, avatar, frame, difficulty) =>
        enter("alias:room:create", name, undefined, avatar, frame, difficulty),
      joinRoom: (name, code, avatar, frame, teamId) =>
        enter("alias:room:join", name, code, avatar, frame, undefined, teamId),
      leaveRoom: async () => {
        const leavingCode = stateRef.current?.room.code;
        const result = await run("alias:room:leave", {});
        if (!result.ok) return result;
        ++restoreVersion.current;
        clearSession(leavingCode);
        resetRoomView();
        navigate("/alias", { replace: true, state: { aliasEntry: true } });
        return result;
      },
      createTeam: (name) => chooseTeam("alias:teams:create", { name }),
      joinTeam: (teamId) => chooseTeam("alias:teams:join", { teamId }),
      leaveTeam: () => run("alias:teams:leave", {}),
      renameTeam: (teamId, name) => run("alias:teams:rename", { teamId, name }),
      shuffleTeams: () => run("alias:teams:shuffle", {}),
      setReady: (isReady) => run("alias:ready:set", { isReady }),
      updateSettings: (settings) => run("alias:settings:update", settings),
      startTurn: () => run("alias:turn:start", {}),
      nextWord: async () => {
        const result = await answer("alias:turn:next");
        if (result.ok) playTone();
        return result;
      },
      skipWord: () => answer("alias:turn:skip"),
      skipTurn: () => run("alias:turn:skipTurn", {}),
      togglePause: () => run("alias:pause", {}),
      resetRoom: () => run("alias:reset", {}),
      updateHistory: (index, correct) =>
        run("alias:history:update", { index, correct }),
      confirmReport: () => run("alias:report:confirm", {}),
      updateCyberScore: (score) => run("alias:cyber:score", { score }),
      navigateToGames: () => navigate("/games"),
    };
  }, [applyState, navigate, playTone, resetRoomView, closeTeamInvitation]);
  const reconnect = useCallback(() => {
    setConnectionFailed(false);
    socket.disconnect();
    socket.connect();
  }, []);
  const toggleSound = () => {
    const value = !sound;
    setSound(value);
    soundRef.current = value;
    try {
      localStorage.setItem("alias:sound", String(value));
    } catch {}
    if (value) {
      try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (Audio) {
          audioRef.current ||= new Audio();
          audioRef.current.resume();
        }
      } catch {}
      playTone();
    }
  };
  const openLogin = () =>
    navigate("/login", { state: { backgroundLocation: location } });

  function openRules(event) {
    rulesReturn.current = { opener: event?.currentTarget || document.activeElement, scrollY: window.scrollY };
    navigate({ pathname: location.pathname, search: location.search, hash: "#training" },
      { state: { ...location.state, fromAliasRulesOpener: true }, preventScrollReset: true });
  }
  function closeRules() {
    if (location.state?.fromAliasRulesOpener) navigate(-1);
    else navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: location.state });
  }
  useLayoutEffect(() => {
    if (wasTraining.current && !showRules) {
      const saved = rulesReturn.current;
      const opener = saved?.opener;
      const target = opener?.isConnected && opener.getClientRects().length ? opener
        : document.querySelector("[data-alias-rules-trigger]") || document.getElementById("alias-main");
      target?.focus({ preventScroll: true });
      if (saved) window.scrollTo({ top: saved.scrollY, behavior: "instant" });
      if (target && target !== opener) target.scrollIntoView({ block: "nearest" });
    }
    wasTraining.current = showRules;
  }, [showRules]);

  const isEntry = !restoring && (!aliasState || !meId);
  const roomEffectsPaused = isShadersDisabled(GAME_IDS.ALIAS);

  const effectsPaused = motionPaused || roomEffectsPaused;
  const toggleEffects = () => {
    if (motionPaused === effectsPaused) toggleMotion();
    if (roomEffectsPaused === effectsPaused) toggleShaders(GAME_IDS.ALIAS);
  };

  const navigationProps = {
    user,
    onLogin: openLogin,
    onRules: openRules,
    sound,
    onToggleSound: toggleSound,
    menuTheme,
    motionPaused: effectsPaused,
    reducedMotion,
    onToggleMotion: toggleEffects,
  };

  return (
    <>
    <div
      className={`alias-page alias-game alias-d10 alias-v11${aliasState ? " alias-page--in-room" : " alias-d10--entry"}`}
      data-alias-theme="night"
      data-entry-light={isEntry ? menuTheme.theme : undefined}
      data-alias-effects={reducedMotion || effectsPaused ? "static" : "enabled"}
      data-training-away={showRules || undefined}
      hidden={showRules}
    >
      <a className="alias-skip" href="#alias-main">К игре</a>
      {(isEntry || restoring) && (
        <>
          <AliasD10Header {...navigationProps} />
          <EmailVerifyBanner />
        </>
      )}
      {isEntry ? (
        <AliasJoinScreen
          key={urlRoomCode}
          connected={connected}
          connectionFailed={connectionFailed}
          onReconnect={reconnect}
          error={error}
          onCreate={actions.createRoom}
          onJoin={actions.joinRoom}
          onRules={navigationProps.onRules}
          user={user}
          customization={customization}
          onClearError={() => setError("")}
          initialCode={urlRoomCode}
          invitedTeamId={invitedTeamId}
        />
      ) : restoring ? (
        <main className="alias-loading" id="alias-main" role="status" tabIndex={-1}>
          <AliasIcon name="cards" size={40} />
          <h1>Возвращаемся в игру</h1>
          <p>Восстанавливаем вашу комнату…</p>
        </main>
      ) : (
        <AliasRoomScreen
          trainingOpen={showRules}
          connected={connected}
          error={error}
          meId={meId}
          aliasState={aliasState}
          invitedTeamId={invitedTeamId}
          navigationProps={navigationProps}
          timerRemaining={timerRemaining}
          currentWord={wordCard?.word}
          isPaused={isPaused}
          gameFinishedData={finishedData}
          roundHistory={roundHistory}
          reviewTimeRemaining={reviewTimeRemaining}
          actions={actions}
          cyberLeaderboard={cyberLeaderboard}
          socket={socket}
          onReconnect={reconnect}
        />
      )}
      {!aliasState && (
        <footer className="d10-entry-footer">
          <AliasRoomTools navigation={navigationProps} />
        </footer>
      )}
    </div>
    {showRules && <div className="alias-page alias-game alias-d10 alias-v11" data-alias-theme="night"
      data-alias-effects={reducedMotion || effectsPaused ? "static" : "enabled"}>
      <AliasTraining settings={aliasState?.room?.settings} onClose={closeRules}
        turnStatus={aliasState?.room?.status === "playing" && (isPaused ? "Ход на паузе" :
          timerRemaining == null ? "В комнате идёт ход" : `До конца хода ${timerRemaining} с`)}
        returnLabel={aliasState ? aliasState.room.status === "lobby" ? "В лобби" : "К партии" : "К входу в игру"} />
    </div>}
    </>
  );
}
