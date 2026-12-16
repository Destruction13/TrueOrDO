import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import VegaOverlayActor from "./vega/VegaOverlayActor";
import "./AliasVegaGuide.css";

const DESKTOP = "(min-width: 1024px)";
const REDUCED = "(prefers-reduced-motion: reduce)";
const SEEN = "alias:vega-guide:overlay-v1";
const MESSAGES = {
  create: { title: "Я тут всё организовала. Почти.", copy: "«Создать комнату» — и вечеринка твоя. Получишь код и отправишь друзьям. Красивый выход я беру на себя.", next: "Продолжить" },
  join: { title: "А, тебя уже позвали?", copy: "Тогда нажми «Присоединиться». Надеюсь, друзья уже всё устроили. Мне останется эффектно появиться." },
  code: { title: "Шесть знаков — и ты в компании.", copy: "Сюда — код, который прислали друзья. Буквы и цифры, всё просто. Нажми «Понятно» и заполняй. Я пока порепетирую победу.", next: "Понятно" },
};
const STEPS = Object.keys(MESSAGES);
function useMedia(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query), update = () => setMatches(media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}
export function useAliasVegaTour(initialCode) {
  const desktop = useMedia(DESKTOP);
  const [tour, setTour] = useState(() => {
    if (initialCode) return null;
    try { if (localStorage.getItem(SEEN)) return null; } catch { /* Storage is optional. */ }
    return "create";
  });
  const finish = useCallback(() => {
    setTour(null);
    try { localStorage.setItem(SEEN, "1"); } catch { /* This visit is still dismissed. */ }
  }, []);
  return { desktop, step: desktop && !initialCode ? tour : null, setStep: setTour, finish };
}
function TypedCopy({ copy, reduced }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const started = performance.now(); let frame;
    function write(now) {
      const next = Math.min(copy.length, Math.floor((now - started) / 22));
      setCount(next);
      if (next < copy.length) frame = requestAnimationFrame(write);
    }
    frame = requestAnimationFrame(write);
    return () => cancelAnimationFrame(frame);
  }, [copy, reduced]);
  return <span className="alias-vega-copy" aria-hidden="true">
    <span className="alias-vega-copy__reserve">{copy}</span>
    <span className="alias-vega-copy__typed">{reduced ? copy : copy.slice(0, count)}{!reduced && count < copy.length && <i />}</span>
  </span>;
}
export default function AliasVegaGuide({ step, targetFor, onNext, onFinish, onReplay, descriptionId, allowReplay }) {
  const reduced = useMedia(REDUCED);
  const [paused, setPaused] = useState(false), [phase, setPhase] = useState("idle");
  const [portalRoot, setPortalRoot] = useState(null);
  const slot = useRef(null), bubble = useRef(null), controls = useRef(null);
  const titleId = useId(), message = MESSAGES[step];
  useEffect(() => { setPortalRoot(slot.current?.closest(".alias-page") ?? document.body); }, []);
  const positionBubble = useCallback(pose => {
    if (!bubble.current) return;
    const intro = slot.current?.closest(".al-entry__intro");
    const heading = intro?.querySelector(".al-entry__heading")?.getBoundingClientRect();
    const left = (intro?.getBoundingClientRect().left ?? 32) + 12;
    const top = Math.max(112, (heading?.bottom ?? 190) + 35);
    bubble.current.style.left = left + "px"; bubble.current.style.top = top + "px";
  }, []);
  useEffect(() => {
    if (!step || !portalRoot) return;
    const initial = requestAnimationFrame(() => {
      (step === "create" ? controls.current?.querySelector("button") : targetFor(step))?.focus({ preventScroll: true });
    });
    function onKey(event) {
      if (event.key === "Escape") { event.preventDefault(); onFinish(); }
      if (event.key !== "Tab") return;
      const targets = [targetFor(step), ...(controls.current?.querySelectorAll("button") ?? []),
        ...document.querySelectorAll(".alias-vega-toolbar button")].filter(node => node?.isConnected && !node.disabled);
      if (!targets.length) return;
      const index = targets.indexOf(document.activeElement), delta = event.shiftKey ? -1 : 1;
      event.preventDefault();
      targets[index < 0 ? event.shiftKey ? targets.length - 1 : 0 : (index + delta + targets.length) % targets.length].focus({ preventScroll: true });
    }
    window.addEventListener("keydown", onKey);
    return () => { cancelAnimationFrame(initial); window.removeEventListener("keydown", onKey); };
  }, [step, portalRoot, targetFor, onFinish]);
  return <div className="al-entry__vega">
    <div ref={slot} className="alias-vega-rest" aria-hidden="true" />
    <div className="alias-vega-toolbar">
      <span><strong>Вега</strong><span>У меня всё под контролем.</span></span>
      <div>
        {allowReplay && !step && <button type="button" onClick={onReplay}>Вега, помоги</button>}
        {!reduced && <button type="button" aria-pressed={paused} onClick={() => setPaused(x => !x)}>{paused ? "Включить движение" : "Пауза"}</button>}
      </div>
    </div>
    {portalRoot && createPortal(<div className="alias-vega-overlay" data-phase={phase} data-step={step ?? undefined}>
      {step && <div className="alias-vega-scrim" aria-hidden="true" />}
      <VegaOverlayActor step={step} targetFor={targetFor} slot={slot} reduced paused={paused} onPose={positionBubble} onPhase={setPhase} />
      {message && <section ref={bubble} className="alias-vega-bubble" role="dialog" aria-labelledby={titleId} aria-describedby={descriptionId}>
        <div className="alias-vega-bubble__eyebrow"><span>Вега на связи</span><span aria-label={"Шаг " + (STEPS.indexOf(step) + 1) + " из 3"}>{STEPS.indexOf(step) + 1} / 3</span></div>
        <h2 id={titleId}>{message.title}</h2>
        <p className="alias-vega-sr" id={descriptionId} aria-live="polite">{message.copy}</p>
        <TypedCopy key={step} copy={message.copy} reduced={reduced} />
        <div className="alias-vega-actions" ref={controls}>
          {message.next && <button type="button" className="alias-vega-next" onClick={onNext}>{message.next}<span aria-hidden="true"> →</span></button>}
          <button type="button" className="alias-vega-skip" onClick={onFinish}>Пропустить</button>
        </div>
      </section>}
    </div>, portalRoot)}
  </div>;
}
