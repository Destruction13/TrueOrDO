import { useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useSocial } from "../social/SocialIntegration";
import AvatarFrame from "../ui/AvatarFrame";
import StyledNickname from "../ui/StyledNickname";
import MiniProfile from "./MiniProfile";

export default function AccountMenu({ className = "user-header__profile" }) {
  const { user, customization } = useAuth();
  const { socket } = useSocial();
  const ref = useRef(null);
  const [position, setPosition] = useState(null);
  if (!user) return null;
  return (
    <>
      <button
        ref={ref}
        type="button"
        className={className}
        aria-label={`Меню профиля: ${user.nickname || user.email}`}
        aria-haspopup="dialog"
        aria-expanded={Boolean(position)}
        onClick={() => {
          if (position) setPosition(null);
          else {
            const box = ref.current.getBoundingClientRect();
            setPosition({
              x: box.right,
              y: box.bottom + 10,
              placement: "below",
            });
          }
        }}
      >
        <AvatarFrame size="xs" frameSlug={customization?.frameAll}>
          {user.avatarUrl ? (
            <img className="user-header__avatar" src={user.avatarUrl} alt="" />
          ) : (
            <span className="user-header__avatar-placeholder">
              {(user.nickname || user.email)?.[0]?.toUpperCase()}
            </span>
          )}
        </AvatarFrame>
        <span className="user-header__name">
          <StyledNickname
            name={user.nickname || user.email}
            customization={customization}
          />
        </span>
      </button>
      {position && (
        <MiniProfile
          targetUserId={user.id}
          currentUserId={user.id}
          socket={socket}
          position={position}
          opener={ref.current}
          onClose={() => setPosition(null)}
        />
      )}
    </>
  );
}
