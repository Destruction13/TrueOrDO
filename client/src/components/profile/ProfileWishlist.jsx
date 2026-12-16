import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getCosmeticWishlist, saveCosmeticWish } from "../../api/auth";
import { ProfileIcon } from "./ProfilePrimitives";
import AvatarFrame from "../ui/AvatarFrame";
import StyledNickname from "../ui/StyledNickname";

export default function ProfileWishlist({ profile, isSelf }) {
  const [items, setItems] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    getCosmeticWishlist(profile.id)
      .then((data) => {
        if (active) setItems(data.items);
      })
      .catch((error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
    };
  }, [profile.id]);
  return (
    <section className="pc-wishlist">
      <h2>Вишлист предметов</h2>
      <p className="pc-hint">
        Рамки, оформление никнейма и эффекты, которые хочется добавить в
        коллекцию.
      </p>
      {error && (
        <p className="pc-error" role="alert">
          {error}
        </p>
      )}
      {items === null && !error ? (
        <div
          className="pc-collection-skeleton"
          role="status"
          aria-label="Загружаем вишлист"
        />
      ) : items?.length ? (
        <div className="pc-cosmetics">
          {items.map((item) => (
            <article
              className="pc-cosmetic"
              key={`${item.itemType}:${item.itemId}`}
            >
              <div className="pc-cosmetic__preview">
                {item.itemType === "frame" ? (
                  <AvatarFrame frameSlug={item.slug} size="m">
                    <span className="pc-avatar pc-avatar--fallback">
                      {profile.nickname?.[0]}
                    </span>
                  </AvatarFrame>
                ) : (
                  <StyledNickname
                    name={profile.nickname}
                    customization={
                      item.itemType === "gradient"
                        ? {
                            nicknameColorType: "gradient",
                            nicknameGradient: item,
                          }
                        : item.itemType === "glow"
                          ? { nicknameGlow: item }
                          : { nicknameEffect: item }
                    }
                  />
                )}
              </div>
              <strong>{item.name}</strong>
              <small>
                {
                  {
                    frame: "Рамка",
                    gradient: "Никнейм",
                    glow: "Свечение",
                    effect: "Эффект",
                  }[item.itemType]
                }
              </small>
              {isSelf && (
                <button
                  type="button"
                  className="pc-text-button"
                  onClick={async () => {
                    try {
                      await saveCosmeticWish(item.itemType, item.itemId, false);
                      setItems((list) => list.filter((row) => row !== item));
                    } catch (error) {
                      setError(error.message);
                    }
                  }}
                >
                  Убрать из вишлиста
                </button>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="pc-widget__empty">
          <ProfileIcon name="sparkle" size={32} />
          <p>
            {isSelf
              ? "Сохраните понравившийся предмет в разделе «Оформление»."
              : "В этом вишлисте пока нет предметов."}
          </p>
          {isSelf && (
            <Link to="/profile?tab=appearance" className="pc-button">
              Выбрать оформление
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
