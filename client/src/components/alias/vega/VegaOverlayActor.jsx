import { useEffect, useRef, useState } from "react";
import clips from "./overlayClips.json";
import { clampPlacement, clipAnchor, placeAtTarget, routePose, sourceToViewport } from "./overlayMotion";

const MEDIA = "/mascots/vega/overlay/";
const NAMES = ["idle", "greet", "walk", "backstep", "reach", "reach-low", "lower", "lower-low"];
const abortError = () => new DOMException("Character route changed", "AbortError");

function waitEvent(node, name, signal) {
  return new Promise((resolve, reject) => {
    const done = () => { clean(); resolve(); };
    const fail = () => { clean(); reject(new Error("Character media unavailable")); };
    const abort = () => { clean(); reject(abortError()); };
    function clean() { node.removeEventListener(name, done); node.removeEventListener("error", fail); signal.removeEventListener("abort", abort); }
    if (signal.aborted) return abort();
    node.addEventListener(name, done, { once: true }); node.addEventListener("error", fail, { once: true });
    signal.addEventListener("abort", abort, { once: true });
    if (node.error) fail();
  });
}

export default function VegaOverlayActor({ step, targetFor, slot, reduced, paused, onPose, onPhase }) {
  const actor = useRef(null), poster = useRef(null), shadow = useRef(null), videos = useRef({}), active = useRef(null), current = useRef(null), greeted = useRef(false);
  const pausedRef = useRef(paused), poseCallback = useRef(onPose), phaseCallback = useRef(onPhase);
  const previousSetup = useRef(null);
  const [failed, setFailed] = useState(false), [layout, setLayout] = useState(0);
  poseCallback.current = onPose; phaseCallback.current = onPhase; pausedRef.current = paused;

  useEffect(() => {
    let frame;
    const update = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => setLayout(x => x + 1)); };
    const observer = new ResizeObserver(update);
    if (slot.current) observer.observe(slot.current);
    const form = document.querySelector(".al-entry__start");
    if (form) observer.observe(form);
    window.addEventListener("resize", update); window.addEventListener("scroll", update, { passive: true });
    return () => { observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener("resize", update); window.removeEventListener("scroll", update); };
  }, [slot]);

  useEffect(() => {
    function sync() {
      const video = videos.current[active.current];
      if (!video) return;
      if (pausedRef.current || document.hidden) video.pause();
      else video.play()?.catch(() => setFailed(true));
    }
    sync(); document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [paused]);

  useEffect(() => {
    const controller = new AbortController(), { signal } = controller;
    let frame;
    const viewport = { width: innerWidth, height: innerHeight }, box = slot.current?.getBoundingClientRect();
    if (!box) return;
    const stamp = [innerWidth, innerHeight, box.left, box.top, box.width, box.height].join(":");
    const relayout = previousSetup.current?.step === step && previousSetup.current?.stamp !== stamp;
    previousSetup.current = { step, stamp };
    const scale = Math.min(.76, Math.max(.44, box.height / 705));
    const restRoot = [box.left + box.width * (innerWidth < 1200 ? .78 : .68), Math.min(innerHeight - 68, box.bottom - 10)];
    const idlePlacement = clampPlacement({ clip: clips.idle, placement: { x: restRoot[0] - clips.idle.anchors.root[0] * scale, y: restRoot[1] - clips.idle.anchors.root[1] * scale, scale }, viewport, margin: 18 });
    const gesture = step === "code" ? "reach-low" : "reach";
    const target = step && targetFor(step)?.getBoundingClientRect();
    const destination = target ? placeAtTarget({ clip: clips[gesture], target, viewport, scale, minScale: .3, maxScale: scale, margin: 16, alignment: [.08, .58] }) : null;

    function draw(placement, name, time = 0) {
      if (signal.aborted || !actor.current) return;
      actor.current.style.transform = `translate3d(${placement.x}px,${placement.y}px,0) scale(${placement.scale})`;
      actor.current.dataset.clip = name; actor.current.dataset.time = time.toFixed(3);
      const localRoot = clipAnchor(clips[name] ?? clips.idle, "root", time);
      const root = sourceToViewport(localRoot, placement);
      if (shadow.current) { shadow.current.style.left = (localRoot[0] - 142) + "px"; shadow.current.style.top = (localRoot[1] - 9) + "px"; }
      if (actor.current.dataset.media === "poster" && poster.current) {
        const source = MEDIA + (name === "reach-low" ? "point-low.webp" : name === "reach" ? "point.webp" : "base.webp");
        if (!poster.current.src.endsWith(source)) poster.current.src = source;
      }
      current.current = { ...placement, root, name, time };
      const finger = name.startsWith("reach") ? sourceToViewport(clipAnchor(clips[name], "fingertip", time), placement) : null;
      actor.current.dataset.fingerX = finger?.[0] ?? ""; actor.current.dataset.fingerY = finger?.[1] ?? "";
      poseCallback.current?.({ ...placement, root, finger, name, time });
    }
    function show(name) {
      active.current = name;
      for (const [key, node] of Object.entries(videos.current)) {
        if (node) { node.style.visibility = key === name ? "visible" : "hidden"; if (key !== name) node.pause(); }
      }
      if (actor.current) actor.current.dataset.media = "video";
    }
    async function play(name, { start = clips[name].start ?? 0, end = clips[name].duration, loop = false, placement, route } = {}) {
      if (signal.aborted) throw abortError();
      const video = videos.current[name];
      if (!video) throw new Error("Missing character video");
      video.preload = "auto";
      if (video.readyState < 2) { video.load(); await waitEvent(video, "loadeddata", signal); }
      if (Math.abs(video.currentTime - start) > .04) { video.currentTime = start; await waitEvent(video, "seeked", signal); }
      if (signal.aborted) throw abortError();
      video.playbackRate = name === "idle" ? 1 : name === "lower" ? 2 : 1.2;
      show(name);
      if (!pausedRef.current && !document.hidden) await video.play();
      return new Promise((resolve, reject) => {
        const abort = () => { cancelAnimationFrame(frame); signal.removeEventListener("abort", abort); reject(abortError()); };
        signal.addEventListener("abort", abort, { once: true });
        function tick() {
          if (signal.aborted) return;
          const time = video.currentTime;
          draw(route ? routePose({ clip: clips[name], time, ...route, viewport }) : placement, name, time);
          if (time >= end - .025 || video.ended) {
            if (loop) { video.currentTime = start; if (!pausedRef.current && !document.hidden) video.play()?.catch(reject); }
            else { video.pause(); signal.removeEventListener("abort", abort); resolve(); return; }
          }
          frame = requestAnimationFrame(tick);
        }
        frame = requestAnimationFrame(tick);
      });
    }
    async function run() {
      if (reduced || failed) {
        for (const video of Object.values(videos.current)) video?.pause();
        active.current = null;
        if (actor.current) actor.current.dataset.media = "poster";
        draw(destination ?? idlePlacement, destination ? gesture : "idle"); phaseCallback.current?.("rest"); return;
      }
      if (relayout) {
        if (destination) {
          phaseCallback.current?.("contact");
          await play(gesture, { start: clips[gesture].holdStart, end: clips[gesture].holdEnd, loop: true, placement: destination });
        } else {
          phaseCallback.current?.("idle");
          await play("idle", { end: clips.idle.duration - .08, loop: true, placement: idlePlacement });
        }
        return;
      }
      const placement = current.current ?? idlePlacement;
      if (!current.current) draw(idlePlacement, "idle");
      if (placement.name?.startsWith("reach")) {
        phaseCallback.current?.("lower");
        await play(placement.name === "reach-low" ? "lower-low" : "lower", { placement });
      }
      if (!greeted.current && step === "create") {
        phaseCallback.current?.("greet"); await play("greet", { placement }); greeted.current = true;
      }
      if (!destination) {
        const from = current.current?.root ?? restRoot;
        const to = sourceToViewport(clips.idle.anchors.root, idlePlacement);
        if (Math.hypot(to[0] - from[0], to[1] - from[1]) > 18) {
          phaseCallback.current?.("walk");
          await play(to[0] < from[0] ? "backstep" : "walk", { route: { from, to, scale: idlePlacement.scale } });
        }
        phaseCallback.current?.("idle");
        await play("idle", { end: clips.idle.duration - .08, loop: true, placement: idlePlacement }); return;
      }
      const from = current.current?.root ?? restRoot, to = sourceToViewport(clips[gesture].anchors.root, destination);
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) > 18) {
        phaseCallback.current?.("walk");
        await play(to[0] < from[0] ? "backstep" : "walk", { route: { from, to, scale: destination.scale } });
      }
      phaseCallback.current?.("reach"); await play(gesture, { placement: destination });
      phaseCallback.current?.("contact");
      const node = targetFor(step); if (node) node.dataset.vegaContact = "true";
      await play(gesture, { start: clips[gesture].holdStart, end: clips[gesture].holdEnd, loop: true, placement: destination });
    }
    run().catch(error => { if (error.name !== "AbortError" && !signal.aborted) setFailed(true); });
    return () => {
      controller.abort(); cancelAnimationFrame(frame);
      for (const video of Object.values(videos.current)) video?.pause();
      for (const node of document.querySelectorAll("[data-vega-contact]")) delete node.dataset.vegaContact;
    };
  }, [step, reduced, failed, layout, slot, targetFor]);

  return <div ref={actor} className="alias-vega-actor" data-media="poster" aria-hidden="true">
    <span ref={shadow} className="alias-vega-actor__shadow" />
    <img ref={poster} className="alias-vega-actor__poster" src={MEDIA + "base.webp"} width={clips.width} height={clips.height} alt="" />
    {!reduced && !failed && NAMES.map(name => <video key={name} ref={node => { videos.current[name] = node; }} className="alias-vega-actor__video" src={MEDIA + name + ".webm"} width={clips.width} height={clips.height} muted playsInline preload="metadata" tabIndex={-1} onError={() => setFailed(true)} />)}
  </div>;
}
