/** Record only committed reveals, regardless of the socket path that selected them. */
function createCodenamesStatsRecorder({ recordRound, recordGame, onError = error => console.error("[Stats] Codenames result error:", error) }) {
  const recordedRooms = new WeakMap();

  return async function recordReveal(result, io) {
    if (!result?.room || result.error) return;
    const room = result.room;
    let receipt = recordedRooms.get(room);
    if (!receipt || receipt.board !== room.board || receipt.startedAt !== room.gameStartedAt) {
      receipt = { board: room.board, startedAt: room.gameStartedAt, cards: new Set(), finished: false };
      recordedRooms.set(room, receipt);
    }

    // The turn can already have changed after a wrong reveal. Its log retains
    // the team and selecting player at the exact moment the card was opened.
    const reveal = [...(room.log || [])].reverse().find(entry => entry.type === "reveal");
    const tasks = [];
    if (reveal && !receipt.cards.has(reveal.cardId)) {
      receipt.cards.add(reveal.cardId);
      const player = room.players.find(item => item.id === reveal.playerId);
      if (player?.visitorId && player.role !== "captain" && player.role !== "spectator" &&
          (reveal.team === "red" || reveal.team === "blue") && reveal.cardType === reveal.team) {
        tasks.push(() => recordRound(player.visitorId, "guesser", 1, io));
      }
    }

    if (result.gameOver && !receipt.finished) {
      receipt.finished = true;
      const duration = room.gameStartedAt ? Math.max(0, Math.floor((Date.now() - room.gameStartedAt) / 1000)) : 0;
      for (const player of room.players) {
        if (!player.visitorId || !["red", "blue"].includes(player.team) || player.role === "spectator") continue;
        const won = player.team === room.winner;
        tasks.push(() => recordGame(player.visitorId, won, io, duration));
      }
    }
    // Sequential stats writes avoid contending SQLite transactions when a final
    // correct guess also completes the game for the same user.
    for (const task of tasks) {
      try { await task(); } catch (error) { onError(error); }
    }
  };
}

module.exports = { createCodenamesStatsRecorder };
