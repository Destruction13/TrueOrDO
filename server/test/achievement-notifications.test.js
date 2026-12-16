const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { transformSync } = require('esbuild');

/** Execute the real provider with commit-time effects and a controllable clock. */
async function createProviderHarness() {
  const hooks = [], listeners = new Map(), timers = new Map(), dispatched = [];
  let cursor = 0, dirty = true, pendingEffects = [], tree, clock = 0, timerId = 0;
  const dependenciesChanged = (previous, next) => !previous || !next || previous.length !== next.length || next.some((value, index) => !Object.is(value, previous[index]));
  const hooksReact = {
    ...React,
    useState(initial) {
      const slot = cursor++;
      if (!hooks[slot]) hooks[slot] = { value: typeof initial === 'function' ? initial() : initial };
      const hook = hooks[slot];
      return [hook.value, next => {
        const value = typeof next === 'function' ? next(hook.value) : next;
        if (!Object.is(value, hook.value)) { hook.value = value; dirty = true; }
      }];
    },
    useRef(initial) {
      const slot = cursor++;
      return (hooks[slot] ||= { current: initial });
    },
    useCallback(callback, dependencies) {
      const slot = cursor++;
      if (!hooks[slot] || dependenciesChanged(hooks[slot].dependencies, dependencies)) hooks[slot] = { callback, dependencies };
      return hooks[slot].callback;
    },
    useEffect(effect, dependencies) {
      const slot = cursor++;
      const previous = hooks[slot];
      if (previous && !dependenciesChanged(previous.dependencies, dependencies)) return;
      pendingEffects.push(() => {
        previous?.cleanup?.();
        hooks[slot] = { dependencies, cleanup: effect() };
      });
    },
  };
  const socket = {
    on(event, handler) { const handlers = listeners.get(event) || new Set(); handlers.add(handler); listeners.set(event, handlers); },
    off(event, handler) { listeners.get(event)?.delete(handler); },
    emit() {},
    disconnect() { return socket; },
    connect() { return socket; },
  };
  const api = {
    getMe: async () => ({ user: { id: 'owner', nickname: 'Игрок', level: 3, xp: 80 } }),
    getAuthConfig: async () => ({}),
    getCustomization: async () => ({ customization: null }),
    logout: async () => ({}),
  };
  function Toast() { return null; }
  const localStorage = new Map();
  const module = { exports: {} };
  const source = fs.readFileSync(path.resolve(__dirname, '../../client/src/context/AuthContext.jsx'), 'utf8');
  const transformed = transformSync(source, { loader: 'jsx', jsx: 'automatic', format: 'cjs', define: { 'import.meta.env': '{}' } }).code;
  vm.runInNewContext(transformed, {
    module, exports: module.exports,
    require: name => name === 'react' ? hooksReact : name === '../api/auth' ? api : name === 'socket.io-client' ? { io: () => socket } : name === '../components/auth/Achievements' ? { AchievementToast: Toast } : name === '../components/ui/ProfileBlockedModal' ? { __esModule: true, default: () => null } : require(name),
    console: { log() {}, error() {} },
    localStorage: { getItem: key => localStorage.get(key), setItem: (key, value) => localStorage.set(key, value) },
    setTimeout: (callback, delay) => { const id = ++timerId; timers.set(id, { callback, at: clock + delay }); return id; },
    clearTimeout: id => timers.delete(id),
    window: { dispatchEvent: event => { dispatched.push(event); return true; } },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
  });
  const Provider = module.exports.AuthProvider;
  function flush() {
    let renders = 0;
    while (dirty) {
      assert.ok(++renders < 30, 'provider effects must settle');
      dirty = false; cursor = 0; pendingEffects = [];
      tree = Provider({ children: null });
      const effects = pendingEffects;
      effects.forEach(effect => effect());
    }
  }
  function fire(event, data) { [...(listeners.get(event) || [])].forEach(listener => listener(data)); flush(); }
  function advance(milliseconds) {
    const end = clock + milliseconds;
    while (true) {
      const next = [...timers.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      clock = next[1].at; timers.delete(next[0]); next[1].callback(); flush();
    }
    clock = end;
  }
  const currentToast = () => React.Children.toArray(tree.props.children).find(child => child.type === Toast);
  const harness = {
    fire, advance, currentToast, dispatched,
    user: () => tree.props.value.user,
    setUser(user) { tree.props.value.setUser(user); flush(); },
    activeTimers: () => timers.size,
    dismiss() { currentToast()?.props.onClose(); flush(); },
    cleanup() { hooks.forEach(hook => hook.cleanup?.()); },
  };
  flush();
  // getMe and customization resolve between commits, as in the mounted provider.
  for (let i = 0; i < 6; i++) { await Promise.resolve(); flush(); }
  assert.equal(harness.user().id, 'owner');
  return harness;
}

const award = (slug, level = 1) => ({ slug, name: slug, level, xpReward: [10, 25, 50, 100, 200][level - 1] });

test('an arriving second unlock does not cancel the displayed achievement’s five-second lifetime', async t => {
  const provider = await createProviderHarness(); t.after(provider.cleanup);
  provider.fire('achievement:unlocked', { userId: 'owner', achievement: award('first', 2) });
  assert.equal(provider.currentToast().props.achievement.slug, 'first');
  provider.advance(2000);
  provider.fire('achievement:unlocked', { userId: 'owner', achievement: award('second', 3) });
  assert.equal(provider.currentToast().props.achievement.slug, 'first');
  assert.equal(provider.activeTimers(), 1);
  provider.advance(2999);
  assert.equal(provider.currentToast().props.achievement.slug, 'first');
  provider.advance(1);
  assert.equal(provider.currentToast().props.achievement.slug, 'second');
  assert.equal(provider.currentToast().props.achievement.xpReward, 50);
  provider.advance(5000);
  assert.equal(provider.currentToast(), undefined);
  assert.equal(provider.activeTimers(), 0);
});

test('foreign-user and malformed unlocks are ignored before either queueing or refreshing the collection', async t => {
  const provider = await createProviderHarness(); t.after(provider.cleanup);
  for (const payload of [undefined, {}, { achievement: award('missing-user') }, { userId: 'foreign', achievement: award('foreign') }, { userId: 'owner' }]) provider.fire('achievement:unlocked', payload);
  assert.equal(provider.currentToast(), undefined);
  assert.equal(provider.dispatched.length, 0);
  assert.equal(provider.activeTimers(), 0);
  provider.fire('achievement:unlocked', { userId: 'owner', achievement: award('mine') });
  assert.equal(provider.currentToast().props.achievement.slug, 'mine');
  assert.equal(provider.dispatched.length, 1);
  assert.equal(provider.dispatched[0].type, 'pc:achievement-unlocked');
  assert.equal(provider.dispatched[0].detail.userId, 'owner');
});

test('changing accounts clears the displayed achievement and queued unlocks and updates ownership filtering', async t => {
  const provider = await createProviderHarness(); t.after(provider.cleanup);
  provider.fire('achievement:unlocked', { userId: 'owner', achievement: award('old-current') });
  provider.fire('achievement:unlocked', { userId: 'owner', achievement: award('old-queued') });
  provider.setUser({ id: 'next-owner', nickname: 'Другой игрок' });
  assert.equal(provider.currentToast(), undefined);
  assert.equal(provider.activeTimers(), 0);
  provider.advance(10000);
  assert.equal(provider.currentToast(), undefined);
  provider.fire('achievement:unlocked', { userId: 'owner', achievement: award('stale-event') });
  assert.equal(provider.currentToast(), undefined);
  provider.fire('achievement:unlocked', { userId: 'next-owner', achievement: award('new-owner') });
  assert.equal(provider.currentToast().props.achievement.slug, 'new-owner');
  provider.setUser(null);
  assert.equal(provider.currentToast(), undefined);
  assert.equal(provider.activeTimers(), 0);
});

test('dismissing an achievement advances its queue without letting the canceled timer dismiss the next one', async t => {
  const provider = await createProviderHarness(); t.after(provider.cleanup);
  provider.fire('achievement:unlocked', { userId: 'owner', achievement: award('first') });
  provider.advance(2000);
  provider.fire('achievement:unlocked', { userId: 'owner', achievement: award('second') });
  provider.dismiss();
  assert.equal(provider.currentToast().props.achievement.slug, 'second');
  provider.advance(3000);
  assert.equal(provider.currentToast().props.achievement.slug, 'second');
  provider.advance(2000);
  assert.equal(provider.currentToast(), undefined);
});

test('server level updates merge into the user without losing identity or interrupting the achievement timer', async t => {
  const provider = await createProviderHarness(); t.after(provider.cleanup);
  provider.fire('achievement:unlocked', { userId: 'owner', achievement: award('level-up', 5) });
  provider.advance(2500);
  provider.fire('user:profile:updated', { level: 7, xp: 465 });
  assert.equal(provider.user().id, 'owner');
  assert.equal(provider.user().nickname, 'Игрок');
  assert.equal(provider.user().level, 7);
  assert.equal(provider.user().xp, 465);
  assert.equal(provider.currentToast().props.achievement.level, 5);
  assert.equal(provider.currentToast().props.achievement.xpReward, 200);
  provider.advance(2500);
  assert.equal(provider.currentToast(), undefined);
});
