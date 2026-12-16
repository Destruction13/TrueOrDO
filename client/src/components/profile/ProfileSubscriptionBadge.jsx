import { useEffect, useState } from "react";
import "./ProfileSubscriptionBadge.css";

export function activeSubscriptionTier(subscription, now = Date.now()) {
  const tier = subscription?.tier?.toLowerCase();
  if (!["vip", "pro"].includes(tier)) return null;
  if (subscription.status && subscription.status.toLowerCase() !== "active") return null;
  if (subscription.startDate && !(Date.parse(subscription.startDate) <= now)) return null;
  if (subscription.endDate && !(Date.parse(subscription.endDate) > now)) return null;
  return tier;
}

export default function ProfileSubscriptionBadge({ subscription }) {
  const [clock, updateClock] = useState(0);
  useEffect(() => {
    const end = Date.parse(subscription?.endDate);
    if (!Number.isFinite(end) || end <= Date.now()) return;
    const timer = setTimeout(() => updateClock(value => value + 1), Math.min(end - Date.now() + 20, 2147483647));
    return () => clearTimeout(timer);
  }, [subscription?.endDate, clock]);
  const tier = activeSubscriptionTier(subscription);
  if (!tier) return null;
  return <span className={`pc-membership pc-membership--${tier}`} role="img"
    aria-label={`Действующая подписка ${tier.toUpperCase()}`} title={`Действующая подписка ${tier.toUpperCase()}`}>
    <svg className="pc-membership__emblem" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {tier === "vip" ? <><path className="pc-membership__material" d="m3 6 4 3 5-6 5 6 4-3-3 13H6Z" /><path className="pc-membership__detail" d="M6 15h12M8 11l1 2m7-2-1 2" /><circle cx="12" cy="10" r="1.2" fill="currentColor" /></>
        : <><path className="pc-membership__material" d="m12 2 8 5v10l-8 5-8-5V7Z" /><path className="pc-membership__detail" d="m4 7 8 5 8-5m-8 5v10M9 4l6 16" /><path d="m12 7 1.5 3.5L17 12l-3.5 1.5L12 17l-1.5-3.5L7 12l3.5-1.5Z" fill="currentColor" /></>}
    </svg>
    <b>{tier.toUpperCase()}</b>
    <svg className="pc-membership__spark" viewBox="0 0 12 12" aria-hidden="true"><path d="m6 0 1.7 4.3L12 6l-4.3 1.7L6 12 4.3 7.7 0 6l4.3-1.7Z" fill="currentColor" /></svg>
  </span>;
}
