const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transformSync } = require('esbuild');
const directory = path.resolve(__dirname, '../../client/src/components/profile');
function load(file) {
  const module = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(path.join(directory, file), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, Date, setTimeout, clearTimeout,
    require: name => name.endsWith('.css') || name === './profileRequest' ? {} : name === 'react' ? { ...React, useLayoutEffect() {} } :
      name === './ProfileSubscriptionBadge' ? load('ProfileSubscriptionBadge.jsx') :
      name === './ProfileTooltip' ? { __esModule: true, default: ({ children }) => children } :
      name === '../ui/AvatarFrame' ? { __esModule: true, default: ({ children }) => React.createElement('div', null, children) } :
      name === '../ui/StyledNickname' ? { __esModule: true, default: ({ name }) => React.createElement('span', null, name) } : require(name),
  });
  return module.exports;
}
test('profile membership shows only a real active VIP or PRO subscription', () => {
  const { activeSubscriptionTier } = load('ProfileSubscriptionBadge.jsx');
  const now = Date.parse('2026-11-08T12:00:00Z');
  assert.equal(activeSubscriptionTier({ tier: 'VIP', status: 'active', endDate: '2026-12-01' }, now), 'vip');
  assert.equal(activeSubscriptionTier({ tier: 'pro', status: 'ACTIVE', endDate: '2026-12-01' }, now), 'pro');
  for (const subscription of [null, { tier: 'admin' }, { tier: 'PRO', status: 'canceled' }, { tier: 'VIP', endDate: '2026-01-01' }, { tier: 'VIP', endDate: 'invalid' }, { tier: 'PRO', startDate: '2027-01-01' }]) {
    assert.equal(activeSubscriptionTier(subscription, now), null);
  }
});
test('VIP crown and PRO crystal have distinct readable ornaments', () => {
  const Badge = load('ProfileSubscriptionBadge.jsx').default;
  const vip = renderToStaticMarkup(React.createElement(Badge, { subscription: { tier: 'VIP', status: 'active' } }));
  const pro = renderToStaticMarkup(React.createElement(Badge, { subscription: { tier: 'PRO', status: 'active' } }));
  assert.match(vip, /pc-membership--vip/); assert.match(vip, /Действующая подписка VIP/);
  assert.match(pro, /pc-membership--pro/); assert.match(pro, /Действующая подписка PRO/);
  assert.notEqual(vip.match(/pc-membership__material" d="([^"]+)/)[1], pro.match(/pc-membership__material" d="([^"]+)/)[1]);
  assert.equal(renderToStaticMarkup(React.createElement(Badge, { subscription: { tier: 'VIP', endDate: '2000-01-01' } })), '');
});
test('the shared profile identity renders membership in full and mini profiles', () => {
  const { ProfileIdentity } = load('ProfilePrimitives.jsx');
  for (const compact of [false, true]) {
    const html = renderToStaticMarkup(React.createElement(ProfileIdentity, { compact, profile: { nickname: 'Ася', subscription: { tier: 'PRO', status: 'active' } } }));
    assert.match(html, /Ася/); assert.match(html, /Действующая подписка PRO/);
    assert.match(html, /pc-identity__name/);
  }
});
