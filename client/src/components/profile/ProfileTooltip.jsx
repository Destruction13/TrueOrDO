import { cloneElement, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Keep hints above scrolling panels and native dialogs without changing their layout.
export default function ProfileTooltip({ children, content, disabled = false }) {
  const id = useId();
  const timer = useRef(null);
  const tooltip = useRef(null);
  const [anchor, setAnchor] = useState(null);
  const [position, setPosition] = useState(null);
  const [visible, setVisible] = useState(false);
  const dismissTimer = useRef(null), suppressed = useRef(false), revealFrame=useRef(null);
  const hide = () => {
    clearTimeout(timer.current);
    cancelAnimationFrame(revealFrame.current);
    setVisible(false);
    clearTimeout(dismissTimer.current);
    dismissTimer.current = setTimeout(() => { setAnchor(null); setPosition(null); }, 140);
  };
  const show = (target, delay) => {
    clearTimeout(timer.current);
    if (disabled || suppressed.current || target.getAttribute('aria-expanded') === 'true') return;
    clearTimeout(dismissTimer.current);
    timer.current = setTimeout(() => {
      if (!target.isConnected || suppressed.current) return;
      document.dispatchEvent(new CustomEvent("pc:profile-tooltip:show", { detail: id }));
      setAnchor(target);
    }, delay);
  };
  useEffect(() => () => { clearTimeout(timer.current); clearTimeout(dismissTimer.current); cancelAnimationFrame(revealFrame.current); }, []);
  useEffect(() => { if (disabled) hide(); }, [disabled]);
  useEffect(() => {
    const replace = event => { if (event.detail !== id) hide(); };
    document.addEventListener("pc:profile-tooltip:show", replace);
    return () => document.removeEventListener("pc:profile-tooltip:show", replace);
  }, [id]);
  useEffect(() => {
    if (!anchor) return;
    const escape = (event) => { if (event.key === "Escape") hide(); };
    document.addEventListener("scroll", hide, true);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("scroll", hide, true);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", hide);
    };
  }, [anchor]);
  useLayoutEffect(() => {
    if (!anchor || !tooltip.current) return;
    const target = anchor.getBoundingClientRect();
    const hint = tooltip.current.getBoundingClientRect();
    const dialog = anchor.closest("dialog")?.getBoundingClientRect();
    const leftEdge = Math.max(8, (dialog?.left || 0) + 8);
    const rightEdge = Math.min(window.innerWidth - 8, (dialog?.right || window.innerWidth) - 8);
    const above = target.top - hint.height - 10;
    const below = above < Math.max(8, (dialog?.top || 0) + 8);
    const left = Math.max(leftEdge, Math.min(target.left + target.width / 2 - hint.width / 2, rightEdge - hint.width));
    setPosition({
      left,
      top: below ? target.bottom + 10 : above,
      "--pc-tooltip-arrow": `${Math.max(10, Math.min(hint.width - 10, target.left + target.width / 2 - left))}px`,
      "--pc-tooltip-pointer-top": below ? "-4px" : "calc(100% - 4px)",
    });
    const frame = requestAnimationFrame(() => setVisible(true));
    revealFrame.current=frame;
    return () => cancelAnimationFrame(frame);
  }, [anchor, content]);
  const handle = (name, callback) => (event) => {
    children.props[name]?.(event);
    callback(event);
  };
  return <>
    {cloneElement(children, {
      "aria-describedby": [children.props["aria-describedby"], anchor && visible ? id : null].filter(Boolean).join(" ") || undefined,
      onPointerEnter: handle("onPointerEnter", (event) => { suppressed.current = false; if (event.pointerType !== "touch") show(event.currentTarget, 600); }),
      onPointerLeave: handle("onPointerLeave", () => { suppressed.current = false; hide(); }),
      onFocus: handle("onFocus", (event) => { if (event.currentTarget.matches(':focus-visible')) show(event.currentTarget, 300); }),
      onBlur: handle("onBlur", hide),
      onPointerDown: handle("onPointerDown", () => { suppressed.current = true; hide(); }),
      onClick: handle("onClick", () => { suppressed.current = true; hide(); }),
    })}
    {anchor && createPortal(
      <div ref={tooltip} id={id} role="tooltip" aria-hidden={!visible} data-visible={visible} className="pc-profile-tooltip" style={{ ...position, visibility: position ? "visible" : "hidden" }}>{content}</div>,
      anchor.closest("dialog") || document.body,
    )}
  </>;
}
