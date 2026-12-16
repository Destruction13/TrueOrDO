import { useEffect, useState } from "react";
import "./AchievementBadge.css";

export const achievementRarities = {
  common: "Обычное", rare: "Редкое", epic: "Эпическое", heroic: "Героическое",
  legendary: "Легендарное", secret: "Секретное",
};
const rarityOrder = ["common", "rare", "epic", "heroic", "legendary"];
export function getAchievementRarity(item) {
  return item.isProgressive && item.level > 0 ? rarityOrder[Math.min(4, item.level - 1)] : achievementRarities[item.rarity] ? item.rarity : "common";
}

function RarityFrame({ rarity }) {
  const outlines = {
    common: "M25 8H75Q92 8 92 25V75Q92 92 75 92H25Q8 92 8 75V25Q8 8 25 8Z",
    rare: "M30 6H70L94 30V70L70 94H30L6 70V30Z",
    epic: "M50 3 67 10 85 15 90 34 97 50 90 67 85 85 66 90 50 97 33 90 15 85 10 66 3 50 10 33 15 15 34 10Z",
    heroic: "M50 4 84 12 94 35 87 70 72 87 50 97 28 87 13 70 6 35 16 12Z",
    legendary: "M23 16 30 6 43 14 50 3 57 14 70 6 77 16 90 24 94 45 88 72 73 87 50 96 27 87 12 72 6 45 10 24Z",
    secret: "M50 4 72 12 90 30 96 50 88 72 70 90 50 96 28 88 10 70 4 50 12 28 30 10Z",
  };
  return <svg className="pc-achievement-frame" viewBox="0 0 100 100" fill="none" aria-hidden="true">
    <path className="pc-achievement-frame__base" d={outlines[rarity]} />
    {rarity !== "common" && <path className="pc-achievement-frame__edge" d={outlines[rarity]} />}
    {["epic", "heroic", "legendary", "secret"].includes(rarity) && <g className="pc-achievement-frame__spark"><path d="m89 4 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" /><path d="m8 74 1.5 4.5L14 80l-4.5 1.5L8 86l-1.5-4.5L2 80l4.5-1.5Z" /></g>}
    {rarity === "heroic" && <path className="pc-achievement-frame__ribbon" d="m24 79-6 19 15-5 9 6 4-10m30-10 6 19-15-5-9 6-4-10" />}
    {rarity === "legendary" && <path className="pc-achievement-frame__crown" d="m35 20-4-13 12 6L50 2l7 11 12-6-4 13Z" />}
  </svg>;
}

export function AchievementBadge({ achievement, className = "" }) {
  const candidate = achievement.imageUrl || achievement.icon;
  const source = typeof candidate === "string" && (/^https?:\/\//i.test(candidate) || /^\/(?!\/)/.test(candidate)) ? candidate : null;
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [source]);
  const rarity = getAchievementRarity(achievement);
  return <span className={`pc-achievement-mark pc-achievement-mark--${rarity}${achievement.locked ? " pc-achievement-mark--unearned" : ""} ${className}`} data-rarity={rarity} aria-hidden="true">
    <RarityFrame rarity={rarity} />
    {source && !failed ? <img src={source} alt="" draggable={false} loading="lazy" decoding="async" onError={() => setFailed(true)} /> : <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 3h8v6a4 4 0 0 1-8 0Zm0 2H4v3a4 4 0 0 0 5 4m7-7h4v3a4 4 0 0 1-5 4m-3 1v5m-5 3h10m-8 0v-3h6v3" /></svg>}
    <span className="pc-achievement-mark__glint" />
  </span>;
}

