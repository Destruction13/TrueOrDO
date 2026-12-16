import { useSyncExternalStore } from "react";
import { useSettings } from "../../context/SettingsContext";

const motionQuery = "(prefers-reduced-motion: reduce)";

function subscribeToMotionPreference(onChange) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getMotionPreference() {
  return window.matchMedia(motionQuery).matches;
}

export function useAliasMotionPreference() {
  const { settings, updateSettings } = useSettings();
  const reducedMotion = useSyncExternalStore(
    subscribeToMotionPreference,
    getMotionPreference,
    () => false,
  );
  const motionPaused = settings.aliasEntryMotionPaused === true;
  return {
    reducedMotion,
    motionPaused,
    toggleMotion: () => updateSettings({ aliasEntryMotionPaused: !motionPaused }),
  };
}

