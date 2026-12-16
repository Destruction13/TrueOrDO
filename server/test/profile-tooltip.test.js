const test = require("node:test"),
  assert = require("node:assert/strict"),
  React = require("react"),
  fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm"),
  { transformSync } = require("esbuild");
function fixture() {
  const timers = new Map(),
    effects = [],
    state = [],
    refs = [];
  let cursor = 0,
    refCursor = 0,
    id = 0;
  const target = {
    isConnected: true,
    getAttribute: () => null,
    matches: () => false,
  };
  const module = { exports: {} };
  vm.runInNewContext(
    transformSync(
      fs.readFileSync(
        path.resolve(
          __dirname,
          "../../client/src/components/profile/ProfileTooltip.jsx",
        ),
        "utf8",
      ),
      { loader: "jsx", format: "cjs", jsx: "automatic" },
    ).code,
    {
      module,
      exports: module.exports,
      require: (name) =>
        name === "react"
          ? {
              ...React,
              useId: () => "tooltip",
              useEffect: (effect) => effects.push(effect),
              useLayoutEffect() {},
              useState: (initial) => {
                const slot = cursor++;
                if (!(slot in state)) state[slot] = initial;
                return [
                  state[slot],
                  (value) => {
                    state[slot] = value;
                  },
                ];
              },
              useRef: (initial) => (refs[refCursor++] ||= { current: initial }),
            }
          : name === "react-dom"
            ? { createPortal: (node) => node }
            : require(name),
      document: {
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() {},
      },
      CustomEvent: class {},
      cancelAnimationFrame() {},
      setTimeout: (callback, delay) => {
        const key = ++id;
        timers.set(key, { callback, delay });
        return key;
      },
      clearTimeout: (key) => timers.delete(key),
    },
  );
  const render = () => {
    cursor = 0;
    refCursor = 0;
    return module.exports.default({
      children: React.createElement("button", { "aria-label": "More" }),
      content: "Ещё",
    }).props.children[0];
  };
  return {
    render,
    timers,
    target,
    event: { currentTarget: target, pointerType: "mouse" },
    flush: (delay) => {
      for (const [key, timer] of timers)
        if (timer.delay === delay) {
          timers.delete(key);
          timer.callback();
        }
    },
    state,
  };
}
test("a quick hover does not flash a tooltip and clicking cancels a pending reveal", () => {
  const api = fixture();
  api.render().props.onPointerEnter(api.event);
  assert.equal([...api.timers.values()][0].delay, 600);
  api.render().props.onPointerDown(api.event);
  assert.equal(
    [...api.timers.values()].some((timer) => timer.delay === 600),
    false,
  );
  api.target.matches = () => true;
  api.render().props.onFocus(api.event);
  assert.equal(
    [...api.timers.values()].some((timer) => timer.delay === 300),
    false,
    "restoring focus after a pointer action must not reshow the hint",
  );
});
test("leaving cancels hover, keyboard focus has a delay, and open menus suppress their tooltip", () => {
  const api = fixture();
  api.render().props.onPointerEnter(api.event);
  api.render().props.onPointerLeave(api.event);
  assert.equal(
    [...api.timers.values()].some((timer) => timer.delay === 600),
    false,
  );
  api.target.matches = () => true;
  api.render().props.onFocus(api.event);
  assert.equal(
    [...api.timers.values()].some((timer) => timer.delay === 300),
    true,
  );
  api.render().props.onBlur(api.event);
  api.target.getAttribute = () => "true";
  api.render().props.onPointerEnter(api.event);
  assert.equal(
    [...api.timers.values()].some((timer) => timer.delay === 600),
    false,
  );
});
