# 1. Disposition — connection and loading only

**Accepted within the reviewed source and focused test scope; no material blocker remains in the changed transport or profile-load lifecycle.** This follow-up addresses the reported full-profile failure, «Профиль не загрузился / Нет соединения». Scope is the Vite Socket.IO proxy, social transport order, shared profile request/observer helper, its mini/full/editor load integrations, and the focused connection tests. No application source was edited by this reviewer. This does not reopen the broader profile design review.

# 2. Evidence and limits

The reviewer independently ran `node --test server/test/profile-connection.test.js`: **6 passed, 0 failed**. The tests exercise delayed handshake, bounded timeout, cancellation, mutation timeout without replay, recovery after a late connection, retained loaded data after reconnect, and stale/closed-load suppression. The integration case starts Vite with the real proxy configuration and a local Socket.IO test backend; both `profile:get` and `social:profile:get` succeed with an explicit test cookie over WebSocket-only and polling-only clients.

The implementing agent separately reports reproducing the original WebSocket-first timeout through port 5173 before the fix and successfully authenticating a real local test account through that frontend origin after the fix, then loading its own profile (`isSelf: true`) over WebSocket-only and polling-first transports. It also reports **48/48** full-suite tests, a successful production build with the existing chunk-size warning, and a clean diff check. These additional checks were not independently rerun by this reviewer. Browser use is unavailable because it is disabled in Work settings. No current browser rendering, native-dialog interaction, or authenticated browser end-to-end acceptance is claimed.

# 3. Prioritized findings

- **P1 — Development WebSocket forwarding: resolved.** `client/vite.config.js:9` now configures `/socket.io` with `ws: true`. The focused integration test at `server/test/profile-connection.test.js:110` verifies the real configuration forwards both supported transports and their cookie header.
- **P1 — Immediate failure during a normal handshake: resolved.** `client/src/components/profile/profileRequest.js:8` waits for connection instead of immediately failing a disconnected socket. The request uses separate bounded connection and acknowledgement waits, each eight seconds by default; it emits once after connection and returns a recoverable error when either bound is exceeded. `SocialIntegration.jsx:66` starts with polling, retaining the WebSocket upgrade path.
- **P2 — Failed loads could remain stuck, or update a closed/changed profile: resolved within this scope.** `observeProfile` at `profileRequest.js:71` retains a connection listener while the initial read has failed, suppresses overlapping loads, and stops refetching after a successful load. Cleanup aborts the old observation and removes its listener; delayed responses do not reach its result callback. MiniProfile, FullProfileModal and ProfileScreen use this observer in effects with cleanup. Mutations continue through the one-shot request helper and are not automatically retried on reconnect.

# 4. Contract assessment

The changed loading behavior preserves the existing accepted profile surfaces documented in `client/DESIGN.md`: loading resolves to data or an actionable error, a late connection can recover a failed initial read, and reconnect does not overwrite an already loaded editor draft. Cleanup leaves the shared socket connected for other consumers. Mini and full profile still prefer a supplied/social socket over the auth socket; the repaired transport and bounded handshake now handle that socket while it is connecting. This review provides no new visual assessment or general design acceptance.

# 5. Remaining verification

When browser access is available, verify opening the account menu immediately after login, mini → full → editor, a slow initial handshake, disconnect followed by reconnect, explicit retry after acknowledgement timeout, closing/changing a profile before its response, and preservation of an edited draft across reconnect. Verify these against the final source through the frontend origin. The focused integration test supplies a cookie header directly and uses a test backend; browser cookie policy and the complete production authentication handler remain outside its proof.
