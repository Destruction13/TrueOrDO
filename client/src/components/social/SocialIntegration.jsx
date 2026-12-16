import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { io } from "socket.io-client";
import { useAuth } from "../../context/AuthContext";
import { NotificationProvider } from "../../context/NotificationContext";
import SocialPanel from "./SocialPanel";
import { SocialIcon } from "./SocialPrimitives";
import { chatSnapshots, profileSnapshots } from "./socketReadCache";
import "./SocialIntegration.css";

// ═══════════════════════════════════════════════════════════════════════════
// SOCIAL CONTEXT
// ═══════════════════════════════════════════════════════════════════════════

const SocialContext = createContext(null);

export function useSocial() {
  const context = useContext(SocialContext);
  if (!context) {
    throw new Error("useSocial must be used within SocialProvider");
  }
  return context;
}

// ═══════════════════════════════════════════════════════════════════════════
// SOCIAL PROVIDER
// ═══════════════════════════════════════════════════════════════════════════

export function SocialProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState(null);
  const [ownPresence, setOwnPresence] = useState({});
  useEffect(() => { profileSnapshots.clear(socket); }, [socket, user]);

  // UI state
  const [friendsModalTab, setFriendsModalTab] = useState("friends");
  const [isMessengerModalOpen, setIsMessengerModalOpen] = useState(false);
  const [messengerInitialPartner, setMessengerInitialPartner] = useState(null);

  // active chat partner for unread suppression
  const [activePartnerId, setActivePartnerId] = useState(null);

  // refs, чтобы не пересоздавать сокет при изменениях UI
  const activePartnerIdRef = useRef(null);

  useEffect(() => {
    activePartnerIdRef.current = activePartnerId;
  }, [activePartnerId]);

  // Counters
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [onlineFriendsCount, setOnlineFriendsCount] = useState(0);

  // Initialize socket connection
  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setPendingRequestsCount(0);
      setUnreadMessagesCount(0);
      setOnlineFriendsCount(0);
      setIsMessengerModalOpen(false);
      setMessengerInitialPartner(null);
      if (socket) {
        socket.disconnect();
        setSocket(null);
        setIsConnected(false);
      }
      return;
    }

    const newSocket = io(import.meta.env.VITE_API_URL || window.location.origin, {
      auth: { userId: user.id },
      transports: ["polling", "websocket"],
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
    });
    setOwnPresence({});
    let friendRequestCount = 0, groupInviteCount = 0;
    const updatePendingCount = () => setPendingRequestsCount(friendRequestCount + groupInviteCount);
    const refreshPendingCounts = () => {
      newSocket.emit("friends:requests:pending", {}, res => {
        if (res?.success) { friendRequestCount = res.requests?.length || 0; updatePendingCount(); }
      });
      newSocket.emit("clan:invite:list", {}, res => {
        if (res?.ok || res?.success) { groupInviteCount = res.invites?.length || 0; updatePendingCount(); }
      });
    };
    newSocket.on("profile:status:updated", data => { profileSnapshots.clear(newSocket); if (String(data.userId) === String(user.id)) setOwnPresence(previous => ({ ...previous, ...data })); });
    ["clans:kicked", "clans:member:kicked", "clans:member:left"].forEach(event => newSocket.on(event, () => chatSnapshots.clear(newSocket)));

    newSocket.on("connect", () => {
      setIsConnected(true);
      setConnectionError(null);
      // Presence register (сервер выставляет onlineStatus и пушит друзьям)
      newSocket.emit("friends:register", {}, (res) => {
        // ok: true/false
        if (res?.presence) setOwnPresence(previous => ({ ...previous, ...res.presence }));
      });
      refreshPendingCounts();

      // Initial counters
      newSocket.emit("messages:unread:count", {}, (res) => {
        if (res?.success) setUnreadMessagesCount(res.count || 0);
      });

      newSocket.emit("friends:list", { filter: "all" }, (res) => {
        if (res?.success) setOnlineFriendsCount((res.friends || []).filter(friend => ["online", "in_game", "idle", "dnd"].includes(friend.onlineStatus)).length);
      });
    });

    newSocket.on("disconnect", () => {
      setIsConnected(false);
    });

    newSocket.on("connect_error", (error) => {
      setConnectionError(error.message);
      setIsConnected(false);
    });

    // Real-time updates
    newSocket.on("friends:request:received", refreshPendingCounts);
    ["clan:invite:received", "clan:member:joined", "clans:member:left"].forEach(event => newSocket.on(event, refreshPendingCounts));

    const refreshFriendCounts = () => {
      profileSnapshots.clear(newSocket);
      refreshPendingCounts();
      newSocket.emit("friends:list", { filter: "all" }, res => {
        if (res?.success) setOnlineFriendsCount((res.friends || []).filter(friend => ["online", "in_game", "idle", "dnd"].includes(friend.onlineStatus)).length);
      });
    };
    ["friends:request:accepted", "friends:request:rejected", "friends:request:cancelled", "friends:removed", "social:friends:removed"].forEach(event => newSocket.on(event, refreshFriendCounts));

    newSocket.on("messages:received", (data) => {
      // Forwarding syncs our own sessions too; it cannot create an incoming unread.
      if (String(data?.message?.senderId || data?.senderId) === String(user.id)) return;
      // Не увеличиваем unread для игнорируемых пользователей
      if (data?.message?.isIgnored) {
        return;
      }
      
      // Не увеличиваем unread, если прямо сейчас открыт компактный чат с этим собеседником
      const senderId = data?.senderId;
      const isActive = !document.hidden &&
        activePartnerIdRef.current &&
        senderId &&
        String(activePartnerIdRef.current) === String(senderId);

      if (!isActive) {
        setUnreadMessagesCount((c) => c + 1);
      }
    });

    newSocket.on("friends:status:update", (data) => {
      profileSnapshots.clear(newSocket);
      newSocket.emit("friends:list", { filter: "all" }, (res) => {
        if (res?.success) setOnlineFriendsCount((res.friends || []).filter(friend => ["online", "in_game", "idle", "dnd"].includes(friend.onlineStatus)).length);
      });
    });

    // === Unread sync: сервер сообщает актуальный unread после прочтения ===
    newSocket.on("messages:unread:sync", (data) => {
      if (typeof data?.totalUnread === "number") {
        setUnreadMessagesCount(data.totalUnread);
      } else {
        // fallback: запрашиваем актуальное значение
        newSocket.emit("messages:unread:count", {}, (res) => {
          if (res?.success) setUnreadMessagesCount(res.count || 0);
        });
      }
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [isAuthenticated, user?.id]);

  // Открыть MessengerModal с конкретным другом
  const openChat = useCallback((odlerId, nickname, avatar) => {
    setMessengerInitialPartner({ odlerId, nickname, avatar });
    setIsMessengerModalOpen(true);
  }, []);

  const openMessenger = useCallback(() => {
    setFriendsModalTab("friends");
    setMessengerInitialPartner(null);
    setIsMessengerModalOpen(true);
  }, []);

  const closeMessenger = useCallback(() => {
    setIsMessengerModalOpen(false);
    setMessengerInitialPartner(null);
    setActivePartnerId(null);
  }, []);

  const toggleMessenger = useCallback(() => {
    setIsMessengerModalOpen((v) => {
      if (v) {
        setMessengerInitialPartner(null);
        setActivePartnerId(null);
      }
      return !v;
    });
  }, []);

  // Open friends modal
  const openFriendsModal = useCallback((tab = "friends") => {
    setFriendsModalTab(tab);
    setIsMessengerModalOpen(true);
  }, []);

  // Invite to game
  const inviteToGame = useCallback((odlerId, gameType, roomCode) => {
    if (!socket || !isConnected) return;
    socket.emit("messages:game:invite", { odlerId, gameType, roomCode });
  }, [socket, isConnected]);

  const value = {
    socket,
    isConnected,
    connectionError,
    user: { ...user, ...ownPresence },

    // Counters
    pendingRequestsCount,
    unreadMessagesCount,
    onlineFriendsCount,
    totalNotifications: pendingRequestsCount + unreadMessagesCount,

    // Actions
    openChat,
    openFriendsModal,
    inviteToGame,
    openMessenger,
    closeMessenger,
    toggleMessenger,

    // UI state
    isMessengerOpen: isMessengerModalOpen,
    isMessengerModalOpen,

    // UI state setters
    setIsFriendsModalOpen: (open) => { if (open) openFriendsModal(); else closeMessenger(); },
    setPendingRequestsCount,
    setUnreadMessagesCount,
  };

  return (
    <SocialContext.Provider value={value}>
      <NotificationProvider
        socket={socket}
        isChatOpen={isMessengerModalOpen}
        activeChatPartnerId={activePartnerId}
        onOpenChat={openChat}
      >
        {children}

        {/* Global social UI components */}
        {isAuthenticated && socket && (
          <>
            <SocialPanel
              key={user.id}
              user={{ ...user, ...ownPresence }}
              isConnected={isConnected}
              isOpen={isMessengerModalOpen}
              onOpen={openMessenger}
              onClose={closeMessenger}
              socket={socket}
              initialTab={friendsModalTab}
              initialPartner={messengerInitialPartner}
              onActivePartnerChange={setActivePartnerId}
              onPendingCountChange={setPendingRequestsCount}
              unreadCount={unreadMessagesCount}
              pendingCount={pendingRequestsCount}
              onlineCount={onlineFriendsCount}
            />
          </>
        )}
      </NotificationProvider>
    </SocialContext.Provider>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// SOCIAL HEADER ICONS
// ═══════════════════════════════════════════════════════════════════════════

export function SocialHeaderIcons({ className = "" }) {
  const {
    socket,
    isConnected,
    pendingRequestsCount,
    unreadMessagesCount,
    onlineFriendsCount,
    toggleMessenger,
    isMessengerOpen
  } = useSocial();
  const { user } = useAuth();

  if (!user) return null;

  return (
    <div className={`social-header-icons ${className}`}>
      <button type="button" className="social-header-toggle" title="Друзья и чаты" aria-label="Друзья и чаты" aria-controls="partychaos-social" aria-expanded={isMessengerOpen} onClick={toggleMessenger}>
        <SocialIcon name="friends" size={21}/>
        {pendingRequestsCount + unreadMessagesCount > 0 && <span className="social-count">{pendingRequestsCount + unreadMessagesCount > 99 ? "99+" : pendingRequestsCount + unreadMessagesCount}</span>}
      </button>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// CONNECTION STATUS INDICATOR
// ═══════════════════════════════════════════════════════════════════════════

export function ConnectionStatusIndicator() {
  const { isConnected, connectionError } = useSocial();

  if (isConnected) return null;

  return (
    <div className="connection-status-indicator">
      <div className="connection-status-dot" />
      <span>{connectionError || "Подключение..."}</span>
    </div>
  );
}

export default SocialProvider;
