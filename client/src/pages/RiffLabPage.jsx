import { Component, lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "./RiffLabPage.css";

const Stage = lazy(() => import("../components/mascots/RiffStage"));
const asset = "/mascots/riff/riff-3a73d6ab.glb";
const labels = {
  eyeBlinkLeft: "Левое веко",
  eyeBlinkRight: "Правое веко",
  jawOpen: "Открытие рта",
  mouthClose: "Смыкание губ",
  mouthSmileLeft: "Улыбка слева",
  mouthSmileRight: "Улыбка справа",
  mouthFunnel: "Губы воронкой",
  mouthPucker: "Губы трубочкой",
  browInnerUp: "Поднять брови изнутри",
  browDownLeft: "Опустить левую бровь",
  browDownRight: "Опустить правую бровь",
  lookLeft: "Взгляд влево",
  lookRight: "Взгляд вправо",
};
const clipLabels = { Idle: "Спокойная стойка", Walk: "Ходьба", Run: "Бег" };

class StageBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFailure();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function RiffLabPage() {
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [night, setNight] = useState(false);
  const [closeUp, setCloseUp] = useState(true);
  const [playing, setPlaying] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [automatic, setAutomatic] = useState(true);
  const [values, setValues] = useState({});
  const [channels, setChannels] = useState([]);
  const [clips, setClips] = useState([]);
  const [clip, setClip] = useState("Idle");

  useEffect(() => {
    const previous = document.title;
    document.title = "Рифф · PartyChaos";
    return () => { document.title = previous; };
  }, []);

  const onReady = useCallback((nextChannels, nextClips) => {
    setChannels(nextChannels);
    setClips(nextClips);
    setReady(true);
  }, []);

  const onFailure = useCallback(() => {
    setFailed(true);
    setReady(false);
    setStarted(false);
  }, []);

  function start() {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2");
    if (!context) {
      onFailure();
      return;
    }
    context.getExtension("WEBGL_lose_context")?.loseContext();
    setFailed(false);
    setStarted(true);
  }

  function showPoster() {
    setReady(false);
    setStarted(false);
  }

  return (
    <main className="riff-lab">
      <nav className="riff-lab-nav" aria-label="Навигация">
        <Link to="/">PartyChaos</Link>
        <Link to="/games">Все игры</Link>
      </nav>
      <div className="riff-lab-layout">
        <div className="riff-lab-stage" data-ready={ready}>
          <img src="/mascots/riff/riff-poster-v01.webp" width="850" height="850" alt="Рифф в очках и тёмном костюме" />
          {started && (
            <div className="riff-lab-canvas">
              <StageBoundary onFailure={onFailure}>
                <Suspense fallback={null}>
                  <Stage asset={asset} clip={clip} values={values} automatic={automatic}
                    playing={playing} closeUp={closeUp} night={night} onReady={onReady} onFailure={onFailure} />
                </Suspense>
              </StageBoundary>
            </div>
          )}
          {!ready && (
            <div className="riff-lab-message" role="status">
              {started ? "Загружаем Риффа…" : failed ? "3D недоступно. Можно оставить превью или попробовать ещё раз." : "Модель загружается по запросу."}
            </div>
          )}
        </div>
        <div className="riff-lab-controls">
          <h1>Рифф</h1>
          <p>Агент хаоса. Проверка лица и движений.</p>
          <div className="riff-lab-row">
            {!started ? <button className="riff-lab-primary" type="button" onClick={start}>Открыть 3D · 7,2 МБ</button> :
              <button type="button" onClick={showPoster}>Вернуться к превью</button>}
            <a href={asset} download>Скачать GLB</a>
          </div>
          {ready && (
            <>
              <fieldset>
                <legend>Сцена</legend>
                <div className="riff-lab-row">
                  <button type="button" aria-pressed={closeUp} onClick={() => setCloseUp(value => !value)}>{closeUp ? "Весь персонаж" : "Крупный план"}</button>
                  <button type="button" aria-pressed={night} onClick={() => setNight(value => !value)}>{night ? "Дневной свет" : "Лунный свет"}</button>
                  <button type="button" onClick={() => setPlaying(value => !value)}>{playing ? "Пауза" : "Продолжить"}</button>
                </div>
                <label className="riff-lab-select">Движение
                  <select value={clip} onChange={event => {
                    const nextClip = event.target.value;
                    setClip(nextClip);
                    if (nextClip !== "Idle") setCloseUp(false);
                  }}>
                    {clips.map(name => <option key={name} value={name}>{clipLabels[name] ?? name}</option>)}
                  </select>
                </label>
              </fieldset>
              <fieldset>
                <legend>Мимика</legend>
                <label className="riff-lab-auto"><input type="checkbox" checked={automatic} onChange={event => setAutomatic(event.target.checked)} />Живые реакции</label>
                {channels.map(key => (
                  <label className="riff-lab-slider" key={key}>
                    <span>{labels[key] ?? key}</span>
                    <input type="range" min="0" max="1" step=".01" value={values[key] ?? 0} onChange={event => {
                      const value = Number(event.target.value);
                      setAutomatic(false);
                      setValues(previous => ({ ...previous, [key]: value }));
                    }} />
                    <output>{Math.round((values[key] ?? 0) * 100)}%</output>
                  </label>
                ))}
                <button type="button" onClick={() => setValues(Object.fromEntries(channels.map(key => [key, 0])))}>Сбросить мимику</button>
              </fieldset>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
