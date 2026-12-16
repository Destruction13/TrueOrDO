// Generate a portable review artifact from the same catalogue and badge component
// used by the app. It never connects to a database or modifies earned rewards.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transformSync } = require('esbuild');
const { ACHIEVEMENT_CATALOG, GAME_TITLES } = require('../server/src/game/achievements/catalog');
const { tierDefinitions } = require('../server/src/game/achievements/progression');

const root = path.resolve(__dirname, '..');
const profile = path.join(root, 'client/src/components/profile');
const badgeModule = { exports: {} };
vm.runInNewContext(transformSync(fs.readFileSync(path.join(profile, 'AchievementBadge.jsx'), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
  module: badgeModule, exports: badgeModule.exports,
  require: name => name.endsWith('.css') ? {} : require(name),
});
const { AchievementBadge, achievementRarities } = badgeModule.exports;
const escape = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const picture = slug => {
  const file = path.join(root, 'client/public/illustrations/achievements', `${slug}.webp`);
  if (!fs.existsSync(file)) throw new Error(`Missing illustration: ${slug}`);
  return `data:image/webp;base64,${fs.readFileSync(file).toString('base64')}`;
};
const groups = [...Object.entries(GAME_TITLES), [null, 'Общие достижения']];
const sections = groups.map(([gameType, title]) => `<section><h2>${title}</h2><div class="gallery">${ACHIEVEMENT_CATALOG.filter(row => row.gameType === gameType).map(row => {
  const tiers = tierDefinitions(row);
  const badge = renderToStaticMarkup(React.createElement(AchievementBadge, { achievement: row, className: 'catalog-art' }))
    .replace(/src="[^"]+"/, () => `src="${picture(row.slug)}"`);
  return `<article class="pc-achievement-entry">${badge}<div><h3>${escape(row.name)}</h3><p>${escape(tiers[0].description)}</p><ol>${tiers.map(tier => `<li><b>${escape(achievementRarities[tier.rarity])}</b><span>${escape(tier.target)}${tiers.length > 1 ? ' · цель' : ''}</span><strong>+${tier.xpReward} XP</strong></li>`).join('')}</ol></div></article>`;
}).join('')}</div></section>`).join('');
const rarities = ['common', 'rare', 'epic', 'heroic', 'legendary'];
const rarityMarks = rarities.map((rarity, i) => {
  const mark = renderToStaticMarkup(React.createElement(AchievementBadge, { achievement: { rarity, icon: '/illustrations/achievements/social-newcomer.webp' }, className: 'catalog-art' }))
    .replace(/src="[^"]+"/, () => `src="${picture('social-newcomer')}"`);
  return `<div class="pc-achievement-tile">${mark}<strong>${achievementRarities[rarity]}</strong><span>+${[10, 25, 50, 100, 200][i]} XP</span></div>`;
}).join('');
const css = fs.readFileSync(path.join(profile, 'AchievementBadge.css'), 'utf8');
const html = `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Достижения — PartyChaos</title><style>
@font-face{font-family:Nunito;src:url(../client/public/fonts/landing/nunito-sans.woff2)}
*{box-sizing:border-box}body{margin:0;background:#e8f7f1;color:#263147;font:16px/1.5 Nunito,system-ui,sans-serif}main{max-width:1220px;margin:auto;padding:36px 24px}h1{font-size:34px;line-height:1.2;margin:0 0 12px}h2{margin:40px 0 20px;font-size:25px}h3{font-size:18px;line-height:1.3;margin:0 0 8px}p{max-width:75ch;color:#4a625c;margin:0 0 16px}.rarities{display:flex;flex-wrap:wrap;gap:24px;padding:24px 0}.rarities>div{display:grid;justify-items:center;gap:8px}.rarities span{font-variant-numeric:tabular-nums;color:#4a625c}.gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}article{display:flex;align-items:flex-start;gap:20px;padding:24px;background:#fffefa;border-radius:16px}article>div{flex:1;min-width:0}article p{font-size:14px}ol{padding:0;margin:0;list-style:none;font-size:12px}li{display:flex;gap:8px;padding:5px 0;border-top:1px solid #d8e5dc}li span{flex:1}li strong{white-space:nowrap}.catalog-art.pc-achievement-mark{width:104px;height:104px}.rarities .catalog-art.pc-achievement-mark{width:88px;height:88px}@media(max-width:700px){.gallery{grid-template-columns:1fr}main{padding:24px 16px}article{gap:14px;padding:18px}.catalog-art.pc-achievement-mark{width:76px;height:76px}h1{font-size:28px}}
${css}</style><main><h1>Достижения PartyChaos</h1><p>32 достижения для четырёх игр и аккаунта. 15 прогрессивных линий, 92 награды. Полная коллекция даёт 6 520 XP. Иллюстрация сохраняет сюжет, а редкость меняет рамку и эффекты.</p><div class="rarities">${rarityMarks}</div>${sections}</main></html>`;
const destination = path.join(root, 'work/achievement-catalog.html');
fs.mkdirSync(path.dirname(destination), { recursive: true });
fs.writeFileSync(destination, html);
console.log(destination);
