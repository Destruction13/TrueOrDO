import { useEffect, useRef } from "react";
export { useAliasMotionPreference } from "./useAliasMotionPreference";
import "./AliasEntryScene.css";

const artPath = "/illustrations/alias";
const motionQuery = "(prefers-reduced-motion: reduce)";
const lightSources = {
  day: [
    { image: "day-glint", peak: 0.68, delay: 8700, spread: 3200, duration: 1700 },
  ],
  night: [
    { image: "red-dip", peak: 0.7, delay: 7200, spread: 3300, duration: 930 },
    { image: "violet-dip", peak: 0.62, delay: 11900, spread: 4900, duration: 1400 },
  ],
};

export default function AliasEntryScene({ theme, motionPaused }) {
  const stage = useRef(null);
  const sources = lightSources[theme];

  useEffect(() => {
    const scene = stage.current;
    const media = window.matchMedia(motionQuery);
    if (motionPaused || typeof Element.prototype.animate !== "function") return;

    const channels = sources.map((source) => ({
      ...source,
      layer: scene.querySelector(`[data-light-source="${source.image}"]`),
      timer: undefined,
      animation: undefined,
    }));
    let onScreen = !("IntersectionObserver" in window);

    function reset() {
      for (const channel of channels) {
        window.clearTimeout(channel.timer);
        channel.animation?.cancel();
        channel.animation = undefined;
      }
    }

    function schedule(channel, first = false) {
      const { layer, peak, delay, spread, duration } = channel;
      channel.timer = window.setTimeout(() => {
        if (layer.complete && layer.naturalWidth) {
          channel.animation = layer.animate(
            [{ opacity: 0 }, { opacity: peak, offset: 0.45 }, { opacity: 0 }],
            { duration, easing: "ease-in-out" },
          );
        }
        schedule(channel);
      }, first ? delay * 0.65 : delay + Math.random() * spread);
    }

    function sync() {
      reset();
      if (onScreen && !document.hidden && !media.matches) {
        channels.forEach((channel) => schedule(channel, true));
      }
    }

    const observer = "IntersectionObserver" in window
      ? new IntersectionObserver(([entry]) => {
          onScreen = entry.isIntersecting;
          sync();
        })
      : null;
    observer?.observe(scene);
    media.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      observer?.disconnect();
      media.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      reset();
    };
  }, [motionPaused, sources]);

  return (
    <div className="alias-entry-scene" ref={stage} aria-hidden="true">
      <div className="alias-entry-scene__world">
        <img
          className="alias-entry-scene__image"
          src={`${artPath}/vitra-${theme}.webp`}
          width="1672"
          height="941"
          fetchPriority="high"
          alt=""
        />
        {sources.map(({ image }) => (
          <img
            key={image}
            className="alias-entry-scene__light"
            data-light-source={image}
            src={`${artPath}/${image}.webp`}
            decoding="async"
            fetchPriority="low"
            loading="lazy"
            alt=""
          />
        ))}
      </div>
    </div>
  );
}
