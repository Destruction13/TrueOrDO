const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm"),
  { transformSync } = require("esbuild");
test("outside clicks close the messenger while the conversation, its profile and menus stay interactive", () => {
  let effect,
    listener,
    closed = 0,
    removed = false;
  const module = { exports: {} };
  vm.runInNewContext(
    transformSync(
      fs.readFileSync(
        path.resolve(
          __dirname,
          "../../client/src/components/social/useSocialOutsideDismiss.js",
        ),
        "utf8",
      ),
      { format: "cjs" },
    ).code,
    {
      module,
      exports: module.exports,
      require: () => ({
        useEffect: (callback) => {
          effect = callback;
        },
      }),
      document: {
        addEventListener: (event, callback) => {
          assert.equal(event, "pointerdown");
          listener = callback;
        },
        removeEventListener: (event, callback) => {
          assert.equal(callback, listener);
          removed = true;
        },
      },
    },
  );
  const panel = { current: { contains: (target) => target.inside } };
  module.exports.default(panel, true, () => closed++);
  const cleanup = effect();
  listener({ target: { inside: true } });
  assert.equal(closed, 0);
  for (const selector of [
    ".pc-mini",
    ".social-message-menu",
    "dialog",
    ".social-header-toggle",
  ])
    listener({
      target: { closest: (query) => (query.includes(selector) ? {} : null) },
    });
  assert.equal(closed, 0, "owned portal layers must not close their messenger");
  listener({ target: { closest: () => null } });
  assert.equal(closed, 1);
  cleanup();
  assert.equal(removed, true);
  listener = null;
  module.exports.default(panel, false, () => closed++);
  effect();
  assert.equal(listener, null);
});
