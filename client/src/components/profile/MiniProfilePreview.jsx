import { ProfileIdentity, ProfileIcon, normalizeProfile } from "./ProfilePrimitives";
import { AchievementStrip } from "./ProfileAchievements";
import { MiniActivity, MiniGameCollection } from "./MiniProfileContent";
import { profileWidgets } from "./boardModel";
import "./ProfileFull.css";
import "./MiniProfile.css";

export default function MiniProfilePreview({ profile: source }) {
  const profile = normalizeProfile(source);
  const collectionVisible = profileWidgets(profile.widgets).some(widget => widget.type === "favorite_games" && widget.isVisible);
  return <div className="pc-profile pc-mini pc-mini--card pc-mini-preview" aria-label="Предпросмотр мини-профиля">
    <ProfileIdentity profile={profile} compact statusBubble showPresence={false}>
      <AchievementStrip achievements={profile.achievements?.featured} total={profile.achievements?.total || 0} badgesOnly showEmpty />
    </ProfileIdentity>
    <div className="pc-mini__body">
      {profile.biography && profile.biography !== profile.bio && <p className="pc-mini-about">{profile.biography}</p>}
      {profile.discordUsername && <p className="pc-mini-contact"><ProfileIcon name="discord" size={15} />{profile.discordUsername}</p>}
      <MiniGameCollection collection={profile.gameCollection ?? (collectionVisible ? profile.favoriteGames || [] : [])} />
      <MiniActivity profile={profile} />
    </div>
  </div>;
}
