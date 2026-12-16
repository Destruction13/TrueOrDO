import { profileSnapshots } from "../social/socketReadCache.js";

const profileKey = (event, payload) => `${event}:${payload?.targetUserId || "self"}`;
export const getProfileSnapshot = (socket, event, payload) => profileSnapshots.get(socket, profileKey(event, payload));

const cancelled = () => ({ success: false, code: "CANCELLED" });
const unavailable = () => ({
  success: false,
  code: "CONNECTION_TIMEOUT",
  error: "Не удалось подключиться к серверу. Проверьте соединение.",
});

function waitForConnection(socket, signal, timeoutMs) {
  if (signal?.aborted) return Promise.resolve(cancelled());
  if (!socket) return Promise.resolve(unavailable());
  if (socket.connected) return Promise.resolve(null);
  return new Promise((resolve) => {
    const finish = (result) => {
      clearTimeout(timer);
      socket.off("connect", connected);
      signal?.removeEventListener("abort", aborted);
      resolve(result);
    };
    const connected = () => finish(null);
    const aborted = () => finish(cancelled());
    const timer = setTimeout(() => finish(unavailable()), timeoutMs);
    socket.on("connect", connected);
    signal?.addEventListener("abort", aborted, { once: true });
    if (socket.connected) connected();
    else if (!socket.active) socket.connect();
  });
}

// Wait for the handshake before emitting; this helper does not retry sent actions.
export async function profileRequest(
  socket,
  event,
  payload = {},
  options = {},
) {
  const {
    signal,
    connectionTimeoutMs = 8000,
    responseTimeoutMs = 8000,
  } = options;
  const failure = await waitForConnection(socket, signal, connectionTimeoutMs);
  if (failure) return failure;
  if (signal?.aborted) return cancelled();
  if (!socket.connected) return unavailable();
  return new Promise((resolve) => {
    const finish = (result) => {
      signal?.removeEventListener("abort", aborted);
      if ((result?.success || result?.ok) && !["profile:get", "social:profile:get"].includes(event)) profileSnapshots.clear(socket);
      resolve(result);
    };
    const aborted = () => finish(cancelled());
    signal?.addEventListener("abort", aborted, { once: true });
    socket.timeout(responseTimeoutMs).emit(event, payload, (error, result) =>
      finish(
        error
          ? {
              success: false,
              code: "RESPONSE_TIMEOUT",
              error: "Сервер не ответил. Попробуйте ещё раз.",
            }
          : result || {
              success: false,
              error: "Не удалось выполнить действие.",
            },
      ),
    );
  });
}

// Read-only profile loads recover if a connection arrives after the bounded wait.
// Cleanup cancels stale loads without disconnecting a socket shared by other UI.
export function observeProfile(
  socket,
  event,
  payload,
  { onLoading, onResult },
  options = {},
) {
  const controller = new AbortController();
  let pending = false;
  let loaded = false;
  const cached = options.cache === false ? null : getProfileSnapshot(socket, event, payload);
  if (cached) onResult(cached);
  const load = async () => {
    if (controller.signal.aborted || pending || loaded) return;
    pending = true;
    const revision = profileSnapshots.revision(socket);
    onLoading(Boolean(cached));
    const connection = await waitForConnection(socket, controller.signal, options.connectionTimeoutMs ?? 8000);
    // The connection wait belongs to this observer; an emitted read can be shared.
    // Unmounting one observer must not cancel a second observer of the same player.
    const result = connection || (controller.signal.aborted ? cancelled() : await profileSnapshots.load(socket, profileKey(event, payload),
      () => profileRequest(socket, event, payload, options)));
    pending = false;
    if (controller.signal.aborted) return;
    if (revision !== profileSnapshots.revision(socket)) { load(); return; }
    loaded = result.success || result.code === "PROFILE_NOT_FOUND";
    if (result.success && options.cache !== false) profileSnapshots.set(socket, profileKey(event, payload), result);
    onResult(result);
  };
  socket?.on("connect", load);
  load();
  return () => {
    controller.abort();
    socket?.off("connect", load);
  };
}

