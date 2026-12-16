import { useCallback, useEffect, useId, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import AuthScreen from "./components/auth/AuthScreen";
import "./components/auth/AuthModalRoute.css";

export default function AuthModalRoute({ mode = "login" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const panelRef = useRef(null);
  const titleId = useId();
  const backgroundLocation = location.state?.backgroundLocation;

  const handleClose = useCallback(() => {
    navigate(backgroundLocation ? -1 : "/");
  }, [navigate, backgroundLocation]);

  // Lock page scroll while modal is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    const opener = document.activeElement;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => {
      panelRef.current?.querySelector("h2")?.focus({ preventScroll: true });
    });
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...(panelRef.current?.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex="0"]') || [])]
        .filter((element) => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first) { event.preventDefault(); return; }
      if (!focusable.includes(document.activeElement) || (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [handleClose]);

  return (
    <div className="auth-modal-route" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="auth-modal-route__backdrop" aria-hidden="true" onClick={handleClose} />
      <div className="auth-modal-route__panel" ref={panelRef}>
        <div className="auth-modal-route__content">
          <AuthScreen
            appearance="light"
            titleId={titleId}
            initialMode={mode}
            onSuccess={handleClose}
            onClose={handleClose}
          />
        </div>
      </div>
    </div>
  );
}
