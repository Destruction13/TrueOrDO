import { useCallback, useEffect, useId, useRef, useState } from "react";
import AliasIcon from "../AliasIcon";
import { useAuth } from "../../../context/AuthContext";
import { ClickablePlayer } from "../../friends";
import { normalizeProfile } from "../../profile/ProfilePrimitives";
import AvatarFrame from "../../ui/AvatarFrame";
import StyledNickname from "../../ui/StyledNickname";
import "./AliasD10Roster.css";

const plurals = new Intl.PluralRules("ru");
const playerForms = { one: "игрок", few: "игрока", many: "игроков" };
const teamForms = { one: "команда", few: "команды", many: "команд" };

function RosterPlayer({ player, room, meId, userId, socket, management }) {
  const { name, avatarUrl, frameSlug } = player;
  const isMe = player.id === meId;
  const statuses = [];
  if (player.isSpectator) {
    statuses.push("Зритель");
  } else if (room.status === "playing" && player.teamId && player.teamId === room.currentTeamId) {
    statuses.push(player.id === room.currentExplainerId ? "Объясняет" : "Угадывает");
  }
  if (player.id === room.hostId) statuses.push("Ведущий");
  if (player.connectionStatus === "disconnected") statuses.push("Переподключается");
  if (room.status === "lobby" && player.isReady) statuses.push("Готов");

  return (
    <li className="d10-roster__player">
      <AvatarFrame size="xs" frameSlug={frameSlug} className="d10-roster__avatar">
        {avatarUrl ? <img src={avatarUrl} alt="" /> : <span>{Array.from(name || "")[0]?.toLocaleUpperCase("ru")}</span>}
      </AvatarFrame>
      <div className="d10-roster__identity">
        <div className="d10-roster__name">
          <ClickablePlayer
            odlerId={player.profileUserId}
            odlerNickname={name}
            avatar={avatarUrl}
            frameSlug={frameSlug}
            currentGameType="alias"
            currentRoomCode={room.code}
            currentUserId={userId}
            socket={socket}
            disabled={isMe || !player.profileUserId}
          >
            <StyledNickname name={name} customization={normalizeProfile(player).customization} />
          </ClickablePlayer>
          {isMe && <span className="d10-roster__self"> · Вы</span>}
        </div>
        {statuses.length > 0 && <small className="d10-roster__role">{statuses.join(" · ")}</small>}
      </div>
      {isMe && player.teamId && management && <button type="button" className="d10-roster__leave"
        aria-label="Покинуть свою команду" title="Покинуть свою команду" disabled={management.disabled} onClick={management.onLeave}>
        <AliasIcon name="exit" size={16} />
      </button>}
    </li>
  );
}

const teamMarks = [
  "M2 18 10 4h5L7 18zm9 0 6-10h5l-6 10z",
  "M2 7 12 2l10 5-10 5zm3 6 7 3 7-3v4l-7 4-7-4z",
  "M2 5h8l3 5H5zm10 0h9l-8 14-4-7h6z",
  "M12 1 23 12 12 23 1 12zm0 6-5 5 5 5 5-5z",
];

function TeamNameField({ team, disabled, onRename }) {
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [composing, setComposing] = useState(false);
  const [error, setError] = useState("");
  const revision = useRef(0);
  const inFlight = useRef(false);
  const errorId = useId();
  const value = draft ?? team.name;

  const save = useCallback(async raw => {
    const name = raw.trim();
    if (!name || disabled || inFlight.current) return;
    if (name === team.name) {
      if (raw === name) setDraft(current => current === raw ? null : current);
      return;
    }
    const submitted = revision.current;
    inFlight.current = true;
    setSaving(true);
    try {
      const result = await onRename(team.id, name);
      if (submitted !== revision.current) return;
      if (result?.ok) {
        setError("");
        if (raw === name) setDraft(current => current === raw ? null : current);
      } else {
        setError(result?.error || "Название не сохранено. Проверьте соединение и повторите ввод.");
      }
    } catch {
      if (submitted === revision.current) setError("Название не сохранено. Проверьте соединение и повторите ввод.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }, [disabled, onRename, team.id, team.name]);

  useEffect(() => {
    if (draft === null || !draft.trim() || saving || composing || error || disabled) return;
    const timer = setTimeout(() => save(draft), 600);
    return () => clearTimeout(timer);
  }, [draft, saving, composing, error, disabled, save]);

  return <h3 aria-label={team.name}>
    <label className="d10-roster__name-field" title="Переименовать свою команду">
      <span aria-hidden="true">{value}</span>
      <AliasIcon name="edit" size={14} />
      <input aria-label="Название своей команды" type="text" maxLength={30} value={value}
        disabled={disabled} enterKeyHint="done" autoComplete="off" aria-describedby={error ? errorId : undefined}
        onFocus={event => event.currentTarget.select()}
        onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}
        onChange={event => {
          revision.current += 1;
          setError("");
          setDraft(event.target.value);
        }}
        onKeyDown={event => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        onBlur={event => {
          if (draft === null) return;
          const name = event.currentTarget.value.trim();
          if (!name) {
            setDraft(null);
            setError("Пустое название не сохранено.");
            return;
          }
          setDraft(name);
          save(name);
        }} />
    </label>
    {error && <small className="d10-roster__name-error" id={errorId} role="alert">{error}</small>}
  </h3>;
}

export default function AliasD10Roster({
  room, teams, membersByTeam, unassigned, meId, socket, panelRef, management, onInvite, inviteFeedback, invitedTeamId,
}) {
  const { user } = useAuth();
  const [teamName, setTeamName] = useState("");
  const [creating, setCreating] = useState(false);
  const createButton = useRef(null);
  const invitationButton = useRef(null);
  const invitedTeam = teams.find(team => team.id === invitedTeamId);
  const canAcceptInvitation = Boolean(management && invitedTeam && invitedTeam.id !== management.myTeamId);
  useEffect(() => {
    if (canAcceptInvitation && !document.querySelector("dialog[open]")) invitationButton.current?.focus();
  }, [invitedTeamId, canAcceptInvitation]);
  const fieldId = useId();
  const groups = teams.map((team) => ({ team, players: membersByTeam.get(team.id) || [] }));
  if (unassigned.length) groups.push({ team: null, players: unassigned });
  const playerCount = groups.reduce((count, group) => count + group.players.length, 0);
  const canShuffle = groups.reduce((count, group) => count + group.players.filter(player => !player.isSpectator).length, 0) >= 2;

  function closeForm() {
    setCreating(false);
    setTeamName("");
    createButton.current?.focus();
  }

  if (room.status === "playing") {
    return <aside id="alias-roster" className="teams" data-many={groups.length > 2 || undefined}
      aria-label="Команды и игроки" tabIndex={-1} ref={panelRef}>
      {groups.map(({ team, players }) => <section key={team?.id ?? "unassigned"} className="team d10-roster__team"
        aria-current={team?.id === room.currentTeamId || undefined}>
        <h2 title={team?.name}>{team?.name ?? "Без команды"}</h2>
        {team && <span className="score" aria-label={`${team.score} из ${room.settings.targetScore} очков`}><b>{team.score}</b> / {room.settings.targetScore}</span>}
        <ul aria-label="Игроки команды">
          {players.map(player => <RosterPlayer key={player.id} player={player} room={room}
            meId={meId} userId={user?.id} socket={socket} management={null} />)}
          {!players.length && <li>Свободная команда</li>}
        </ul>
      </section>)}
    </aside>;
  }

  return (
    <aside id="alias-roster" className={`d10-roster${room.status === "playing" ? "" : " v11-scene-roster"}`} aria-label="Команды и игроки" tabIndex={-1} ref={panelRef}>
      <header className="d10-roster__title-row">
        <div><h2 className="d10-roster__title">Команды</h2>
          <p className="d10-roster__total">{playerCount} {playerForms[plurals.select(playerCount)]} · {teams.length} {teamForms[plurals.select(teams.length)]}</p>
        </div>
      </header>
      {invitedTeamId && !invitedTeam && <p className="d10-roster__invite-note" role="status">
        Команда из приглашения больше не существует. Вы можете выбрать другую.
      </p>}
      {invitedTeam && !management && room.status !== "finished" &&
        <p className="d10-roster__invite-note">Вступить в команду «{invitedTeam.name}» можно между ходами.</p>}
      <div className="d10-roster__register">
        {groups.map(({ team, players }, index) => (
          <div className="v11-roster-slot" key={team?.id ?? "unassigned"}>
          <section className={`d10-roster__team${team ? "" : " d10-roster__team--unassigned"}`}
            aria-current={team && room.status === "playing" && team.id === room.currentTeamId ? "true" : undefined}>
            {room.status !== "playing" && <span className="v11-roster-metal" aria-hidden="true"/>}
            <header className="d10-roster__heading">
              {team ? <svg aria-hidden="true" className="d006-team-mark" viewBox="0 0 24 24"><path fill="currentColor" fillRule="evenodd" d={teamMarks[index % teamMarks.length]} /></svg> : <AliasIcon name="people" size={18} />}
              {management && team && team.id === management.myTeamId
                ? <TeamNameField team={team} disabled={management.disabled} onRename={management.onRename} />
                : <h3>{team?.name ?? "Без команды"}</h3>}
              {team && <span className="d10-roster__score" aria-label={`${team.score} из ${room.settings.targetScore} очков`}>
                <b>{team.score}</b><small> / {room.settings.targetScore}</small></span>}
            </header>
            {players.length ? <ul className="d10-roster__members" aria-label={team ? `Игроки команды «${team.name}»` : "Игроки без команды"}>
              {players.map((player) => <RosterPlayer key={player.id} player={player} room={room} meId={meId} userId={user?.id} socket={socket} management={management} />)}
            </ul> : <p className="d10-roster__empty">Свободная команда</p>}
            {management && team && (team.id === management.myTeamId ?
              <div className="d10-roster__invite-slot">
                <button className="d10-roster__invite" type="button" onClick={() => onInvite(team.id)}
                  title={`Скопировать приглашение в команду «${team.name}»`}>
                  <span className="d10-roster__vacancy" aria-hidden="true"><AliasIcon name="plus" size={16} /></span>
                  <span>{players.filter(p => p.connectionStatus === "online" && !p.isSpectator).length < 2 ? "Пригласить напарника" : "Пригласить игрока"}</span>
                  <AliasIcon name="copy" size={15} />
                </button>
                <p role="status" className="d10-roster__invite-status" aria-atomic="true">{inviteFeedback?.source === team.id ? inviteFeedback.message : ""}</p>
                {inviteFeedback?.source === team.id && inviteFeedback.url && <input type="text" readOnly value={inviteFeedback.url}
                  aria-label="Ссылка для приглашения в команду" onFocus={event => event.target.select()} />}
              </div> :
              <button className="d10-roster__membership" type="button" disabled={management.disabled}
                ref={team.id === invitedTeamId ? invitationButton : undefined} onClick={() => management.onJoin(team.id)}>
                {team.id === invitedTeamId ? "Принять приглашение" : "Вступить в команду"}<AliasIcon name="arrow" size={14} />
              </button>)}
          </section>
          </div>
        ))}
      </div>
      {management && <div className="d006-roster-create">
        <button className="d006-create-trigger" type="button" ref={createButton} aria-expanded={creating}
          aria-controls={fieldId + "-form"} disabled={management.disabled} onClick={() => creating ? closeForm() : setCreating(true)}>
          <AliasIcon name={creating ? "close" : "plus"} size={17} />{creating ? "Отмена" : "Создать команду"}
        </button>
        {creating && <form id={fieldId + "-form"} className="d10-roster__create" onKeyDown={event => {
          if (event.key === "Escape") { event.preventDefault(); closeForm(); }
        }} onSubmit={async event => {
          event.preventDefault();
          const result = await management.onCreate(teamName.trim() || `Команда ${teams.length + 1}`);
          if (result?.ok) closeForm();
        }}>
          <label htmlFor={fieldId}>Новая команда</label>
          <div><input id={fieldId} autoFocus maxLength={30} placeholder={`Команда ${teams.length + 1}`}
            value={teamName} onChange={event => setTeamName(event.target.value)} disabled={management.disabled} />
            <button type="submit" className="d10-roster__tool" aria-label="Добавить команду" title="Добавить команду" disabled={management.disabled}><AliasIcon name="check" size={19} /></button></div>
        </form>}
        {management.onShuffle && <div className="d10-roster__draw">
          <button type="button" disabled={management.disabled || !canShuffle}
            aria-describedby={!canShuffle ? fieldId + "-draw-hint" : undefined} onClick={management.onShuffle}>
            <AliasIcon name="shuffle" size={18} />Перемешать игроков
          </button>
          {!canShuffle && <small id={fieldId + "-draw-hint"}>От 2 игроков</small>}
          {management.shuffleStatus && <span role="status">{management.shuffleStatus}</span>}
        </div>}
      </div>}
    </aside>
  );
}
