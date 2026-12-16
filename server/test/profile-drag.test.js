const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const model = import(pathToFileURL(path.resolve(__dirname, "../../client/src/components/profile/boardModel.js")));

test("game reordering inserts in both directions without dropping tags, comments or appearance", async () => {
  const { reorderProfileItems, withProfileOrder } = await model;
  const games = [
    { id: "alias", name: "Alias", coverUrl: "/alias.jpg", icon: "a", color: "#abc", comment: "Любимая", gameTags: { experience: "expert", rating: ["love"], search: ["can_teach"] } },
    { id: "codenames", name: "Codenames", gameTags: { rating: "like_many" } },
    { id: "emotional", name: "Emotional" },
    { id: 42, name: "Custom game" },
  ];
  const before = structuredClone(games);
  const moved = reorderProfileItems(games, "alias", "emotional");
  assert.deepEqual(moved.map(game => game.id), ["codenames", "emotional", "alias", 42]);
  assert.equal(moved[2], games[0]);
  assert.deepEqual(games, before);
  const returned = reorderProfileItems(moved, "42", "codenames");
  assert.deepEqual(returned.map(game => game.id), [42, "codenames", "emotional", "alias"]);
  const payload = withProfileOrder(returned);
  assert.deepEqual(payload.map(game => game.sortOrder), [0, 1, 2, 3]);
  assert.deepEqual(payload[3], { ...before[0], sortOrder: 3 });
  assert.equal(payload[3].gameTags, games[0].gameTags);
});

test("cancelled, unchanged and foreign-list drops are no-ops", async () => {
  const { reorderProfileItems } = await model;
  const games = [{ id: "a" }, { id: "b" }];
  for (const [active, over] of [["a", "a"], ["a", null], [null, "b"], ["a", "wishlist-only"], ["foreign", "b"]]) {
    assert.equal(reorderProfileItems(games, active, over), games);
  }
  assert.equal(reorderProfileItems([], "a", "b").length, 0);
});

test("sorting visible widgets leaves hidden slots, nested settings and all six widget types intact", async () => {
  const { profileWidgets, reorderVisibleWidgets, withProfileOrder } = await model;
  const widgets = profileWidgets([
    { type: "stats", isVisible: false, sortOrder: 0, settings: { compact: true, selected: ["alias"] } },
    { type: "current_games", isVisible: true, sortOrder: 1, settings: { title: "Сейчас" } },
    { type: "favorite_game", isVisible: false, sortOrder: 2, settings: { note: "Не удалять" } },
    { type: "achievements", isVisible: true, sortOrder: 3, settings: { selectedIds: ["first-game"] } },
    { type: "favorite_games", isVisible: true, sortOrder: 4, settings: { columns: 4 } },
    { type: "wishlist", isVisible: false, sortOrder: 5, settings: { games: [42] } },
  ]);
  const original = structuredClone(widgets);
  const moved = reorderVisibleWidgets(widgets, "favorite_games", "current_games");
  assert.deepEqual(moved.map(widget => widget.type), ["stats", "favorite_games", "favorite_game", "current_games", "achievements", "wishlist"]);
  for (const index of [0, 2, 5]) assert.equal(moved[index], widgets[index]);
  assert.deepEqual(widgets, original);
  const payload = withProfileOrder(moved);
  assert.deepEqual(payload.map(widget => widget.sortOrder), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(payload.find(widget => widget.type === "achievements").settings, { selectedIds: ["first-game"] });
  assert.deepEqual(profileWidgets(payload), payload);
});

test("hidden widget IDs cannot become drop targets and move-up shares insertion semantics", async () => {
  const { reorderVisibleWidgets } = await model;
  const widgets = [
    { type: "current_games", isVisible: true },
    { type: "stats", isVisible: false, settings: { retained: true } },
    { type: "favorite_games", isVisible: true },
    { type: "wishlist", isVisible: true },
  ];
  assert.equal(reorderVisibleWidgets(widgets, "current_games", "stats"), widgets);
  assert.equal(reorderVisibleWidgets(widgets, "stats", "wishlist"), widgets);
  assert.equal(reorderVisibleWidgets(widgets, "wishlist", null), widgets);
  assert.deepEqual(reorderVisibleWidgets(widgets, "wishlist", "favorite_games").map(widget => widget.type), ["current_games", "stats", "wishlist", "favorite_games"]);
});

test("vertical widget drops include the outside grip gutter and use pointer rows for unequal cards", async () => {
  const { verticalDropTarget } = await import(pathToFileURL(path.resolve(__dirname, "../../client/src/components/profile/dragGeometry.js")));
  const bounds = { left: 300, right: 760, top: 100, bottom: 800 };
  const entries = [
    { id: "large", rect: { top: 100, bottom: 480 } },
    { id: "small", rect: { top: 494, bottom: 610 } },
    { id: "last", rect: { top: 624, bottom: 800 } },
  ];
  // Pointer stays over the external handle column, not inside the card.
  assert.equal(verticalDropTarget({ x: 280, y: 530 }, bounds, entries), "small");
  assert.equal(verticalDropTarget({ x: 280, y: 650 }, bounds, entries), "last");
  assert.equal(verticalDropTarget({ x: 280, y: 490 }, bounds, entries), "small");
  assert.equal(verticalDropTarget({ x: 200, y: 530 }, bounds, entries), null);
  assert.equal(verticalDropTarget({ x: 280, y: 90 }, bounds, entries), null);
  assert.equal(verticalDropTarget({ x: 280, y: 530 }, bounds, []), null);
});
