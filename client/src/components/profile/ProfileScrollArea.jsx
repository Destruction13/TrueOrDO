import { useId, useLayoutEffect, useRef, useState } from "react";
import "./ProfileScrollArea.css";

export default function ProfileScrollArea({ as: Tag = "div", className = "", children, "aria-label": label }) {
  const view = useRef(null), content = useRef(null), rail = useRef(null), drag = useRef(null);
  const id = useId();
  const [metrics, setMetrics] = useState({ max: 0, top: 0, height: 0, travel: 0, page: 0 });
  const [dragging, setDragging] = useState(false);
  const measure = () => {
    if (!view.current || !rail.current) return;
    const element = view.current, length = rail.current.clientHeight;
    const max = Math.max(0, element.scrollHeight - element.clientHeight);
    const height = Math.min(length, Math.max(32, length * element.clientHeight / (element.scrollHeight || 1)));
    const next = { max, height, travel: Math.max(0, length - height), top: Math.max(0, Math.min(max, element.scrollTop)), page: element.clientHeight };
    setMetrics(previous => Object.keys(next).every(key => next[key] === previous[key]) ? previous : next);
  };
  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    [view.current, content.current, rail.current].filter(Boolean).forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, []);
  const scroll = top => {
    if (!view.current) return;
    view.current.scrollTop = Math.max(0, Math.min(metrics.max, top));
    measure();
  };
  const thumbTop = metrics.max ? metrics.top / metrics.max * metrics.travel : 0;
  const endDrag = () => { drag.current = null; setDragging(false); };
  return <Tag className={`pc-scroll-area ${className}${dragging ? " pc-scroll-area--dragging" : ""}`} aria-label={label}>
    <div ref={view} id={id} className="pc-scroll-area__view" aria-label={label ? `Содержимое: ${label}` : "Содержимое профиля"} onScroll={measure} tabIndex={metrics.max > 0 ? 0 : -1}>
      <div ref={content} className="pc-scroll-area__content">{children}</div>
    </div>
    <div ref={rail} className="pc-scroll-area__rail" role="scrollbar" aria-label={label ? `Прокрутка: ${label}` : "Прокрутка профиля"}
      aria-controls={id} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={Math.ceil(metrics.max)} aria-valuenow={Math.round(metrics.top)}
      aria-hidden={metrics.max <= 0} tabIndex={metrics.max > 0 ? 0 : -1}
      onPointerDown={event => {
        if (event.button !== 0 || !metrics.max) return;
        event.preventDefault();
        const localY = event.clientY - rail.current.getBoundingClientRect().top;
        const offset = event.target.closest(".pc-scroll-area__thumb") ? localY - thumbTop : metrics.height / 2;
        drag.current = { pointerId: event.pointerId, offset };
        setDragging(true);
        event.currentTarget.setPointerCapture(event.pointerId);
        scroll((localY - offset) / (metrics.travel || 1) * metrics.max);
      }}
      onPointerMove={event => {
        if (drag.current?.pointerId !== event.pointerId) return;
        scroll((event.clientY - rail.current.getBoundingClientRect().top - drag.current.offset) / (metrics.travel || 1) * metrics.max);
      }}
      onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}
      onWheel={event => { event.stopPropagation(); scroll(metrics.top + event.deltaY); }}
      onKeyDown={event => {
        const positions = { ArrowUp: metrics.top - 40, ArrowDown: metrics.top + 40, PageUp: metrics.top - metrics.page * .9, PageDown: metrics.top + metrics.page * .9, Home: 0, End: metrics.max };
        if (!(event.key in positions)) return;
        event.preventDefault(); event.stopPropagation(); scroll(positions[event.key]);
      }}
    ><div className="pc-scroll-area__thumb" style={{ height: metrics.height, transform: `translateY(${thumbTop}px)` }} /></div>
  </Tag>;
}
