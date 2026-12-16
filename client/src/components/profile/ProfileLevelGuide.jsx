import StyledNickname from "../ui/StyledNickname";
import { normalizeProfile, ProfileLevel, profileLevelStages } from "./ProfilePrimitives";
import "./ProfileLevelGuide.css";

export default function ProfileLevelGuide({ profile: source }) {
  const profile = normalizeProfile(source);
  return <aside className="pc-level-guide" aria-label="Как устроены уровни">
    <div className="pc-level-guide__heading">
      <h3>Ваш уровень</h3>
      <div className="pc-level-guide__identity">
        <StyledNickname name={profile.nickname} customization={profile.customization} />
        <ProfileLevel level={profile.level} />
      </div>
    </div>
    <p>За достижения начисляется XP. Каждые 100 XP повышают уровень на один.</p>
    <ul className="pc-level-guide__stages" aria-label="Оформление уровней">
      {profileLevelStages.map(stage => <li key={stage.min}>
        <ProfileLevel level={stage.min} />
        <strong>{stage.max ? `${stage.min}–${stage.max}` : `${stage.min}+`}</strong>
        <span>{stage.name}</span>
      </li>)}
    </ul>
    <small>С ростом уровня меняются форма, материал и эффекты значка рядом с ником.</small>
  </aside>;
}
