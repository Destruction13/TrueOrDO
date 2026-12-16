import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { ProfileIcon, profileRequest } from "./ProfilePrimitives";
import "./MiniProfileMoreMenu.css";

// Причины жалобы на профиль
const REPORT_REASONS = [
  { value: "offensive_avatar", label: "Оскорбительный аватар" },
  { value: "offensive_nickname", label: "Оскорбительный никнейм" },
  { value: "offensive_bio", label: "Оскорбительное описание" },
  { value: "spam", label: "Спам" },
  { value: "other", label: "Другое" },
];

/**
 * MiniProfileMoreMenu - Выпадающее меню с дополнительными действиями
 */
export default function MiniProfileMoreMenu({
  targetUserId,
  profile,
  socket,
  position,
  onClose,
  onOpenFullProfile,
  onSignOut,
  portalTarget,
  anchorRef,
  inline = false,
  layerId,
  onProfileChange,
}) {
  const menuRef = useRef(null);
  const reportRef = useRef(null), reportTrigger = useRef(null);
  const opener = useRef(document.activeElement);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportComment, setReportComment] = useState("");
  const [reportLoading, setReportLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);
  const [actionError, setActionError] = useState(""), [notice, setNotice] = useState("");
  const [clanInvited, setClanInvited] = useState(false);
  const actionPending = useRef(false), alive = useRef(true);
  const [menuPosition, setMenuPosition] = useState(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const runAction = useCallback(async (kind, event, payload, onSuccess) => {
    if (actionPending.current) return false;
    actionPending.current = true; setActionLoading(kind); setActionError(""); setNotice("");
    try {
      const result = await profileRequest(socket, event, payload);
      if (!alive.current) return false;
      if (result.ok || result.success) { onSuccess?.(result); return true; }
      setActionError(result.error || "Не удалось выполнить действие. Попробуйте ещё раз.");
    } catch { if (alive.current) setActionError("Не удалось выполнить действие. Проверьте соединение."); }
    finally { actionPending.current = false; if (alive.current) setActionLoading(null); }
    return false;
  }, [socket]);

  // Position the final menu before its first paint.
  useLayoutEffect(() => {
    if (inline || !menuRef.current || !position) return;

    const menu = menuRef.current;
    // Entrance animation scales the client rect; use the final layout size.
    const menuWidth = menu.offsetWidth || 220;
    const menuHeight = menu.offsetHeight || 250;
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;
    const padding = 8;

    let left = position.x;
    let top = position.y;

    // Корректировка по горизонтали
    if (left + menuWidth > viewportWidth - padding) {
      left = viewportWidth - menuWidth - padding;
    }
    if (left < padding) {
      left = padding;
    }

    // Корректировка по вертикали
    if (top + menuHeight > viewportHeight - padding) {
      top = viewportHeight - menuHeight - padding;
    }
    if (top < padding) {
      top = padding;
    }

    setMenuPosition({ top, left });
  }, [position, inline, actionError, notice]);

  // Закрытие при клике вне меню
  useEffect(() => {
    if (inline || showReportModal) return;

    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target) && !anchorRef?.current?.contains(e.target)) {
        onClose?.();
      }
    };

    const handleEscape = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose?.();
      }
    };

    const timer = setTimeout(() => {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleEscape);
    }, 50);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [onClose, showReportModal, anchorRef, inline]);
  useEffect(() => {
    const menu = menuRef.current;
    menu?.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
    return () => {
      const trigger = anchorRef?.current || opener.current;
      if ((menu?.contains(document.activeElement) || document.activeElement === document.body) && trigger?.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, [anchorRef]);
  useEffect(() => {
    if (!showReportModal) return;
    const report = reportRef.current;
    report?.querySelector("input")?.focus({ preventScroll: true });
    return () => {
      if ((report?.contains(document.activeElement) || document.activeElement === document.body) && reportTrigger.current?.isConnected)
        reportTrigger.current.focus({ preventScroll: true });
    };
  }, [showReportModal]);

  // Полный профиль
  const handleFullProfile = useCallback(() => {
    onOpenFullProfile?.(targetUserId);
    onClose?.();
  }, [onOpenFullProfile, targetUserId, onClose]);

  // Пригласить в клан
  const handleInviteToClan = useCallback(() => {
    if (!socket || !targetUserId || !profile?.viewerClanId) return;
    return runAction("invite", "clan:invite:send", { clanId: profile.viewerClanId, targetUserId }, () => {
      setClanInvited(true); setNotice("Приглашение в клан отправлено.");
    });
  }, [socket, targetUserId, profile?.viewerClanId, runAction]);

  // Игнорировать
  const handleIgnore = useCallback(() => {
    if (!socket || !targetUserId) return;

    const isIgnored = profile?.isIgnored;
    const event = isIgnored ? "social:ignore:remove" : "social:ignore:add";

    return runAction("ignore", event, { targetUserId }, () => {
      onProfileChange?.({ isIgnored: !isIgnored });
      setNotice(isIgnored ? "Игрок убран из игнора." : "Уведомления от игрока отключены.");
    });
  }, [socket, targetUserId, profile?.isIgnored, onProfileChange, runAction]);

  // Заблокировать
  const handleBlock = useCallback(() => {
    if (!socket || !targetUserId) return;

    const isBlocked = profile?.friendshipStatus === "blocked";
    const event = isBlocked ? "friends:unblock" : "friends:block";

    return runAction("block", event, { targetUserId }, () => {
      onProfileChange?.({ friendStatus: isBlocked ? "none" : "blocked", isBlocked: !isBlocked, friendRequestId: null });
      setNotice(isBlocked ? "Игрок разблокирован." : "Игрок заблокирован.");
    });
  }, [socket, targetUserId, profile?.friendshipStatus, onProfileChange, runAction]);

  // Пожаловаться
  const handleReport = useCallback((event) => {
    reportTrigger.current = event.currentTarget;
    setShowReportModal(true);
  }, []);

  // Отправить жалобу
  const handleSubmitReport = useCallback(async () => {
    if (!socket || !targetUserId || !reportReason) return;

    setReportLoading(true);
    await runAction("report", "social:profile:report", { targetUserId, reason: reportReason, comment: reportComment || null }, () => {
      setShowReportModal(false); setNotice("Жалоба отправлена.");
    });
    if (alive.current) setReportLoading(false);
  }, [socket, targetUserId, reportReason, reportComment, runAction]);

  // Закрыть модал жалобы
  const handleCloseReportModal = useCallback(() => {
    setShowReportModal(false);
    setReportReason("");
    setReportComment("");
  }, []);

  const isBlocked = profile?.friendshipStatus === "blocked";
  const isIgnored = profile?.isIgnored;
  const canInviteToClan = profile?.canInviteToClan;

  const menuContent = (
    <div
      ref={menuRef}
      data-profile-layer={layerId}
      className={`pc-profile mini-profile-more-menu${inline ? " mini-profile-more-menu--inline" : ""}`}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose?.();
        }
      }}
      role={inline ? "group" : onSignOut ? "menu" : undefined}
      aria-label={inline ? "Действия с игроком" : onSignOut ? "Действия с профилем" : undefined}
      style={inline ? undefined : { ...menuPosition, visibility: menuPosition ? "visible" : "hidden" }}
    >
      {/* Полный профиль */}
      {onOpenFullProfile && (
        <button
          className="mini-profile-more-menu__item"
          role={onSignOut ? "menuitem" : undefined}
          onClick={handleFullProfile}
        >
          <span className="mini-profile-more-menu__icon"><ProfileIcon name="user" size={18} /></span>
          <span>Полный профиль</span>
        </button>
      )}

      {onSignOut ? <button type="button" role="menuitem" className="mini-profile-more-menu__item mini-profile-more-menu__item--danger" disabled={actionLoading === "signout"} onClick={async () => {
        setActionLoading("signout");
        await onSignOut();
        setActionLoading(null);
      }}><span className="mini-profile-more-menu__icon"><ProfileIcon name="exit" size={18} /></span><span>Выйти из аккаунта</span></button> : <>
      {/* Пригласить в клан */}
      {canInviteToClan && !isBlocked && (
        <button
          className="mini-profile-more-menu__item"
          onClick={handleInviteToClan}
          disabled={Boolean(actionLoading) || clanInvited}
        >
          <span className="mini-profile-more-menu__icon"><ProfileIcon name="userPlus" size={18} /></span>
          <span>
            {clanInvited ? "Приглашение отправлено" : actionLoading === "invite" ? "Отправка…" : "Пригласить в клан"}
          </span>
        </button>
      )}

      <div className="mini-profile-more-menu__divider" />

      {/* Игнорировать */}
      <button
        className="mini-profile-more-menu__item mini-profile-more-menu__item--warning"
        onClick={handleIgnore}
        disabled={Boolean(actionLoading)}
      >
        <span className="mini-profile-more-menu__icon">
          <ProfileIcon name="eye" size={18} />
        </span>
        <span>
          {actionLoading === "ignore"
            ? "Загрузка..."
            : isIgnored
              ? "Убрать из игнора"
              : "Игнорировать"}
        </span>
      </button>

      {/* Заблокировать */}
      <button
        className="mini-profile-more-menu__item mini-profile-more-menu__item--danger"
        onClick={handleBlock}
        disabled={Boolean(actionLoading)}
      >
        <span className="mini-profile-more-menu__icon">
          <ProfileIcon name="lock" size={18} />
        </span>
        <span>
          {actionLoading === "block"
            ? "Загрузка..."
            : isBlocked
              ? "Разблокировать"
              : "Заблокировать"}
        </span>
      </button>

      <div className="mini-profile-more-menu__divider" />

      {/* Пожаловаться */}
      <button
        className="mini-profile-more-menu__item mini-profile-more-menu__item--danger"
        onClick={handleReport}
        disabled={Boolean(actionLoading)}
      >
        <span className="mini-profile-more-menu__icon"><ProfileIcon name="flag" size={18} /></span>
        <span>Пожаловаться</span>
      </button>
      </>}
      {!showReportModal && actionError && <p className="mini-profile-more-menu__feedback pc-error" role="alert">{actionError}</p>}
      {notice && <p className="mini-profile-more-menu__feedback" role="status">{notice}</p>}
    </div>
  );

  const reportModalContent = showReportModal && (
    <div
      className="pc-profile mini-profile-report-modal__overlay"
      data-profile-layer={layerId}
      onClick={handleCloseReportModal}
      onKeyDown={event => {
        if (event.key === "Escape") {
          event.preventDefault(); event.stopPropagation(); handleCloseReportModal();
        }
        if (event.key === "Tab") {
          const items = [...reportRef.current.querySelectorAll('button:not(:disabled), input, textarea')];
          const first = items[0], last = items[items.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus({ preventScroll: true }); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus({ preventScroll: true }); }
        }
      }}
    >
      <div
        ref={reportRef}
        className="mini-profile-report-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Пожаловаться на профиль"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mini-profile-report-modal__header">
          <h3>Пожаловаться на профиль</h3>
          <button
            type="button"
            className="mini-profile-report-modal__close"
            aria-label="Закрыть жалобу"
            onClick={handleCloseReportModal}
          >
            <ProfileIcon name="close" size={18}/>
          </button>
        </div>

        <div className="mini-profile-report-modal__content">
          <p className="mini-profile-report-modal__subtitle">
            Выберите причину жалобы на профиль пользователя{" "}
            <strong>{profile?.nickname}</strong>
          </p>

          <div className="mini-profile-report-modal__reasons">
            {REPORT_REASONS.map((reason) => (
              <label
                key={reason.value}
                className="mini-profile-report-modal__reason"
              >
                <input
                  type="radio"
                  name="reportReason"
                  value={reason.value}
                  checked={reportReason === reason.value}
                  onChange={(e) => setReportReason(e.target.value)}
                />
                <span>{reason.label}</span>
              </label>
            ))}
          </div>

          <textarea
            aria-label="Комментарий к жалобе"
            className="mini-profile-report-modal__comment"
            placeholder="Дополнительный комментарий (необязательно)"
            value={reportComment}
            onChange={(e) => setReportComment(e.target.value)}
            maxLength={500}
          />
          {actionError && <p className="pc-error" role="alert">{actionError}</p>}
        </div>

        <div className="mini-profile-report-modal__footer">
          <button
            className="mini-profile-report-modal__btn mini-profile-report-modal__btn--cancel"
            onClick={handleCloseReportModal}
          >
            Отмена
          </button>
          <button
            className="mini-profile-report-modal__btn mini-profile-report-modal__btn--submit"
            onClick={handleSubmitReport}
            disabled={!reportReason || reportLoading}
          >
            {reportLoading ? "Отправка..." : "Отправить"}
          </button>
        </div>
      </div>
    </div>
  );

  if (inline) return <>{menuContent}{reportModalContent && createPortal(reportModalContent, document.body)}</>;
  return createPortal(
    <>
      {menuContent}
      {reportModalContent}
    </>,
    portalTarget || document.body,
  );
}
