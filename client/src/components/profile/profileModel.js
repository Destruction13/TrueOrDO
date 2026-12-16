export function canUseCosmetic(
  item,
  subscription,
  purchases = [],
  type = "frame",
  now = Date.now(),
) {
  if (!item || item.accessType === "free") return true;
  const active =
    (!subscription?.status || subscription.status.toLowerCase() === "active") &&
    (!subscription?.endDate || new Date(subscription.endDate).getTime() > now);
  const tier = active ? subscription?.tier?.toLowerCase() : null;
  if (item.accessType === "vip" && ["vip", "pro"].includes(tier)) return true;
  if (item.accessType === "pro" && tier === "pro") return true;
  return (
    item.accessType === "purchasable" &&
    purchases.some((p) => p.itemType === type && [item.slug, item.id].includes(p.itemId))
  );
}
export const appearanceFields = [
  "frameAll",
  "frameAlias",
  "frameCodenames",
  "frameTod",
  "frameEmotional",
  "nicknameColorType",
  "nicknameCustomColor",
  "nicknameGradientId",
  "nicknameGlowId",
  "nicknameEffectId",
];
export function appearanceChanges(draft, saved = {}) {
  return Object.fromEntries(
    appearanceFields
      .filter((key) => (draft[key] ?? null) !== (saved[key] ?? null))
      .map((key) => [key, draft[key] ?? null]),
  );
}

export function profileLoadFailure(result = {}) {
  if (result.code === "PROFILE_NOT_FOUND") {
    return {
      title: "Профиль недоступен",
      description: "Карточка этого игрока больше недоступна.",
      canRetry: false,
    };
  }
  return {
    title: "Не удалось загрузить профиль",
    description: "Проверьте соединение и попробуйте ещё раз.",
    canRetry: true,
  };
}

export function placeCompanionProfile(anchor, card, viewport) {
  const inset = 12, gap = 12;
  const fitsLeft = anchor.left - card.width - gap >= inset;
  const fitsRight = anchor.right + gap + card.width <= viewport.width - inset;
  const placement = fitsLeft ? "left" : fitsRight ? "right" : "overlay";
  const left = fitsLeft ? anchor.left - gap - card.width : fitsRight ? anchor.right + gap : (viewport.width - card.width) / 2;
  return {
    placement,
    left: Math.max(inset, Math.min(left, viewport.width - card.width - inset)),
    top: Math.max(inset, Math.min(anchor.top, viewport.height - card.height - inset)),
  };
}
