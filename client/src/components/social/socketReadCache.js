// Memory only, scoped to a connection: switching accounts cannot reuse private data.
export function createSocketReadCache({ ttl = 60000, limit = 80, now = Date.now } = {}) {
  const connections = new WeakMap();
  const scope = socket => {
    if (!socket) return null;
    if (!connections.has(socket)) connections.set(socket, { values: new Map(), pending: new Map(), revision: 0 });
    return connections.get(socket);
  };
  const get = (socket, key) => {
    const values = scope(socket)?.values;
    const entry = values?.get(key);
    if (!entry) return null;
    if (now() - entry.at >= ttl) { values.delete(key); return null; }
    return entry.value;
  };
  const set = (socket, key, value) => {
    const values = scope(socket)?.values;
    if (!values) return;
    values.delete(key);
    values.set(key, { value, at: now() });
    if (values.size > limit) values.delete(values.keys().next().value);
  };
  const load = (socket, key, loader) => {
    const pending = scope(socket)?.pending;
    if (!pending) return Promise.resolve().then(loader);
    if (pending.has(key)) return pending.get(key);
    const request = Promise.resolve().then(loader).finally(() => {
      if (pending.get(key) === request) pending.delete(key);
    });
    pending.set(key, request);
    return request;
  };
  const clear = socket => {
    const connection = scope(socket);
    if (connection) { connection.values.clear(); connection.pending.clear(); connection.revision++; }
  };
  const revision = socket => scope(socket)?.revision || 0;
  return { get, set, load, clear, revision };
}

export const chatSnapshots = createSocketReadCache({ ttl: 5 * 60000 });
export const socialReads = createSocketReadCache();
export const profileSnapshots = createSocketReadCache({ ttl: 30000 });
