import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { messageMenuPosition } from "./messageMenuPosition";

export default function SocialContextMenu({ id, label, anchor, opener, busy, focusKey, onClose, children }) {
  const menu = useRef(null);
  const [position, setPosition] = useState(null);
  useLayoutEffect(() => {
    const element = menu.current;
    const place = () => {
      const viewport = window.visualViewport;
      const next = messageMenuPosition(anchor, element.getBoundingClientRect(), {
        width: viewport?.width || window.innerWidth, height: viewport?.height || window.innerHeight,
        left: viewport?.offsetLeft || 0, top: viewport?.offsetTop || 0,
      });
      setPosition(previous => previous && Object.keys(next).every(key => previous[key] === next[key]) ? previous : next);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    return () => observer.disconnect();
  }, [anchor]);
  useLayoutEffect(() => {
    if (position) (menu.current?.querySelector('[data-menu-cancel]') || menu.current?.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
  }, [Boolean(position), focusKey]);
  useEffect(() => {
    const outside = event => { if (!menu.current?.contains(event.target) && !opener?.contains(event.target)) onClose(); };
    const moved = event => { if (!menu.current?.contains(event.target)) onClose(); };
    const dismiss = () => onClose();
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("scroll", moved, true);
    window.addEventListener("resize", dismiss);
    window.addEventListener("blur", dismiss);
    window.visualViewport?.addEventListener("resize", dismiss);
    window.visualViewport?.addEventListener("scroll", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("scroll", moved, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("blur", dismiss);
      window.visualViewport?.removeEventListener("resize", dismiss);
      window.visualViewport?.removeEventListener("scroll", dismiss);
    };
  }, [opener, onClose]);
  const navigate = event => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(true); return; }
    if (event.key === "Tab") { onClose(true); return; }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const items = [...menu.current.querySelectorAll('button:not(:disabled)')];
    const current = items.indexOf(document.activeElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (current + (event.key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
    items[next]?.focus({ preventScroll: true });
  };
  return createPortal(<div ref={menu} id={id} className="social-message-menu" role="menu" aria-label={label} aria-busy={busy} style={{ ...position, visibility: position ? "visible" : "hidden" }} onKeyDown={navigate} onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }} onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && !opener?.contains(event.relatedTarget)) onClose(); }}>{children}</div>, document.body);
}
