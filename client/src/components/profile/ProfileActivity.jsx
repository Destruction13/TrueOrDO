import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ProfileIcon } from "./ProfilePrimitives";
import { profileRequest } from "./profileRequest";
import { socialGamePath } from "../social/socialModel";
import { currentActivity, recentActivity, relativeActivityTime, activityDuration, activitySessionCount } from "./activityModel";
import "./ProfileActivity.css";

function ActivityCover({ activity, current = false }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [activity.coverUrl]);
  return <span className={`pc-activity-cover${current ? " pc-activity-cover--current" : ""}`} aria-hidden="true">
    {activity.coverUrl && !failed ? <img src={activity.coverUrl} alt="" loading={current ? "eager" : "lazy"} decoding="async" onError={() => setFailed(true)} /> : <ProfileIcon name="games" size={current ? 32 : 25} />}
  </span>;
}

export default function ProfileActivity({ profile, socket, isSelf = false }) {
  const navigate = useNavigate();
  const targetId = profile.id || profile.userId;
  const presenceKey = JSON.stringify([targetId, profile.currentGameType ?? profile.currentActivity?.gameType ?? null,
    profile.currentRoomCode ?? profile.currentActivity?.roomCode ?? null, profile.onlineStatus ?? null,
    profile.currentActivity?.startedAt ?? null]);
  const [response, setResponse] = useState(null), [loading, setLoading] = useState(false), [error, setError] = useState(""), [retry, setRetry] = useState(0), [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!socket || !targetId) return;
    const controller = new AbortController();
    let active = true;
    setLoading(true); setError("");
    profileRequest(socket, "profile:activity:get", { targetUserId: targetId }, { signal: controller.signal }).then(result => {
      if (!active) return;
      if (result.success) setResponse({ targetId, presenceKey, data: result });
      else if (result.code !== "CANCELLED") setError(result.error || "Не удалось обновить активность. Попробуйте ещё раз.");
    }).catch(() => { if (active) setError("Не удалось обновить активность. Проверьте соединение и повторите попытку."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [socket, targetId, presenceKey, retry]);
  // An old room's fetched snapshot must never override newer presence, even
  // before the effect runs or when refreshing the new activity fails.
  const data = response?.targetId === targetId && response.presenceKey === presenceKey ? response.data : null;
  const playing = currentActivity(profile, data ? data.currentActivity : profile.currentActivity, isSelf, now);
  const history = recentActivity(data?.recentActivities || profile.recentActivities || [], now);
  const joinPath = playing?.canJoin ? socialGamePath(playing.gameType, playing.roomCode) : null;
  const elapsed = playing?.elapsedSeconds !== null ? activityDuration(playing?.elapsedSeconds) : null;

  return <div className="pc-profile-activity pc-activity-feed" aria-busy={loading}>
    <section className="pc-activity-feed__section" aria-labelledby={`pc-current-activity-${targetId}`}>
      <h2 id={`pc-current-activity-${targetId}`}>Текущая активность</h2>
      {playing ? <article className={`pc-activity-now pc-activity-now--${playing.gameType || "other"}`}>
        <div className="pc-activity-now__main"><ActivityCover activity={playing} current /><div className="pc-activity-now__copy">
          <p className="pc-activity-now__status"><span aria-hidden="true" />Играет сейчас</p>
          <h3>{playing.title}</h3>
          <p className="pc-activity-now__detail">{playing.known ? "PartyChaos" : "Игра"}{elapsed ? ` · ${elapsed}` : ""}</p>
          {playing.roomCode && <p className="pc-activity-now__room">Комната <strong>{playing.roomCode}</strong></p>}
        </div></div>
        {joinPath && <button type="button" className="pc-activity-now__join" onClick={() => navigate(joinPath)}><ProfileIcon name="games" size={17} />Присоединиться<ProfileIcon name="arrow" size={16} /></button>}
      </article> : <div className="pc-activity-idle"><ProfileIcon name="games" size={25} /><p>{isSelf ? "Сейчас вы не в игре" : "Сейчас не играет"}</p><span>{isSelf ? "Начните партию — она появится здесь." : "Текущая игра появится здесь, когда игрок присоединится к партии."}</span></div>}
    </section>

    <section className="pc-activity-feed__section" aria-labelledby={`pc-recent-activity-${targetId}`}>
      <div className="pc-activity-feed__heading"><h2 id={`pc-recent-activity-${targetId}`}>Недавняя активность</h2><p>За последние 30 дней</p></div>
      {error && <div className="pc-activity-feed__error" role="alert"><p>{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>Повторить загрузку</button></div>}
      {loading && !history.length && <p className="pc-activity-feed__loading" role="status">Загружаем историю игр…</p>}
      {history.length ? <ul className="pc-activity-history">{history.map(activity => <li key={activity.key} className="pc-activity-history__item">
        <ActivityCover activity={activity} /><div className="pc-activity-history__copy"><h3>{activity.title}</h3><div className="pc-activity-history__meta">
          <time dateTime={activity.playedAt} title={new Date(activity.playedAt).toLocaleString("ru-RU")}><ProfileIcon name="games" size={13} />{relativeActivityTime(activity.playedAt, now)}</time>
          {activity.hasDuration && activity.totalDurationSeconds > 0 && <span><ProfileIcon name="clock" size={13} />{activityDuration(activity.totalDurationSeconds)}</span>}
          {activity.sessionsCount > 1 && <span>{activitySessionCount(activity.sessionsCount)}</span>}
        </div></div>
      </li>)}</ul> : !loading && <div className="pc-activity-history-empty"><ProfileIcon name="clock" size={26} /><p>Пока нет недавних игр</p><span>{isSelf ? "После завершения партии история появится здесь." : "Здесь появятся завершённые игровые сеансы за последние 30 дней."}</span></div>}
    </section>
  </div>;
}
