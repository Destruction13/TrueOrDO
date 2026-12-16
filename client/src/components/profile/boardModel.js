export const boardWidgets = [
  {
    type: "current_games",
    key: "currentGames",
    list: "current",
    title: "Текущие игры",
    limit: 5,
  },
  {
    type: "favorite_games",
    key: "favoriteGames",
    list: "favorite",
    title: "Мои любимые игры",
    limit: 8,
  },
  {
    type: "favorite_game",
    key: "favoriteGame",
    list: "featured",
    title: "Любимая игра",
    limit: 1,
  },
  {
    type: "wishlist",
    key: "wishlistGames",
    list: "wishlist",
    title: "Вишлист предметов",
    limit: 4,
  },
  { type: "achievements", title: "Достижения" },
  { type: "stats", title: "Статистика" },
];

export function profileWidgets(saved = []) {
  const known = new Set(boardWidgets.map((widget) => widget.type));
  const seen = new Set();
  const result = [...saved]
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .filter(
      (widget) =>
        known.has(widget.type) &&
        !seen.has(widget.type) &&
        seen.add(widget.type),
    )
    .map((widget) => ({ ...widget, isVisible: widget.isVisible !== false }));
  for (const [index, widget] of boardWidgets.entries()) {
    if (!seen.has(widget.type))
      result.push({
        type: widget.type,
        isVisible: !saved.length && (index < 3 || widget.type === "achievements"),
        settings: {},
      });
  }
  return result;
}

// Move the existing objects, so tags, comments and widget settings travel with them.
// Unknown IDs (including a drop outside this list) deliberately leave it untouched.
export function reorderProfileItems(items, activeId, overId, key = "id") {
  if (activeId == null || overId == null) return items;
  const from = items.findIndex((item) => String(item[key]) === String(activeId));
  const to = items.findIndex((item) => String(item[key]) === String(overId));
  if (from < 0 || to < 0 || from === to) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function reorderVisibleWidgets(widgets, activeId, overId) {
  const visible = widgets.filter((widget) => widget.isVisible);
  const reordered = reorderProfileItems(visible, activeId, overId, "type");
  if (reordered === visible) return widgets;
  let index = 0;
  return widgets.map((widget) => widget.isVisible ? reordered[index++] : widget);
}

export function withProfileOrder(items) {
  return items.map((item, sortOrder) => ({ ...item, sortOrder }));
}

export const experienceTags = {
  amateur: "Учусь играть",
  experienced: "Есть опыт",
  expert: "Знаю все ходы",
  better_than_you: "Ищу соперника",
};
export const ratingTags = {
  cant_stop: "Не оторваться",
  love: "Люблю эту игру",
  like_many: "Нравится",
  hate_many: "Не моё",
  ragequit: "Сложные отношения",
};
export const searchTags = {
  looking_group: "Ищу компанию",
  want_to_play: "Хочу поиграть",
  need_tips: "Нужен совет",
  can_teach: "Могу научить",
  want_discuss: "Хочу обсудить",
};

const tagSymbols = {
  amateur: "🌱", experienced: "🎯", expert: "🧠", better_than_you: "⚔️",
  cant_stop: "🔥", love: "💜", like_many: "👍", hate_many: "👎", ragequit: "🌩️",
  looking_group: "👥", want_to_play: "🎮", need_tips: "💡", can_teach: "🎓", want_discuss: "💬",
};

export function gameTagEntries(tags = {}) {
  const rating = Array.isArray(tags.rating)
    ? tags.rating
    : tags.rating
      ? [tags.rating]
      : [];
  return [
    ["experience", tags.experience, experienceTags[tags.experience]],
    ...rating.map((id) => ["rating", id, ratingTags[id]]),
    ...(tags.search || []).map((id) => ["search", id, searchTags[id]]),
  ].filter(([, , label]) => label).map(([group, id, label]) => ({ group, id, label, symbol: tagSymbols[id] }));
}

export function gameTagLabels(tags = {}) {
  return gameTagEntries(tags).map((tag) => tag.label);
}

export function gameTagSymbol(id) {
  return tagSymbols[id];
}

export function toggleGameTag(tags, group, id) {
  const options = { experience: experienceTags, rating: ratingTags, search: searchTags };
  if (!options[group]?.[id]) return tags;
  if (group === "experience") return { ...tags, experience: tags.experience === id ? null : id };
  const selected = Array.isArray(tags[group]) ? tags[group] : tags[group] ? [tags[group]] : [];
  return { ...tags, [group]: selected.includes(id) ? selected.filter((value) => value !== id) : [...new Set([...selected, id])] };
}
