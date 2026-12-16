import test from "node:test";
import assert from "node:assert/strict";
import { activeSocialGame, friendGroups, mergeMessages, mergeSocialContacts, socialGamePath, socialRequest } from "./socialModel.js";

test("contacts merge on account identity even when a visitor ID is present", () => {
  const contacts = mergeSocialContacts([{ id: "account", odlerId: "device", nickname: "Аня", onlineStatus: "in_game", currentGameType: "alias" }], [{ id: "conversation", partner: { id: "account", nickname: "Аня", onlineStatus: "online" }, unreadCount: 3 }]);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].id, "account");
  assert.equal(contacts[0].isFriend, true);
  assert.equal(contacts[0].onlineStatus, "in_game");
  assert.equal(contacts[0].unreadCount, 3);
  assert.equal(contacts[0].conversationId, "conversation");
});

test("conversations with former friends remain available", () => {
  const contacts = mergeSocialContacts([], [{ id: "conv", partner: { id: "old-friend", nickname: "Ника" }, lastMessage: { content: "Привет" } }]);
  assert.equal(contacts[0].conversationId, "conv");
  assert.equal(contacts[0].isFriend, undefined);
});

test("presence groups cover every state once and keep invisible friends offline", () => {
  const contacts = ["online", "in_game", "idle", "dnd", "invisible", "offline", undefined].map((onlineStatus, i) => ({ id: i, nickname: `Игрок ${i}`, onlineStatus }));
  const groups = friendGroups(contacts);
  assert.deepEqual(groups.map(group => group.users.length), [1, 3, 3]);
  assert.equal(new Set(groups.flatMap(group => group.users.map(user => user.id))).size, 7);
});

test("invites use game routes while socket payloads keep internal game names", () => {
  assert.equal(socialGamePath("tod", "AB1234"), "/truth-or-dare/AB1234");
  assert.equal(socialGamePath("alias", "AB1234"), "/alias/AB1234");
  assert.equal(activeSocialGame("/truth-or-dare/AB1234").type, "tod");
  assert.equal(activeSocialGame("/alias", "?room=AB1234").code, "AB1234");
  assert.equal(activeSocialGame("/games"), null);
  assert.equal(socialGamePath("javascript:alert(1)", "AB1234"), null);
  assert.equal(socialGamePath("alias", "../../profile"), null);
});

test("history and realtime events deduplicate by message ID", () => {
  const earlier = { id: "first", createdAt: "2026-11-08T10:00:00Z", seq: 1 };
  const later = { id: "second", createdAt: "2026-11-08T10:00:01Z", seq: 2 };
  const messages = mergeMessages([later, earlier], [{ ...later, readAt: "now" }]);
  assert.deepEqual(messages.map(message => message.id), ["first", "second"]);
  assert.equal(messages[1].readAt, "now");
});

test("socket requests surface failures, missing connections and missing acknowledgements", async () => {
  await assert.rejects(socialRequest(null, "friends:list"), /Нет соединения/);
  await assert.rejects(socialRequest({ connected: false }, "friends:list"), /Нет соединения/);
  await assert.rejects(socialRequest({ emit: (_event, _payload, ack) => ack({ success: false, error: "Пользователь не найден" }) }, "friends:list"), /Пользователь не найден/);
  await assert.rejects(socialRequest({ emit() {} }, "friends:list", {}, 10), /Сервер не ответил/);
  assert.equal((await socialRequest({ emit: (_event, _payload, ack) => ack({ ok: true }) }, "friends:list")).ok, true);
});
