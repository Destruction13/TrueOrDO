import { useState, useRef, useCallback, useEffect } from "react";
import { MiniProfile, FullProfileModal } from "../profile";
import "./ClickablePlayer.css";

export default function ClickablePlayer({
  odlerId,
  odlerNickname,
  relationshipStatus = "none",
  socket,
  currentUserId,
  onOpenProfile,
  onMessageSent,
  children,
  disabled = false,
  className = "",
}) {
  const [miniProfileOpen, setMiniProfileOpen] = useState(false),
    [position, setPosition] = useState({ x: 0, y: 0 });
  const [pinned, setPinned] = useState(false),
    [autoFocus, setAutoFocus] = useState(true);
  const [fullOpen, setFullOpen] = useState(false),
    [fullTab, setFullTab] = useState("board");
  const triggerRef = useRef(null),
    timers = useRef({ open: null, close: null }),
    pinnedRef = useRef(false);
  const canOpenProfile = !disabled && Boolean(odlerId);
  const clearTimers = () => {
    clearTimeout(timers.current.open);
    clearTimeout(timers.current.close);
  };
  useEffect(
    () => () => {
      clearTimeout(timers.current.open);
      clearTimeout(timers.current.close);
    },
    [odlerId],
  );
  const close = useCallback(() => {
    clearTimers();
    pinnedRef.current = false;
    setPinned(false);
    setMiniProfileOpen(false);
  }, []);
  const open = useCallback(
    (event) => {
      if (!canOpenProfile) return;
      event.preventDefault();
      event.stopPropagation();
      clearTimers();
      const box = triggerRef.current?.getBoundingClientRect();
      if (!box) return;
      pinnedRef.current = true;
      setPinned(true);
      setAutoFocus(true);
      setPosition({ x: box.right, y: box.top });
      setMiniProfileOpen(true);
    },
    [canOpenProfile],
  );
  const enter = (event) => {
    if (!canOpenProfile || event.pointerType !== "mouse") return;
    clearTimeout(timers.current.close);
    if (miniProfileOpen || pinnedRef.current) return;
    clearTimeout(timers.current.open);
    timers.current.open = setTimeout(() => {
      const box = triggerRef.current?.getBoundingClientRect();
      if (!box) return;
      setPosition({ x: box.right, y: box.top });
      setAutoFocus(false);
      setPinned(false);
      setMiniProfileOpen(true);
    }, 300);
  };
  const leave = () => {
    if (!canOpenProfile) return;
    clearTimeout(timers.current.open);
    clearTimeout(timers.current.close);
    if (!pinnedRef.current)
      timers.current.close = setTimeout(() => {
        if (!pinnedRef.current) setMiniProfileOpen(false);
      }, 220);
  };
  const pin = () => {
    clearTimers();
    if (!pinnedRef.current) setAutoFocus(false);
    pinnedRef.current = true;
    setPinned(true);
  };
  const full = useCallback(
    (userId, tab = "board") => {
      close();
      if (onOpenProfile) onOpenProfile(userId);
      else {
        setFullTab(tab);
        setFullOpen(true);
      }
    },
    [onOpenProfile, close],
  );
  const isSelf =
    relationshipStatus === "self" ||
    Boolean(currentUserId && String(currentUserId) === String(odlerId));
  return (
    <>
      <span
        ref={triggerRef}
        className={`clickable-player ${className} ${canOpenProfile ? "" : "clickable-player--disabled"}`}
        role={canOpenProfile ? "button" : undefined}
        tabIndex={canOpenProfile ? 0 : undefined}
        aria-label={
          canOpenProfile
            ? `Открыть профиль ${odlerNickname || "игрока"}`
            : undefined
        }
        aria-haspopup={canOpenProfile ? "dialog" : undefined}
        aria-expanded={canOpenProfile ? miniProfileOpen : undefined}
        onClick={open}
        onContextMenu={open}
        onPointerEnter={enter}
        onPointerLeave={leave}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") open(event);
        }}
      >
        {children}
      </span>
      {canOpenProfile && miniProfileOpen && (
        <MiniProfile
          targetUserId={odlerId}
          socket={socket}
          currentUserId={currentUserId}
          position={position}
          opener={triggerRef.current}
          onClose={close}
          onOpenFullProfile={full}
          onMessageSent={onMessageSent}
          interactive={pinned}
          autoFocus={autoFocus}
          onPointerEnter={() => clearTimeout(timers.current.close)}
          onPointerLeave={leave}
          onInteract={pin}
        />
      )}
      <FullProfileModal
        isOpen={canOpenProfile && fullOpen}
        userId={odlerId}
        isSelf={isSelf}
        initialTab={fullTab}
        socket={socket}
        onClose={() => setFullOpen(false)}
      />
    </>
  );
}
