import { useEffect, useState } from "react";
import { setFeaturedAchievements, getAllAchievements, getUserAchievements } from "../../api/auth";
import { ProfileIcon } from "./ProfilePrimitives";
import ProfileTooltip from "./ProfileTooltip";
import { useProfileBoardInteraction } from "./ProfileDrag";
import { AchievementBadge, achievementRarities, getAchievementRarity as rarityOf } from "./AchievementBadge";
export { AchievementBadge, achievementRarities } from "./AchievementBadge";
import "./ProfileSocial.css";
import "./AchievementSystem.css";

const rarityOrder = ["common", "rare", "epic", "heroic", "legendary"];
const SHOWCASE_LIMIT = 9;
const MINI_SHOWCASE_LIMIT = 3;
const categories = [["all", "Все"], ["alias", "Alias"], ["tod", "Правда или действие"],
  ["codenames", "Codenames"], ["emotional", "Эмоциональный интеллект"], ["account", "Аккаунт"]];
let achievementCatalog, achievementPending;

export function preloadAchievements() {
  if (achievementCatalog) return Promise.resolve(achievementCatalog);
  if (!achievementPending) achievementPending = getAllAchievements()
    .then(data => { achievementCatalog = data.achievements || []; return achievementCatalog; })
    .finally(() => { achievementPending = null; });
  return achievementPending;
}

function groupOf(item) {
  const game = item.gameType || ({ game_alias: "alias", game_tod: "tod", game_codenames: "codenames", game_emotional: "emotional" })[item.category];
  return game === "truth-or-dare" ? "tod" : categories.some(([key]) => key === game) ? game : "account";
}
function gameName(item) { return categories.find(([key]) => key === groupOf(item))?.[1] || "Аккаунт"; }
function positive(value) { return Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0; }
const number = value => positive(value).toLocaleString("ru-RU");

/** Keep catalogue metadata while overlaying only this user's earned state. */
export function mergeAchievementLibrary(catalog = [], owned = [], personal = null) {
  const userRows = personal || owned;
  const bySlug = new Map(userRows.map(item => [item.slug || item.id, item]));
  const library = catalog.map(item => {
    const row = bySlug.get(item.slug || item.id);
    const earned = row && !row.locked && row.level !== 0;
    return { ...item, ...row, locked: !earned, level: earned ? row.level || 1 : 0 };
  });
  const slugs = new Set(library.map(item => item.slug || item.id));
  return [...library, ...userRows.filter(item => !slugs.has(item.slug || item.id))];
}

export function hasUnearnedAchievementTiers(item) {
  if (item.hasUnearnedTiers !== undefined) return item.hasUnearnedTiers;
  if (item.locked || item.level === 0) return true;
  return Boolean(item.isProgressive && item.level < (item.tiers?.length || item.levels?.length || 5));
}

/** Move a saved slot without losing the relative order of the other slots. */
export function moveShowcaseAchievement(selection, slug, destination) {
  const index = selection.indexOf(slug);
  if (index < 0 || destination < 0 || destination >= selection.length || index === destination) return selection;
  const next = [...selection];
  next.splice(index, 1);
  next.splice(destination, 0, slug);
  return next;
}

function AchievementTile({ achievement, index, onOpen }) {
  const rarity = achievement ? rarityOf(achievement) : "common";
  const rarityLabel = achievementRarities[rarity];
  const label = achievement ? `${achievement.name}. ${rarityLabel}${achievement.isProgressive ? `. Ступень ${achievement.level || 1} из ${achievement.tiers?.length || 5}` : ""}` : `Пустое место ${index + 1}`;
  const Tag = onOpen ? "button" : "div";
  const tile = <Tag type={onOpen ? "button" : undefined} className={`pc-achievement-tile${achievement ? ` pc-achievement-tile--${rarity}` : " pc-achievement-tile--empty"}`} onClick={onOpen ? () => onOpen(achievement) : undefined} role={onOpen ? undefined : "img"} aria-label={`${label}${onOpen ? ". Открыть коллекцию достижений" : ""}`}>
    {achievement ? <AchievementBadge achievement={achievement} className="pc-achievement-tile__art" /> : <span className="pc-achievement-tile__art pc-achievement-tile__placeholder" aria-hidden="true"><ProfileIcon name="plus" size={26} /></span>}
    <strong className="pc-achievement-tile__name">{achievement?.name || "Не выбрано"}</strong>
    <span className="pc-achievement-tile__rarity">{achievement ? rarityLabel : `Место ${index + 1}`}</span>
  </Tag>;
  return <ProfileTooltip content={achievement ? <><strong>{achievement.name}</strong><span className="pc-achievement-hint__rarity">{rarityLabel}{achievement.isProgressive ? ` · Ступень ${achievement.level || 1}` : ""}</span><span className="pc-achievement-hint__description">{achievement.description}</span>{achievement.xpReward > 0 && <span className="pc-achievement-hint__rarity">+{number(achievement.xpReward)} XP за ступень</span>}</> : "Здесь можно показать достижение из коллекции"}>{tile}</ProfileTooltip>;
}

export function AchievementStrip({ achievements = [], total = 0, onOpen, badgesOnly = false, showEmpty = Boolean(onOpen), limit = MINI_SHOWCASE_LIMIT }) {
  const slotLimit = Math.max(1, Math.min(SHOWCASE_LIMIT, Math.trunc(limit) || MINI_SHOWCASE_LIMIT));
  const full = slotLimit > MINI_SHOWCASE_LIMIT;
  const featured = achievements.slice(0, slotLimit);
  if (!featured.length && !showEmpty) return null;
  const slots = showEmpty ? Array.from({ length: slotLimit }, (_, index) => featured[index] || null) : featured;
  return <div className={`pc-achievement-strip pc-achievement-strip--showcase${badgesOnly ? " pc-achievement-strip--badges" : ""}`} aria-label={`Витрина достижений. Всего получено: ${total}`}>
    {!badgesOnly && <div className="pc-achievement-strip__heading"><strong>Достижения</strong><span>Получено: {total}</span></div>}
    <div className={`pc-achievement-showcase${full ? " pc-achievement-showcase--full" : ""}`}>{slots.map((item, index) => full ? <div className="pc-achievement-showcase__slot" key={item?.slug || item?.id || `empty-${index}`}><span className={`pc-achievement-showcase__position${index < MINI_SHOWCASE_LIMIT ? " is-mini" : ""}`}>{index + 1}{index < MINI_SHOWCASE_LIMIT ? " · Мини-профиль" : " · Полный профиль"}</span><AchievementTile achievement={item} index={index} onOpen={onOpen} /></div> : <AchievementTile key={item?.slug || item?.id || `empty-${index}`} achievement={item} index={index} onOpen={onOpen} />)}</div>
  </div>;
}

function AchievementProgress({ item }) {
  const progress = item.progress;
  const maxed = progress?.isMaxed || (item.tiers?.length && item.level >= item.tiers.length);
  if (maxed) return <div className="pc-achievement-progress pc-achievement-progress--complete"><ProfileIcon name="check" size={14} /><span>{item.isProgressive ? "Все ступени пройдены" : "Достижение получено"}</span>{item.totalXpEarned > 0 && <b>{number(item.totalXpEarned)} XP получено</b>}</div>;
  const next = item.tiers?.[item.level || 0];
  const target = positive(progress?.target ?? next?.target);
  const current = positive(progress?.current);
  const previous = positive(progress?.previousTarget);
  const percent = progress ? Math.min(100, Math.max(0, (current - previous) / Math.max(1, target - previous) * 100)) : 0;
  const reward = item.nextTierXp ?? next?.xpReward ?? (item.locked ? item.xpReward : null);
  return <div className="pc-achievement-progress">
    <div className="pc-achievement-progress__labels"><span>{item.isProgressive ? item.level ? `До ступени ${item.level + 1}` : "Первая ступень" : "До достижения"}</span>{reward > 0 && <b>+{number(reward)} XP</b>}</div>
    {target > 0 && (progress ? <><div className="pc-achievement-progress__track" role="progressbar" aria-label={`Прогресс достижения «${item.name}»`} aria-valuemin={previous} aria-valuemax={target} aria-valuenow={Math.min(target, Math.max(previous, current))} aria-valuetext={`${number(current)} из ${number(target)}`}><span style={{ width: `${percent}%` }} /></div><div className="pc-achievement-progress__values"><span>{number(current)} / {number(target)}</span><span>Осталось {number(Math.max(0, target - current))}</span></div></> : <div className="pc-achievement-progress__values"><span>Цель: {number(target)}</span><span>Прогресс виден владельцу</span></div>)}
  </div>;
}

function AchievementEntry({ item, showRemaining = false }) {
  const tiers = item.tiers || [];
  const rarity = rarityOf(item);
  const earned = !item.locked && item.level !== 0;
  return <li className={`pc-achievement-entry pc-achievement-entry--${rarity}${earned ? " is-earned" : " is-unearned"}`}>
    <div className="pc-achievement-entry__main"><AchievementBadge achievement={item} className="pc-achievement-entry__art" /><div className="pc-achievement-entry__copy">
      <div className="pc-achievement-entry__title"><h3>{item.name}</h3><span className="pc-achievement-entry__state">{earned ? <ProfileIcon name="check" size={13} /> : <ProfileIcon name="lock" size={13} />}{earned ? item.isProgressive ? `${item.level} / ${tiers.length || 5}` : "Получено" : "Не получено"}</span></div>
      <div className="pc-achievement-entry__meta"><span>{gameName(item)}</span><span className={`pc-achievement-rarity-label pc-achievement-rarity-label--${rarity}`}>{achievementRarities[rarity]}</span></div>
      <p>{item.nextDescription && !item.progress?.isMaxed ? item.nextDescription : item.description}</p>
      <AchievementProgress item={item} />
    </div></div>
    {tiers.length > 1 && <details className="pc-achievement-tiers" open={showRemaining}><summary><span>Все ступени и награды{hasUnearnedAchievementTiers(item) ? ` · Осталось ${item.remainingTierCount ?? Math.max(0, tiers.length - (item.level || 0))}` : ""}</span><ProfileIcon name="down" size={14} /></summary><ol>{tiers.map((tier, index) => <li key={tier.level || index} className={item.level > index ? "is-earned" : "is-unearned"}>
      <span className={`pc-achievement-tier-dot pc-achievement-tier-dot--${tier.rarity || rarityOrder[index]}`}>{item.level > index ? <ProfileIcon name="check" size={12} /> : tier.level || index + 1}</span><div><strong>{achievementRarities[tier.rarity || rarityOrder[index]]}<em className="pc-achievement-tier-state">{item.level > index ? "Получена" : "Не получена"}</em></strong><span>{tier.description || `Цель: ${number(tier.target)}`}</span>{tier.target > 0 && <span className="pc-achievement-tier-target">Цель: {number(tier.target)}</span>}{tier.earnedAt && <span>Получено {new Date(tier.earnedAt).toLocaleDateString("ru-RU")}</span>}</div><b>+{number(tier.xpReward)} XP</b>
    </li>)}</ol><p className="pc-achievement-tiers__note">Опыт начисляется один раз за каждую пройденную ступень. Прогресс сохраняется.</p></details>}
    {earned && item.unlockedAt && <small className="pc-achievement-entry__date">{item.isProgressive ? "Впервые получено" : "Получено"} {new Date(item.unlockedAt).toLocaleDateString("ru-RU")}{item.isProgressive && item.level > 1 && item.leveledUpAt ? ` · Ступень ${item.level}: ${new Date(item.leveledUpAt).toLocaleDateString("ru-RU")}` : ""}</small>}
  </li>;
}

function RarityGuide() {
  const descriptions = { common: "Мятная рамка", rare: "Голубая огранка и блик", epic: "Сиреневая звезда и искры", heroic: "Коралловый щит и ленты", legendary: "Золотая корона и сияние" };
  return <details className="pc-achievement-guide"><summary><ProfileIcon name="sparkle" size={16} /><span>Как меняются достижения</span><ProfileIcon name="down" size={14} /></summary><p>Новая ступень повышает редкость значка и награду. Особые достижения выдаются за отдельный игровой результат.</p><ul>{rarityOrder.map(rarity => <li key={rarity}><AchievementBadge achievement={{ icon: "trophy", rarity }} /><div><strong>{achievementRarities[rarity]}</strong><span>{descriptions[rarity]}</span></div></li>)}</ul></details>;
}

function ShowcaseSelection({ all, selected, setSelected, blocked, busy }) {
  const selectedItems = selected.map(slug => all.find(item => item.slug === slug)).filter(Boolean);
  return <>
    <p>Выберите до 9 полученных достижений. Первые 3 видны в мини-профиле, все 9 — в полном профиле. Выбрано {selected.length}/9.</p>
    <ol className="pc-showcase-editor" aria-label="Порядок достижений на витрине">{Array.from({ length: SHOWCASE_LIMIT }, (_, index) => {
      const item = selectedItems[index];
      return <li key={item?.slug || `slot-${index}`} className={index < MINI_SHOWCASE_LIMIT ? "is-mini" : ""}>
        <span className="pc-showcase-editor__number" aria-hidden="true">{index + 1}</span>
        {item ? <AchievementBadge achievement={item} /> : <span className="pc-showcase-editor__empty" aria-hidden="true"><ProfileIcon name="plus" size={16} /></span>}
        <div className="pc-showcase-editor__name"><strong>{item?.name || "Свободное место"}</strong><span>{index < MINI_SHOWCASE_LIMIT ? "Мини-профиль и полный профиль" : "Полный профиль"}{item?.isProgressive ? ` · Ступень ${item.level || 1}` : ""}</span></div>
        {item && <div className="pc-showcase-editor__actions">
          {index >= MINI_SHOWCASE_LIMIT && <button type="button" className="pc-showcase-editor__pin" disabled={blocked} aria-label={`Показывать «${item.name}» в мини-профиле`} onClick={() => setSelected(current => moveShowcaseAchievement(current, item.slug, 0))}>В мини-профиль</button>}
          <button type="button" disabled={blocked || index === 0} aria-label={`Поднять «${item.name}» выше`} onClick={() => setSelected(current => moveShowcaseAchievement(current, item.slug, index - 1))}><ProfileIcon name="up" size={15} /></button>
          <button type="button" disabled={blocked || index === selectedItems.length - 1} aria-label={`Опустить «${item.name}» ниже`} onClick={() => setSelected(current => moveShowcaseAchievement(current, item.slug, index + 1))}><ProfileIcon name="down" size={15} /></button>
          <button type="button" disabled={blocked} aria-label={`Убрать «${item.name}» с витрины`} onClick={() => setSelected(current => current.filter(slug => slug !== item.slug))}><ProfileIcon name="close" size={15} /></button>
        </div>}
      </li>;
    })}</ol>
    <h4 className="pc-showcase-editor__choose">Добавить из полученных</h4>
    {all.map(item => <label key={item.slug || item.id} className="pc-achievement-choice"><input type="checkbox" checked={selected.includes(item.slug)} disabled={blocked || (!selected.includes(item.slug) && selected.length >= SHOWCASE_LIMIT)} onChange={event => setSelected(current => event.target.checked ? current.includes(item.slug) || current.length >= SHOWCASE_LIMIT ? current : [...current, item.slug] : current.filter(slug => slug !== item.slug))} /><AchievementBadge achievement={item} /><span><strong>{item.name}</strong><small>{achievementRarities[rarityOf(item)]}{item.isProgressive ? ` · Получена ступень ${item.level || 1}` : " · Получено"}</small></span></label>)}
    <button className="pc-button pc-button--primary" type="submit" disabled={blocked}>{busy ? "Сохраняем…" : "Сохранить витрину"}</button>
  </>;
}

export default function ProfileAchievements({ profile, isSelf = false, onUpdate, compact = false, showcaseLimit = SHOWCASE_LIMIT }) {
  const interaction = useProfileBoardInteraction();
  const savedAll = profile.achievements?.all || [];
  const savedFeatured = (profile.achievements?.featured || []).slice(0, SHOWCASE_LIMIT);
  const [editing, setEditing] = useState(false), [selected, setSelected] = useState(savedFeatured.map(item => item.slug)), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [catalog, setCatalog] = useState(achievementCatalog), [category, setCategory] = useState("all"), [personal, setPersonal] = useState(null), [status, setStatus] = useState("all"), [loading, setLoading] = useState(false), [loadError, setLoadError] = useState(""), [retry, setRetry] = useState(0);
  const personalRows = isSelf && !compact && personal?.profileId === profile.id ? personal.rows : null;
  const all = (personalRows || savedAll).filter(item => !item.locked && item.level !== 0);
  const featured = personalRows ? all.filter(item => item.isFeatured).sort((a, b) => (a.featuredOrder ?? Infinity) - (b.featuredOrder ?? Infinity)).slice(0, SHOWCASE_LIMIT) : savedFeatured;
  useEffect(() => { setSelected(featured.map(item => item.slug)); }, [profile.id, profile.achievements]);
  useEffect(() => {
    if (!isSelf || compact) return;
    const refresh = event => {
      if (!event.detail?.userId || event.detail.userId === profile.id) setRetry(value => value + 1);
    };
    window.addEventListener("pc:achievement-unlocked", refresh);
    return () => window.removeEventListener("pc:achievement-unlocked", refresh);
  }, [profile.id, isSelf, compact]);
  useEffect(() => {
    if (!isSelf || compact) return;
    let active = true;
    setLoading(true); setLoadError(""); setPersonal(null);
    Promise.all([preloadAchievements(), getUserAchievements()]).then(([library, mine]) => {
      if (!active) return;
      setCatalog(library);
      const rows = mine.all || mine.achievements || Object.values(mine.byCategory || {}).flat();
      setPersonal({ profileId: profile.id, rows });
    }).catch(() => { if (active) setLoadError("Не удалось загрузить прогресс. Проверьте соединение и повторите попытку."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [profile.id, profile.achievements, isSelf, compact, retry]);
  const viewedCatalog = profile.achievements?.catalog;
  const activeCatalog = isSelf && !compact ? catalog || viewedCatalog : viewedCatalog;
  const library = activeCatalog ? mergeAchievementLibrary(activeCatalog, all, personalRows) : all;
  const owned = library.filter(item => !item.locked && item.level !== 0);
  const shown = compact ? featured : library.filter(item => (category === "all" || groupOf(item) === category) && (status === "all" || (status === "earned" ? !item.locked && item.level !== 0 : hasUnearnedAchievementTiers(item))));
  const blocked = busy || Boolean(interaction.lock);
  return <div className={`pc-achievement-collection${compact ? " pc-achievement-collection--compact" : " pc-achievement-system"}`}>
    <div className="pc-achievement-collection__head"><p>{compact ? "Витрина достижений" : `Получено: ${owned.length}${activeCatalog ? ` из ${library.length}` : ""}`}</p>{isSelf && all.length > 0 && <button className="pc-text-button" type="button" disabled={blocked} aria-expanded={editing} onClick={() => { setEditing(!editing); setError(""); setSelected(featured.map(item => item.slug)); }}><ProfileIcon name="edit" size={15} />{editing ? "Отмена" : "Настроить витрину"}</button>}</div>
    {editing ? <form className="pc-achievement-picker" onSubmit={async event => {
      event.preventDefault(); if (busy) return;
      const release = interaction.acquire("achievement-showcase"); if (!release) return;
      setBusy(true); setError("");
      try {
        const selection = [...new Set(selected)].filter(slug => all.some(item => item.slug === slug && !item.locked && item.level !== 0)).slice(0, SHOWCASE_LIMIT);
        await setFeaturedAchievements(selection);
        const selectedItems = selection.map(slug => all.find(item => item.slug === slug)).filter(Boolean);
        onUpdate?.({ achievements: { ...profile.achievements, featured: selectedItems, miniFeatured: selectedItems.slice(0, MINI_SHOWCASE_LIMIT), all: all.map(item => ({ ...item, isFeatured: selection.includes(item.slug), featuredOrder: selection.indexOf(item.slug) })) } });
        if (personalRows) setPersonal({ profileId: profile.id, rows: personalRows.map(item => ({ ...item, isFeatured: selection.includes(item.slug), featuredOrder: selection.indexOf(item.slug) })) });
        setEditing(false);
      } catch (err) { setError(err.message || "Не удалось сохранить витрину. Попробуйте ещё раз."); }
      finally { setBusy(false); release(); }
    }}><ShowcaseSelection all={all} selected={selected} setSelected={setSelected} blocked={blocked} busy={busy} /></form>
    : compact && (shown.length || (isSelf && all.length)) ? <AchievementStrip achievements={featured} total={all.length} badgesOnly limit={showcaseLimit} showEmpty={showcaseLimit > MINI_SHOWCASE_LIMIT || isSelf} onOpen={isSelf ? () => { setSelected(featured.map(item => item.slug)); setEditing(true); } : undefined} />
    : !compact ? <><section className="pc-achievement-full-showcase" aria-label="Витрина полного профиля"><h3>Витрина</h3><p>Первые 3 достижения видны и в мини-профиле. Здесь — до 9 выбранных наград.</p><AchievementStrip achievements={featured} total={all.length} badgesOnly limit={SHOWCASE_LIMIT} showEmpty onOpen={isSelf && all.length ? () => { setSelected(featured.map(item => item.slug)); setEditing(true); } : undefined} /></section><RarityGuide /><nav className="pc-achievement-categories" aria-label="Категории достижений">{categories.map(([value, label]) => { const rows = library.filter(item => value === "all" || groupOf(item) === value); return <button type="button" key={value} aria-pressed={category === value} onClick={() => setCategory(value)}>{label}<span>{rows.filter(item => !item.locked && item.level !== 0).length}/{rows.length}</span></button>; })}</nav>
      <div className="pc-achievement-status" role="group" aria-label="Показывать достижения">{[["all", "Все"], ["earned", "Полученные"], ["locked", "Не полученные"]].map(([value, label]) => <button key={value} type="button" aria-pressed={status === value} onClick={() => setStatus(value)}>{label}</button>)}<span aria-live="polite">{shown.length} в списке</span></div>{status === "locked" && <p className="pc-achievement-filter-note">Здесь также показаны ещё не полученные ступени открытых достижений.</p>}
      {loadError && <div className="pc-achievement-load-error" role="alert"><p>{loadError}</p><button className="pc-text-button" type="button" onClick={() => setRetry(value => value + 1)}>Повторить загрузку</button></div>}
      {loading && !library.length ? <p className="pc-achievement-loading" role="status">Загружаем достижения…</p> : shown.length ? <ul className="pc-achievement-entries" aria-busy={loading}>{shown.map(item => <AchievementEntry key={item.slug || item.id} item={item} showRemaining={status === "locked"} />)}</ul> : <div className="pc-achievement-empty"><ProfileIcon name="trophy" size={28} /><p>{status === "earned" ? "Здесь появятся ваши победы" : "Нет достижений с такими фильтрами"}</p><span>{status === "earned" ? "Играйте, проходите ступени и собирайте опыт." : "Выберите другую игру или покажите все достижения."}</span></div>}</>
    : <div className="pc-achievement-empty"><ProfileIcon name="trophy" size={28} /><p>Достижений пока нет</p><span>{isSelf ? "Первое достижение откроется во время игры." : "Игрок ещё не добавил достижения на витрину."}</span></div>}
    {error && <p className="pc-error" role="alert">{error}</p>}
  </div>;
}
