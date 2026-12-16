import { flushSync } from "react-dom";
export function transitionProfile(action) {
  if (
    !document.startViewTransition ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return action();
  const transition = document.startViewTransition(() => flushSync(action));
  transition.ready.catch(() => {});
  transition.finished.catch(() => {});
}
