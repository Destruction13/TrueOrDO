import { useState } from "react";
import { presenceText } from "./socialModel";

export function SocialIcon({ name, size = 20, ...props }) {
  const paths = {
    friends: <><circle cx="9" cy="8" r="3.5"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M16 5a3.5 3.5 0 0 1 0 7m3 3a6 6 0 0 1 3 5"/></>,
    chat: <path d="M21 11a9 9 0 0 1-9 9H3l2-5a9 9 0 1 1 16-4Z"/>,
    search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    close: <path d="m6 6 12 12M6 18 18 6"/>,
    minus: <path d="M5 12h14"/>,
    expand: <path d="M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6"/>,
    collapse: <path d="M3 9h6V3m6 0v6h6M9 21v-6H3m18 0h-6v6"/>,
    chevron: <path d="m9 5 7 7-7 7"/>,
    down: <path d="m6 9 6 6 6-6"/>,
    back: <path d="M20 12H4m6-6-6 6 6 6"/>,
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>,
    more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
    send: <><path d="m21 3-7 18-4-7-7-4Z"/><path d="m10 14 11-11"/></>,
    game: <><path d="M7 7h10a4 4 0 0 1 4 3l1 7a3 3 0 0 1-5 2l-2-2H9l-2 2a3 3 0 0 1-5-2l1-7a4 4 0 0 1 4-3Z"/><path d="M6 12h4m-2-2v4m7-2h.01m3 2h.01"/></>,
    request: <><circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 7 0 0 1 12-5m5-6v8m-4-4h8"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    shield: <><path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/></>,
    user: <><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>,
    copy: <><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 7a7 7 0 0 1 12-1l2 6M4 12l2 6a7 7 0 0 0 12-1"/></>,
    edit: <><path d="m15 4 5 5M4 20l5-1L20 8a2 2 0 0 0-5-5L4 14Z"/></>,
    reply: <path d="m9 5-7 7 7 7V14c7 0 11 2 13 6 0-9-4-12-13-12Z"/>,
    forward: <path d="m15 5 7 7-7 7v-5C8 14 4 16 2 20 2 11 6 8 15 8Z"/>,
    trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></>,
    volume: <><path d="m11 4-6 5H2v6h3l6 5Z"/><path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name] || paths.chat}</svg>;
}

export function SocialAvatar({ user, size = "normal", presence = true }) {
  const [failed, setFailed] = useState(false);
  const image = user?.avatarUrl || user?.avatar;
  return <span className={`social-avatar social-avatar--${size}`}>
    {image && !failed ? <img src={image} alt="" onError={() => setFailed(true)} /> : <span className="social-avatar__letter">{(user?.nickname || user?.name || "?").slice(0, 1).toUpperCase()}</span>}
    {presence && <i className={`social-presence social-presence--${user?.onlineStatus || "offline"}`} aria-label={presenceText(user || {})} />}
  </span>;
}

export function SocialIconButton({ icon, label, className = "", ...props }) {
  return <button type="button" className={`social-icon-button ${className}`} title={label} aria-label={label} {...props}><SocialIcon name={icon} size={18}/></button>;
}

export function SocialEmpty({ icon = "friends", title, children, action }) {
  return <div className="social-empty"><SocialIcon name={icon} size={28}/><strong>{title}</strong>{children && <div className="social-empty__description">{children}</div>}{action}</div>;
}

export function SocialSkeleton() {
  return <div className="social-skeleton" role="status" aria-label="Загружаем список">{[0, 1, 2, 3].map(i => <div key={i}><i/><span/><span/></div>)}</div>;
}
