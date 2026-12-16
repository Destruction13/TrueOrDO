import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mergeSocialContacts, socialRequest } from "./socialModel";
import { socialReads } from "./socketReadCache";

export default function useSocialDirectory(socket, enabled) {
  const [friends, setFriends] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [clan, setClan] = useState(null);
  const [clanInvites, setClanInvites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const initialized = useRef(false);

  const refresh = useCallback(async (silent = true) => {
    if (!enabled || !socket?.connected) return;
    const current = ++generation.current;
    if (!silent && !initialized.current) setLoading(true);
    const results = await socialReads.load(socket, "directory", () => Promise.allSettled([
      socialRequest(socket, "friends:list", { filter: "all" }),
      socialRequest(socket, "messages:conversations", { limit: 100 }),
      socialRequest(socket, "friends:requests:pending"),
      socialRequest(socket, "friends:requests:sent"),
      socialRequest(socket, "clans:my"),
      socialRequest(socket, "clan:invite:list"),
    ]));
    if (generation.current !== current) return;
    const setters = [r => setFriends(r.friends || []), r => setConversations(r.conversations || []), r => setIncoming(r.requests || []), r => setOutgoing(r.requests || []), r => setClan(r.clan || null), r => setClanInvites(r.invites || [])];
    results.forEach((result, index) => { if (result.status === "fulfilled") setters[index](result.value); });
    setError(results.find(result => result.status === "rejected")?.reason.message || "");
    initialized.current = true;
    setLoading(false);
  }, [socket, enabled]);

  useEffect(() => {
    if (!enabled || !socket) return;
    refresh(false);
    let refreshTimer;
    // One message can produce several socket events. Refresh once after the burst.
    const reload = () => { clearTimeout(refreshTimer); refreshTimer = setTimeout(() => refresh(true), 80); };
    const updateStatus = data => {
      setFriends(list => list.map(friend => String(friend.id) === String(data.userId) ? { ...friend, ...data } : friend));
      setConversations(list => list.map(c => String(c.partner?.id) === String(data.userId) ? { ...c, partner: { ...c.partner, ...data } } : c));
    };
    const events = ["connect", "friends:request:received", "friends:request:accepted", "friends:request:rejected", "friends:request:cancelled", "friends:removed", "social:friends:removed", "social:friends:request:accepted", "messages:received", "messages:unread:sync", "chat:message:updated", "clan:invite:received", "clan:member:joined", "clans:member:joined", "clans:member:left", "clans:member:kicked", "clans:kicked", "clans:member:role:changed"];
    events.forEach(event => socket.on(event, reload));
    socket.on("friends:status:update", updateStatus);
    return () => {
      ++generation.current;
      clearTimeout(refreshTimer);
      events.forEach(event => socket.off(event, reload));
      socket.off("friends:status:update", updateStatus);
    };
  }, [socket, enabled, refresh]);

  const contacts = useMemo(() => mergeSocialContacts(friends, conversations), [friends, conversations]);
  return { contacts, incoming, outgoing, clan, clanInvites, loading, error, refresh };
}
