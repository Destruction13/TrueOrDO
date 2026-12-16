const test = require("node:test");
const assert = require("node:assert/strict");
const { createCodenamesStatsRecorder } = require("../src/game/codenames-stats");

function fixture() {
  const calls = [];
  const record = createCodenamesStatsRecorder({
    recordRound: async (...args) => calls.push(["round", ...args]),
    recordGame: async (...args) => calls.push(["game", ...args]),
  });
  const room = {
    board: [], gameStartedAt: Date.now() - 60000, currentTeam: "blue",
    players: [
      { id: "a", visitorId: "va", team: "red", role: "operative" },
      { id: "b", visitorId: "vb", team: "blue", role: "captain" },
      { id: "s", visitorId: "vs", team: "spectator", role: "spectator" },
      { id: "g", team: "red", role: "operative" },
    ],
    log: [{ type: "reveal", playerId: "a", team: "red", cardType: "red", cardId: 3 }],
  };
  return { record, calls, room };
}

test("attributes correct words to selector and reveal team, even after turn changes", async () => {
  const { record, calls, room } = fixture();
  await record({ room }, "io");
  assert.deepEqual(calls, [["round", "va", "guesser", 1, "io"]]);
});

test("wrong, neutral and assassin cards never increment guessed words", async () => {
  for (const type of ["blue", "neutral", "assassin"]) {
    const { record, calls, room } = fixture();
    room.log[0].cardType = type;
    await record({ room }, "io");
    assert.deepEqual(calls, []);
  }
});

test("all confirmation paths can finish a game once, excluding spectators and unbound guests", async () => {
  const { record, calls, room } = fixture();
  room.winner = "red";
  room.log.push({ type: "game_end", winner: "red" });
  await Promise.all([record({ room, gameOver: true }, "io"), record({ room, gameOver: true }, "io")]);
  assert.equal(calls.filter(call => call[0] === "round").length, 1);
  const games = calls.filter(call => call[0] === "game");
  assert.deepEqual(games.map(call => call.slice(0, 4)), [["game", "va", true, "io"], ["game", "vb", false, "io"]]);
  assert.ok(games.every(call => call[4] >= 60));
});

test("new board in a restarted room records the same card ID again", async () => {
  const { record, calls, room } = fixture();
  await record({ room }, "io");
  room.board = [];
  await record({ room }, "io");
  assert.equal(calls.length, 2);
});

test("rejected selections and absent reveals never award guessed words", async () => {
  const { record, calls, room } = fixture();
  await record({ room, error: "Already revealed" }, "io");
  room.log = [];
  await record({ room }, "io");
  assert.deepEqual(calls, []);
});

test("a statistics outage does not interrupt game completion or other players' records", async () => {
  const { room } = fixture();
  room.winner = "red";
  const games = [], errors = [];
  const record = createCodenamesStatsRecorder({
    recordRound: async () => { throw new Error("database unavailable"); },
    recordGame: async visitor => games.push(visitor),
    onError: error => errors.push(error.message),
  });
  await record({ room, gameOver: true }, "io");
  assert.deepEqual(games, ["va", "vb"]);
  assert.deepEqual(errors, ["database unavailable"]);
});
