const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const copy = value => JSON.parse(JSON.stringify(value));

function profileModule(database) {
  const module = { exports: {} };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../src/social/profile.js"), "utf8"),
    {
      require: name => name === "@prisma/client"
        ? { PrismaClient: function () { return database; } }
        : name === "./friends"
          ? { getFriendshipStatus: async () => ({ status: "none" }) }
          : require("node:module").createRequire(path.join(__dirname,"../src/social/profile.js"))(name),
      module,
      exports: module.exports,
      console: { error() {} },
      Date,
    },
    { filename: "profile.js" },
  );
  return module.exports;
}

function fixture({ failCreate = null } = {}) {
  let state = {
    games: [
      { userId: "player", gameId: "alias", name: "Alias", listType: "current", sortOrder: 0 },
      { userId: "player", gameId: "alias", name: "Alias", listType: "favorite", sortOrder: 0 },
      { userId: "other", gameId: "alias", name: "Alias", listType: "current", sortOrder: 0 },
    ],
    widgets: [
      { userId: "player", widgetType: "current_games", isVisible: true, sortOrder: 0, settings: "{}" },
      { userId: "other", widgetType: "stats", isVisible: false, sortOrder: 0, settings: "{}" },
    ],
  };
  const calls = [];
  const database = {
    async $transaction(action) {
      calls.push("transaction");
      const pending = copy(state);
      const model = key => ({
        async deleteMany({ where }) {
          calls.push(`${key}:delete`);
          pending[key] = pending[key].filter(row =>
            !Object.entries(where).every(([field, value]) => row[field] === value));
        },
        async createMany({ data }) {
          calls.push(`${key}:create`);
          if (failCreate === key) throw new Error("Database unavailable");
          pending[key].push(...copy(data));
        },
      });
      const result = await action({
        userProfileGame: model("games"),
        userProfileWidget: model("widgets"),
      });
      state = pending;
      return result;
    },
    user: {
      async findUnique() {
        return {
          id: "player",
          nickname: "Ася",
          createdAt: new Date("2026-01-01"),
          onlineStatus: "online",
          level: 1,
          xp: 0,
          profileGames: state.games.filter(row => row.userId === "player")
            .sort((a, b) => a.sortOrder - b.sortOrder),
          profileWidgets: state.widgets.filter(row => row.userId === "player")
            .sort((a, b) => a.sortOrder - b.sortOrder),
          gameStats: [],
          achievements: [],
        };
      },
    },
    userActivity: { findMany: async () => [] },
  };
  const api = profileModule(database);
  return {
    api,
    calls,
    state: () => copy(state),
    read: async () => (await api.getFullProfile("player", "player")).profile,
  };
}

test("invalid game lists and duplicate normalized IDs do not touch saved data", async () => {
  const cases = [
    ["unknown", []],
    ["__proto__", []],
    ["constructor", []],
    [null, []],
    ["current", null],
    ["current", { id: "alias", name: "Alias" }],
    ["current", [null]],
    ["current", [{ id: " ", name: "Alias" }]],
    ["current", [{ id: {}, name: "Alias" }]],
    ["current", [{ id: Infinity, name: "Alias" }]],
    ["current", [{ id: "alias", name: " " }]],
    ["current", [{ id: "alias", name: 12 }]],
    ["current", [{ id: "alias", name: "Alias" }, { id: " alias ", name: "Alias" }]],
    ["current", [{ id: 42, name: "Game" }, { id: "42", name: "Game" }]],
    ["current", [{ id: "alias", name: "Alias", gameTags: { search: "want_to_play" } }]],
    ["current", [{ id: "alias", name: "Alias", gameTags: { rating: [null] } }]],
    ["current", [{ id: "alias", name: "Alias", coverUrl: {} }]],
  ];
  for (const [type, games] of cases) {
    const app = fixture();
    const before = app.state();
    const result = await app.api.updateProfileGames("player", type, games);
    assert.equal(result.success, false, `Unexpected success for ${String(type)}`);
    assert.equal(typeof result.error, "string");
    assert.deepEqual(app.calls, []);
    assert.deepEqual(app.state(), before);
  }
});

test("every game collection enforces its limit before starting a transaction", async () => {
  for (const [type, limit] of [["favorite", 8], ["current", 5], ["wishlist", 4], ["featured", 1]]) {
    const app = fixture();
    const games = Array.from({ length: limit + 1 }, (_, index) => ({ id: String(index), name: `Game ${index}` }));
    assert.equal((await app.api.updateProfileGames("player", type, games)).success, false);
    assert.deepEqual(app.calls, []);
    assert.equal((await app.api.updateProfileGames("player", type, games.slice(0, limit))).success, true);
  }
});

test("game replacement round-trips tags, appearance, comments and array order", async () => {
  const app = fixture();
  const preserved = app.state().games.filter(row => row.userId !== "player" || row.listType !== "current");
  const games = [
    {
      id: "emotional",
      name: "Emotional",
      coverUrl: "/covers/Emotional.jpg",
      icon: "🧠",
      color: "#e91e63",
      comment: "Играем вместе",
      sortOrder: 99,
      gameTags: { experience: "expert", rating: ["love", "cant_stop"], search: ["looking_group", "can_teach"] },
    },
    { id: 42, name: "Other game", gameTags: { experience: null, rating: [], search: [] } },
  ];
  assert.equal((await app.api.updateProfileGames("player", "current", games)).success, true);
  assert.deepEqual(app.calls, ["transaction", "games:delete", "games:create"]);
  assert.deepEqual(app.state().games.filter(row => row.userId !== "player" || row.listType !== "current"), preserved);
  const profile = await app.read();
  assert.deepEqual(copy(profile.currentGames), [
    { ...games[0], sortOrder: 0 },
    { id: "42", name: "Other game", coverUrl: null, icon: null, color: null, sortOrder: 1, comment: null,
      gameTags: { experience: null, rating: [], search: [] } },
  ]);
});

test("featured games retain the legacy scalar rating and featured comment", async () => {
  const app = fixture();
  const game = { id: "alias", name: "Alias", comment: "Моя любимая", gameTags: { rating: "love" } };
  assert.equal((await app.api.updateProfileGames("player", "featured", [game])).success, true);
  const profile = await app.read();
  assert.equal(profile.favoriteGame.comment, "Моя любимая");
  assert.deepEqual(copy(profile.favoriteGame.gameTags), { experience: null, rating: ["love"], search: [] });
});

test("empty game lists clear only the selected user's collection", async () => {
  const app = fixture();
  const preserved = app.state().games.filter(row => row.userId !== "player" || row.listType !== "current");
  assert.equal((await app.api.updateProfileGames("player", "current", [])).success, true);
  assert.deepEqual(app.state().games, preserved);
  assert.deepEqual(app.calls, ["transaction", "games:delete"]);
});

test("invalid widgets, duplicates and unserializable settings leave the board untouched", async () => {
  const cyclicSettings = {};
  cyclicSettings.self = cyclicSettings;
  const cases = [
    null,
    {},
    [null],
    [{ type: "unknown" }],
    [{ type: "__proto__" }],
    [{ type: "stats" }, { type: "stats" }],
    Array.from({ length: 7 }, () => ({ type: "stats" })),
    [{ type: "stats", isVisible: "false" }],
    [{ type: "stats", settings: [] }],
    [{ type: "stats", settings: "large" }],
    [{ type: "stats", settings: cyclicSettings }],
    [{ type: "stats", settings: { count: 1n } }],
  ];
  for (const widgets of cases) {
    const app = fixture();
    const before = app.state();
    const result = await app.api.updateProfileWidgets("player", widgets);
    assert.equal(result.success, false);
    assert.equal(typeof result.error, "string");
    assert.deepEqual(app.calls, []);
    assert.deepEqual(app.state(), before);
  }
});

test("all six widgets round-trip hidden state, nested settings and array order", async () => {
  const app = fixture();
  const preserved = app.state().widgets.filter(row => row.userId !== "player");
  const widgets = [
    { type: "stats", isVisible: false, sortOrder: 99, settings: { games: ["alias"], display: { compact: true } } },
    { type: "achievements", isVisible: true, settings: { selectedIds: ["first-game"] } },
    { type: "wishlist" },
    { type: "favorite_game" },
    { type: "current_games" },
    { type: "favorite_games" },
  ];
  assert.equal((await app.api.updateProfileWidgets("player", widgets)).success, true);
  assert.deepEqual(app.calls, ["transaction", "widgets:delete", "widgets:create"]);
  assert.deepEqual(app.state().widgets.filter(row => row.userId !== "player"), preserved);
  const profile = await app.read();
  assert.deepEqual(copy(profile.widgets), widgets.map((widget, index) => ({
    type: widget.type,
    isVisible: widget.isVisible !== false,
    sortOrder: index,
    settings: widget.settings || {},
  })));
});

test("empty widget lists clear only the selected user's board", async () => {
  const app = fixture();
  const preserved = app.state().widgets.filter(row => row.userId !== "player");
  assert.equal((await app.api.updateProfileWidgets("player", [])).success, true);
  assert.deepEqual(app.state().widgets, preserved);
  assert.deepEqual(app.calls, ["transaction", "widgets:delete"]);
});

for (const kind of ["games", "widgets"]) {
  test(`failed ${kind} creation rolls back the preceding deletion`, async () => {
    const app = fixture({ failCreate: kind });
    const before = app.state();
    const result = kind === "games"
      ? await app.api.updateProfileGames("player", "current", [{ id: "emotional", name: "Emotional" }])
      : await app.api.updateProfileWidgets("player", [{ type: "stats" }]);
    assert.equal(result.success, false);
    assert.equal(result.error, "Ошибка сохранения");
    assert.deepEqual(app.calls, ["transaction", `${kind}:delete`, `${kind}:create`]);
    assert.deepEqual(app.state(), before);
  });
}
