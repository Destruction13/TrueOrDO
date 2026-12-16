import test from "node:test";
import assert from "node:assert/strict";
import { createSocketReadCache } from "./socketReadCache.js";

test("cached conversations expire, remain bounded and never cross account connections", () => {
  let time = 0;
  const cache = createSocketReadCache({ ttl: 100, limit: 2, now: () => time });
  const first = {}, second = {};
  cache.set(first, "chat", { messages: ["private"] });
  assert.equal(cache.get(second, "chat"), null);
  assert.deepEqual(cache.get(first, "chat").messages, ["private"]);
  cache.set(first, "two", 2); cache.set(first, "three", 3);
  assert.equal(cache.get(first, "chat"), null);
  time = 100;
  assert.equal(cache.get(first, "two"), null);
  cache.set(first, "four", 4); cache.clear(first);
  assert.equal(cache.get(first, "four"), null);
});

test("overlapping reads share one request, while a later opening revalidates", async () => {
  const cache = createSocketReadCache(), socket = {};
  let resolve, calls = 0;
  const loader = () => { calls++; return new Promise(done => { resolve = done; }); };
  const a = cache.load(socket, "history", loader);
  const b = cache.load(socket, "history", loader);
  assert.equal(a, b);
  await Promise.resolve(); assert.equal(calls, 1);
  resolve({ messages: [1] });
  await Promise.all([a, b]);
  assert.equal(await cache.load(socket, "history", () => ++calls), 2);
});

test("failed reads can retry and separate conversations do not block each other", async () => {
  const cache = createSocketReadCache(), socket = {};
  await assert.rejects(cache.load(socket, "history", () => Promise.reject(new Error("offline"))), /offline/);
  const stalled = cache.load(socket, "stalled", () => new Promise(() => {}));
  assert.equal(await cache.load(socket, "history", () => "recovered"), "recovered");
  assert.ok(stalled);
});
