import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  getNicknameGradients,
  getNicknameGlows,
  getNicknameEffects,
  getFrames as fetchFrames,
  getCosmeticWishlist,
  saveCosmeticWish,
} from "../../api/auth";
import AvatarFrame from "../ui/AvatarFrame";
import StyledNickname from "../ui/StyledNickname";
import { ProfileIcon } from "./ProfilePrimitives";
import MiniProfilePreview from "./MiniProfilePreview";
import { canUseCosmetic, appearanceChanges } from "./profileModel";

let appearanceCatalog, appearancePending;
export function preloadAppearance() {
  if (appearanceCatalog) return Promise.resolve(appearanceCatalog);
  if (!appearancePending) appearancePending = Promise.all([fetchFrames(),getNicknameGradients(),getNicknameGlows(),getNicknameEffects()]).then(([frames,gradients,glows,effects]) => {
    appearanceCatalog = {frame:frames.frames || frames || [],gradient:gradients.gradients||[],glow:glows.glows||[],effect:effects.effects||[]};
    return appearanceCatalog;
  }).finally(() => { appearancePending=null; });
  return appearancePending;
}

export default function ProfileAppearance({ profile } = {}) {
  const {
    user,
    customization,
    getFrames,
    updateCustomization,
    subscription,
    purchases,
  } = useAuth();
  const [catalog, setCatalog] = useState(appearanceCatalog),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false),
    [draft, setDraft] = useState(customization || {}),
    [category, setCategory] = useState("frame"),
    [scope, setScope] = useState("frameAll"),
    [ownedOnly, setOwnedOnly] = useState(false);
  const [wishes, setWishes] = useState([]), [wishBusy, setWishBusy] = useState(false);
  useEffect(() => { let active=true; getCosmeticWishlist(user.id).then(data=>{if(active)setWishes(data.items);}).catch(()=>{}); return()=>{active=false;}; },[user.id]);
  useEffect(() => {
    setDraft(customization || {});
  }, [customization]);
  const load = async () => {
    setError("");
    try {
      setCatalog(await preloadAppearance());
    } catch (e) {
      setError(e.message || "Не удалось загрузить оформление.");
    }
  };
  useEffect(() => {
    let active = true;
    preloadAppearance()
      .then(catalog => {
        if (active) setCatalog(catalog);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [getFrames]);
  const field =
    category === "frame"
      ? scope
      : category === "gradient"
        ? "nicknameGradientId"
        : category === "glow"
          ? "nicknameGlowId"
          : "nicknameEffectId";
  const changes = appearanceChanges(draft, customization),
    changed = Object.keys(changes).length > 0;
  const locked = Object.entries(changes).some(([key, value]) => {
    if (!value || !catalog) return false;
    const type = key.startsWith("frame")
      ? "frame"
      : key === "nicknameGradientId"
        ? "gradient"
        : key === "nicknameGlowId"
          ? "glow"
          : key === "nicknameEffectId"
            ? "effect"
            : null;
    return (
      type &&
      !canUseCosmetic(
        catalog[type]?.find(
          (item) => (type === "frame" ? item.slug : item.id) === value,
        ),
        subscription,
        purchases,
        type,
      )
    );
  });
  const select = (item) => {
    setSaved(false);
    setError("");
    const value = item ? (category === "frame" ? item.slug : item.id) : null;
    setDraft((current) => ({
      ...current,
      [field]: value,
      ...(category === "gradient"
        ? {
            nicknameColorType: item ? "gradient" : "basic",
            nicknameGradient: item ? { cssValue: item.cssValue } : null,
          }
        : category === "glow"
          ? { nicknameGlow: item ? { cssValue: item.cssValue } : null }
          : category === "effect"
            ? {
                nicknameEffect: item
                  ? { component: item.component, config: item.config }
                  : null,
              }
            : {}),
    }));
  };
  const scopeGames = {
    frameAll: "all",
    frameAlias: "alias",
    frameCodenames: "codenames",
    frameTod: "tod",
    frameEmotional: "emotional",
  };
  const list = (catalog?.[category] || []).filter(
    (item) =>
      (category !== "frame" ||
        item.game === "all" ||
        item.game === scopeGames[scope] || scope === 'frameTod' && ['truthOrDare','truth-or-dare'].includes(item.game)) &&
      (!ownedOnly || canUseCosmetic(item, subscription, purchases, category)),
  );
  return (
    <div className="pc-appearance">
      <div className="pc-appearance__controls">
        <div className="pc-section__head">
          <div>
            <h2>Соберите свой образ</h2>
            <p>Примеряйте оформление перед сохранением.</p>
          </div>
        </div>
        <div className="pc-tabs pc-tabs--small" aria-label="Тип оформления">
          {[
            { id: "frame", name: "Рамки" },
            { id: "gradient", name: "Никнейм" },
            { id: "glow", name: "Свечение" },
            { id: "effect", name: "Эффекты" },
          ].map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={category === item.id}
              onClick={() => setCategory(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
        <div className="pc-appearance__filters">
          {category === "frame" && (
            <div className="pc-scope-tiles" role="group" aria-label="Где показывать рамку">
                {Object.entries({
                  frameAll: "Везде",
                  frameAlias: "Alias",
                  frameCodenames: "Codenames",
                  frameTod: "Правда или действие",
                  frameEmotional: "Эмоциональный интеллект",
                }).map(([key, name]) => (
                  <button type="button" key={key} aria-pressed={scope===key} onClick={()=>setScope(key)}>
                    {name}
                  </button>
                ))}
            </div>
          )}
          <label className="pc-check">
            <input
              type="checkbox"
              checked={ownedOnly}
              onChange={(e) => setOwnedOnly(e.target.checked)}
            />
            Доступные мне
          </label>
        </div>
        {category === "gradient" && (
          <label className="pc-color-choice">
            Свой цвет
            <input
              type="color"
              value={draft.nicknameCustomColor || "#263147"}
              onChange={(e) => {
                setDraft((p) => ({
                  ...p,
                  nicknameColorType: "custom",
                  nicknameCustomColor: e.target.value,
                  nicknameGradientId: null,
                  nicknameGradient: null,
                }));
                setSaved(false);
              }}
            />
          </label>
        )}
        {!catalog && !error ? (
          <div className="pc-collection-skeleton" role="status" aria-label="Загружаем коллекцию"/>
        ) : (
          catalog && (
            <div className="pc-cosmetics">
              <button
                type="button"
                className="pc-cosmetic is-available"
                aria-pressed={
                  !draft[field] &&
                  (category !== "gradient" ||
                    draft.nicknameColorType === "basic")
                }
                onClick={() => select(null)}
              >
                <span className="pc-cosmetic__preview">
                  <ProfileIcon
                    name={category === "frame" ? "user" : "palette"}
                    size={32}
                  />
                </span>
                <strong>Без оформления</strong>
                <small>Базовый</small>
              </button>
              {list.map((item) => {
                const accessible = canUseCosmetic(
                    item,
                    subscription,
                    purchases,
                    category,
                  ),
                  selected =
                    draft[field] ===
                    (category === "frame" ? item.slug : item.id);
                return (
                  <button
                    type="button"
                    key={item.id || item.slug}
                    className={`pc-cosmetic ${accessible?'is-available':'is-locked'}`}
                    aria-pressed={selected}
                    onClick={() => select(item)}
                  >
                    <span className="pc-cosmetic__preview">
                      {category === "frame" ? (
                        <AvatarFrame size="m" frameSlug={item.slug}>
                          {user.avatarUrl ? (
                            <img
                              className="pc-avatar"
                              src={user.avatarUrl}
                              alt=""
                            />
                          ) : (
                            <span className="pc-avatar pc-avatar--fallback">
                              {user.nickname?.[0]}
                            </span>
                          )}
                        </AvatarFrame>
                      ) : (
                        <StyledNickname
                          name={user.nickname || "Никнейм"}
                          customization={
                            category === "gradient"
                              ? {
                                  nicknameColorType: "gradient",
                                  nicknameGradient: { cssValue: item.cssValue },
                                }
                              : category === "glow"
                                ? { nicknameGlow: { cssValue: item.cssValue } }
                                : {
                                    nicknameEffect: {
                                      component: item.component,
                                      config: item.config,
                                    },
                                  }
                          }
                        />
                      )}
                    </span>
                    <strong>{item.name}</strong>
                    <small>
                      {accessible ? (
                      <><ProfileIcon name="check" size={12}/>Доступно</>
                      ) : (
                        <>
                          <ProfileIcon name="lock" size={12} />
                          {item.accessType === "purchasable"
                            ? "Предмет коллекции"
                            : item.accessType?.toUpperCase()}
                        </>
                      )}
                    </small>
                  </button>
                );
              })}
            </div>
          )
        )}
        {error && (
          <p className="pc-error" role="alert">
            {error}
            {!catalog && (
              <button
                className="pc-button pc-button--quiet"
                type="button"
                onClick={load}
              >
                Повторить
              </button>
            )}
          </p>
        )}
        <div className="pc-savebar">
          <div>
            {locked ? (
              <p>
                Это примерка. Для сохранения нужен доступ к выбранному предмету.
              </p>
            ) : (
              <p role="status">
                {saved
                  ? "Оформление сохранено"
                  : changed
                    ? "Есть несохранённые изменения"
                    : "Так вас видят другие игроки"}
              </p>
            )}
          </div>
          <button
            className="pc-button"
            type="button"
            disabled={busy || !changed}
            onClick={() => {
              setDraft(customization || {});
              setSaved(false);
            }}
          >
            Сбросить
          </button>
          <button
            className="pc-button pc-button--primary"
            type="button"
            disabled={busy || !changed || locked}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await updateCustomization(changes);
                setSaved(true);
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Сохраняем…" : "Применить"}
          </button>
        </div>
      </div>
      {catalog && draft[field] && <div className="pc-wish-action"><button type="button" className="pc-button" disabled={wishBusy} onClick={async()=>{const itemId=draft[field], saved=!wishes.some(item=>item.itemType===category&&item.itemId===itemId);setWishBusy(true);try{await saveCosmeticWish(category,itemId,saved);setWishes(list=>saved?[...list,{itemType:category,itemId}]:list.filter(item=>!(item.itemType===category&&item.itemId===itemId)));}catch(error){setError(error.message);}finally{setWishBusy(false);}}}><ProfileIcon name="sparkle" size={16}/>{wishes.some(item=>item.itemType===category&&item.itemId===draft[field])?'В вишлисте · убрать':'Добавить в вишлист'}</button></div>}
      <aside className="pc-preview">
        <span className="pc-preview__label">Предпросмотр профиля</span>
        <MiniProfilePreview
          profile={{
            ...profile,
            ...user,
            onlineStatus: profile?.onlineStatus || user.onlineStatus || "offline",
            customization: draft,
            frameSlug: category === "frame" ? draft[scope] : draft.frameAll,
          }}
        />
        <p>Рамка и оформление имени появятся в карточках и игровых комнатах.</p>
        {changed && (
          <span className="pc-preview__draft">Примерка · ещё не сохранено</span>
        )}
      </aside>
    </div>
  );
}
