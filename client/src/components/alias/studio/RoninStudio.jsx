import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import AliasIcon from "../AliasIcon";
import { RoninPartPreview } from "../d10/RoninHardware";
import { RONIN_PARTS, defaultRoninLayout, editWorkshopPart, readRoninSvg, reanchorRoninPart, resizeRoninPart, roninBounds, roninPartSize,
  roninPartSpec, validRoninLayout, validWorkshopLink, workshopViewPart } from "../d10/roninLayout";
import { WORKSHOP_CATALOG, workshopAtlasParts } from "./workshopCatalog";
import { downloadWorkshopPage } from "./exportWorkshopPage";
import { pageSizes } from "./workshopPageSizes";
import RoninStudioStage, { startPartDrag } from "./RoninStudioStage";
import "./RoninStudio.css";

const limit = 256;
const transferKey = "partychaos.alias.transfer-part.v1";
const anchors = [
  ["top-left", "Слева сверху"], ["top-right", "Справа сверху"],
  ["bottom-left", "Слева снизу"], ["bottom-right", "Справа снизу"],
];

function documentFor(parts, scene) {
  return { version: 1, frame: "alias-ronin", scene, parts };
}

function openDocument(doc) {
  return { parts: doc.parts, scene: doc.scene ?? "lobby", selectedId: doc.parts.at(-1)?.id ?? null };
}

const workspaces = {
  lobby: { title: "Мастерская Ронина", storageKey: "partychaos.alias.ronin-studio.v1", scene: "lobby", initial: defaultRoninLayout },
  page: { title: "Мастерская интерфейсов", storageKey: "partychaos.alias.page-studio.v1", scene: "page", initial: () => [] },
  atlas: { title: "Лист деталей", storageKey: "partychaos.alias.atlas-studio.v1", scene: "page", initial: workshopAtlasParts },
};

function partId() {
  return "part-" + (crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2));
}

function placeAt(part, frame, point = { x: frame.w / 2, y: frame.h / 2 }) {
  const { bw, bh } = roninBounds(part, frame);
  const x = part.anchor.endsWith("right") ? frame.w - point.x : point.x;
  const y = part.anchor.startsWith("bottom") ? frame.h - point.y : point.y;
  const offset = value => Math.max(-4096, Math.min(4096, Math.round(value)));
  return { x: offset(x - bw / 2), y: offset(y - bh / 2) };
}

function startStudio(initialScene) {
  const workspace = workspaces[initialScene];
  let current = openDocument({ scene: workspace.scene, parts: workspace.initial() });
  let warning = "";
  try {
    const saved = localStorage.getItem(workspace.storageKey);
    if (saved) {
      const doc = JSON.parse(saved);
      if (!validRoninLayout(doc)) throw new Error();
      current = openDocument({ ...doc, scene: workspace.scene });
    }
  } catch {
    warning = "Не удалось прочитать сохранение. Открыт исходный макет.";
  }
  const undo = [];
  const receivedId = initialScene === "page" && new URLSearchParams(location.search).get("part");
  if (receivedId && !current.parts.some(part => part.id === receivedId)) {
    try {
      const received = JSON.parse(sessionStorage.getItem(transferKey));
      if (received?.id === receivedId && validRoninLayout(documentFor([received], "page"))) {
        if (current.parts.length < limit) {
          const centered = { ...received, ...placeAt(received, pageSizes.desktop) };
          if (centered.mobile) {
            const phone = workshopViewPart(centered, pageSizes.mobile);
            centered.mobile = { ...centered.mobile, ...placeAt(phone, pageSizes.mobile) };
          }
          undo.push(current);
          current = { ...current, parts: [...current.parts, centered], selectedId: centered.id };
        } else {
          warning = "В макете уже 256 деталей. Освободите один слой и добавьте образец ещё раз.";
        }
      }
    } catch {
      warning = "Не удалось перенести деталь. Исходный образец доступен в листе деталей.";
    }
  }
  if (initialScene === "atlas") current = { ...current, selectedId: null };
  return { current, undo, redo: [], warning };
}

function history(state, action) {
  const { current, undo, redo } = state;
  if (action.type === "select") {
    return { ...state, current: { ...current, selectedId: action.id } };
  }
  if (action.type === "undo") {
    if (!undo.length) return state;
    return { ...state, current: undo.at(-1), undo: undo.slice(0, -1), redo: [...redo, current] };
  }
  if (action.type === "redo") {
    if (!redo.length) return state;
    return { ...state, current: redo.at(-1), undo: [...undo, current], redo: redo.slice(0, -1) };
  }
  const next = action.change(current);
  if (next === current) return state;
  return { ...state, current: next, undo: [...undo.slice(-59), current], redo: [] };
}

function adjustPart(current, id, patch, frame) {
  const old = current.parts.find(part => part.id === id);
  if (!old) return current;
  const shown = workshopViewPart(old, frame);
  const altered = Object.fromEntries(Object.entries(patch).filter(([key, value]) => shown[key] !== value));
  if (!Object.keys(altered).length) return current;
  const updated = editWorkshopPart(old, altered, frame);
  return { ...current, parts: current.parts.map(part => part === old ? updated : part) };
}

function NumericField({ label, value, onCommit, min, max, suffix }) {
  const [draft, setDraft] = useState(String(value));
  const [error, setError] = useState(false);
  useEffect(() => {
    setDraft(String(value));
    setError(false);
  }, [value]);

  function finish() {
    if (draft === String(value)) return;
    const number = Number(draft);
    if (!draft.trim() || !Number.isFinite(number) || number < min || number > max) {
      setError(true);
      return;
    }
    setDraft(String(number));
    setError(false);
    onCommit(number);
  }

  return <label className="ronin-studio__number">
    <span>{label}</span>
    <span className="ronin-studio__input-line">
      <input type="number" min={min} max={max} step="any" value={draft} aria-label={label} aria-invalid={error}
        onChange={event => { setDraft(event.target.value); setError(false); }}
        onBlur={finish} onKeyDown={event => {
          if (event.key === "Enter") { event.preventDefault(); finish(); }
          if (event.key === "Escape") { setDraft(String(value)); setError(false); }
        }} />
      {suffix && <small aria-hidden="true">{suffix}</small>}
    </span>
    {error && <small role="alert">От {min} до {max}</small>}
  </label>;
}

const library = [
  ...WORKSHOP_CATALOG,
  ...Object.entries(RONIN_PARTS).map(([id, part]) => ({
    ...part, id, category: id === "text" ? "Основное" : "Ронин",
  })),
];
const categories = Array.from(new Set(library.map(entry => entry.category)));

function Catalog({ full, onAdd, opener, selectedType, showPalette = true }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [expanded, setExpanded] = useState(false);
  const dialog = useRef(null);
  const trigger = useRef(null);
  function open() {
    trigger.current = document.activeElement;
    setExpanded(true);
  }
  useEffect(() => {
    if (expanded && !dialog.current.open) {
      dialog.current.showModal();
      dialog.current.querySelector("input[type=search]")?.focus();
    }
  }, [expanded]);
  const term = query.trim().toLocaleLowerCase("ru");
  const entries = library.filter(entry => (!category || entry.category === category)
      && (!term || (entry.label + " " + entry.id).toLocaleLowerCase("ru").includes(term)));
  const groups = categories.filter(name => entries.some(entry => entry.category === name));
  function contents(wide) { return <>
    <label className="ronin-studio__search"><StudioIcon name="search" size={16}/>
      <input id={wide ? undefined : "ronin-search"} type="search" value={query} onChange={event => setQuery(event.target.value)}
        aria-label="Поиск деталей" placeholder="Найти деталь"/></label>
    <label className="ronin-studio__category">
      <select aria-label="Категория деталей" value={category} onChange={event => setCategory(event.target.value)}>
        <option value="">Все категории</option>
        {categories.map(name => <option value={name} key={name}>{name}</option>)}
      </select><StudioIcon name="chevron" size={14}/>
    </label>
    <div className="ronin-studio__catalog-scroll" key={category + "/" + term}>
      {groups.map(name => <section key={name} className="ronin-studio__catalog-group" aria-label={name}>
        <h3>{name}</h3>
        <div className="ronin-studio__catalog">
          {entries.filter(entry => entry.category === name).map(entry => <button key={entry.id} type="button" disabled={full}
            data-selected={entry.id === selectedType} draggable={!wide && !full}
            onDragStart={event => { if (!wide && !full) startPartDrag(event, entry.id); }}
            onClick={() => { onAdd(entry.id); if (wide) dialog.current.close(); }}
            title={entry.label} aria-label={`Добавить: ${entry.label}`}>
            <span className="ronin-studio__specimen" aria-hidden="true">
              {entry.src ? <img draggable={false} loading="lazy" decoding="async" alt="" src={entry.src}/>
                : <RoninPartPreview type={entry.id}/>}
            </span>
            <span className="ronin-studio__specimen-name">{entry.label}</span>
            <span className="ronin-studio__catalog-plus" aria-hidden="true">+</span>
          </button>)}
        </div>
      </section>)}
      {!entries.length && <p className="ronin-studio__help">Деталей не найдено. <button type="button"
        onClick={() => { setQuery(""); setCategory(""); }}>Сбросить поиск</button></p>}
    </div>
  </>; }

  return <>
    {showPalette ? <><div className="ronin-studio__section-title"><h2>Библиотека</h2><span aria-label="Количество найденных деталей">{entries.length}</span>
      <button type="button" ref={opener} aria-label="Развернуть библиотеку" title="Развернуть библиотеку" aria-haspopup="dialog"
        onClick={open}><StudioIcon name="expand" size={17}/></button>
    </div>
    {contents(false)}</> : <button type="button" hidden ref={opener} onClick={open} />}
    <dialog ref={dialog} aria-label="Библиотека деталей" className="ronin-studio__catalog-dialog"
      onClose={() => {
        setExpanded(false);
        const back = trigger.current?.isConnected ? trigger.current : document.getElementById("add-studio-part");
        back?.focus({ preventScroll: true });
      }}>
      {expanded && <>
        <header><h2>Библиотека деталей <small>{entries.length}</small></h2>
          <button type="button" aria-label="Закрыть библиотеку" onClick={() => dialog.current.close()}>
            <StudioIcon name="close" size={18}/></button></header>
        <div className="ronin-studio__gallery">{contents(true)}</div>
      </>}
    </dialog>
  </>;
}

function LayerTextField({ label, value = "", placeholder, maxLength, validate, onCommit }) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState(false);
  useEffect(() => { setDraft(value); setError(false); }, [value]);
  function finish() {
    const next = validate ? draft.trim() : draft;
    if (validate && next && !validate(next)) { setError(true); return; }
    setError(false);
    setDraft(next);
    if (next !== value) onCommit(next);
  }
  return <label className="ronin-studio__text-field">
    <span>{label}</span><input type="text" value={draft} maxLength={maxLength} placeholder={placeholder} aria-label={label}
      aria-invalid={error} onChange={event => { setDraft(event.target.value); setError(false); }}
      onBlur={finish} onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") { setDraft(value); setError(false); } }}/>
    {error && <small role="alert">Укажите http://, https://, mailto: или #якорь.</small>}
  </label>;
}

function StudioIcon({ name, size = 18 }) {
  const paths = {
    new: "M12 4v16M4 12h16",
    close: "m6 6 12 12M6 18 18 6",
    expand: "M14 3h7v7m0-7-8 8M3 14v7h7m-7 0 8-8",
    search: "M16.5 16.5 21 21M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0",
    chevron: "m5 9 7 7 7-7",
    export: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
    import: "M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4",
    undo: "M8.5 4.5 3 10l5.5 5.5M4 10h10a6 6 0 0 1 6 6v3",
    redo: "m15.5 4.5 5.5 5.5-5.5 5.5M20 10H10a6 6 0 0 0-6 6v3",
    desktop: "M3 4.5h18v13H3zM8 21h8m-4-3v3",
    mobile: "M7.5 2.5h9v19h-9zM11 18.5h2",
    grid: "M3.5 3.5h17v17h-17zM9 4v16m6-16v16M4 9h16M4 15h16",
    up: "M5 16.5 12 9l7 7.5M5 5h14",
    down: "M5 7.5 12 15l7-7.5M5 19h14",
    trash: "M3.5 6.5h17M9 6V3.5h6V6m-10 1 1.5 14h11L19 7m-9 3v7m4-7v7",
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

export default function RoninStudio({ initialScene = "lobby" }) {
  return <Workshop key={initialScene} initialScene={initialScene}/>;
}

function Workshop({ initialScene }) {
  const [state, dispatch] = useReducer(history, initialScene, startStudio);
  const { parts, selectedId, scene } = state.current;
  const workspace = workspaces[initialScene];
  const atlas = initialScene === "atlas";
  const title = workspace.title;
  const [device, setDevice] = useState("desktop");
  const [grid, setGrid] = useState(false);
  const [lockRatio, setLockRatio] = useState(false);
  const [measured, setFrame] = useState(null);
  const [notice, setNotice] = useState("");
  const [storageError, setStorageError] = useState("");
  const fileInput = useRef(null);
  const svgInput = useRef(null);
  const catalogOpener = useRef(null);
  const artboardRef = useRef(null);
  const frame = useMemo(() => {
    if (scene === "page") return pageSizes[device];
    return measured?.scene === "lobby" ? measured : { w: device === "mobile" ? 360 : 840, h: 550, scene };
  }, [scene, device, measured]);
  const viewParts = useMemo(() => parts.map(part => workshopViewPart(part, frame)), [parts, frame]);
  const selectedIndex = parts.findIndex(part => part.id === selectedId);
  const selected = viewParts[selectedIndex];
  const size = selected ? roninPartSize(selected, frame) : null;
  const currentFrame = useCallback(size => setFrame(prev => prev?.w === size.w && prev?.h === size.h
    && prev?.scene === size.scene ? prev : size), []);
  const change = useCallback(fn => { setNotice(""); dispatch({ type: "edit", change: fn }); }, []);
  const select = useCallback(id => dispatch({ type: "select", id }), []);
  const resize = useCallback((id, patch) => change(doc => adjustPart(doc, id, patch, frame)), [change, frame]);
  const move = useCallback((id, x, y) => resize(id, { x, y }), [resize]);

  useEffect(() => {
    const previous = document.title;
    document.title = title + " · PartyChaos";
    return () => { document.title = previous; };
  }, [title]);

  useEffect(() => {
    try {
      localStorage.setItem(workspace.storageKey, JSON.stringify(documentFor(parts, scene)));
      if (initialScene === "page") {
        const url = new URL(location.href);
        const receivedId = url.searchParams.get("part");
        if (receivedId) {
          if (JSON.parse(sessionStorage.getItem(transferKey))?.id === receivedId) sessionStorage.removeItem(transferKey);
          url.searchParams.delete("part");
          window.history.replaceState(window.history.state, "", url);
        }
      }
      setStorageError("");
    } catch {
      setStorageError("Браузер не сохранил изменения. Скачайте раскладку в файл.");
    }
  }, [parts, scene, workspace, initialScene]);

  function useSelectedPart() {
    const original = parts[selectedIndex];
    if (!original) return;
    try {
      const id = partId();
      sessionStorage.setItem(transferKey, JSON.stringify({ ...original, id }));
      window.location.assign("/alias/studio/page?part=" + encodeURIComponent(id));
    } catch {
      setNotice("Браузер не смог перенести образец. Откройте свой макет и выберите эту деталь в библиотеке.");
    }
  }

  function removeSelected() {
    change(current => {
      const index = current.parts.findIndex(part => part.id === current.selectedId);
      if (index < 0) return current;
      const next = current.parts.filter((_, position) => position !== index);
      return { ...current, parts: next, selectedId: (next[index] ?? next[index - 1])?.id ?? null };
    });
  }

  function keyboard(event) {
    const target = event.target;
    if (event.defaultPrevented || target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
    if ((event.ctrlKey || event.metaKey) && (event.code === "KeyZ" || event.code === "KeyY")) {
      event.preventDefault();
      dispatch({ type: event.code === "KeyY" || event.shiftKey ? "redo" : "undo" });
    }
  }

  function add(type, source, artwork, dropPoint) {
    const id = partId();
    change(current => {
      if (current.parts.length >= limit) return current;
      let part;
      if (source) {
        part = { ...source, id, x: Math.min(4096, source.x + 10), y: Math.min(4096, source.y + 10) };
        if (source.mobile || (current.scene === "page" && device === "mobile")) {
          const phone = workshopViewPart(source, pageSizes.mobile);
          part = editWorkshopPart(part, { x: Math.min(4096, phone.x + 10), y: Math.min(4096, phone.y + 10) }, pageSizes.mobile);
        }
      } else {
        part = { id, type, anchor: "top-left", x: 0, y: 0, scale: 1, rotation: 0, flip: false };
        if (artwork) part.artwork = artwork;
        const artboard = current.scene === "page" ? pageSizes.desktop : frame;
        const phonePage = current.scene === "page" && device === "mobile";
        Object.assign(part, placeAt(part, artboard, phonePage ? undefined : dropPoint));
        if (phonePage && dropPoint) {
          const phone = workshopViewPart(part, frame);
          part = editWorkshopPart(part, placeAt(phone, frame, dropPoint), frame);
        }
      }
      return { ...current, parts: [...current.parts, part], selectedId: id };
    });
    if (!dropPoint && !source && window.matchMedia("(max-width:1040px)").matches) {
      requestAnimationFrame(() => {
        const canvas = artboardRef.current;
        const bounds = canvas?.getBoundingClientRect();
        if (bounds && (bounds.bottom < 60 || bounds.top >= window.innerHeight)) canvas.scrollIntoView({ block: "start" });
      });
    }
  }

  async function addArtwork(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const asset = await readRoninSvg(file);
      add(asset.type, null, asset.artwork);
    } catch (error) {
      setNotice(error.message || "Не удалось открыть SVG.");
    }
  }

  function reorder(direction) {
    change(current => {
      const from = current.parts.findIndex(part => part.id === current.selectedId);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= current.parts.length) return current;
      const next = current.parts.slice();
      [next[from], next[to]] = [next[to], next[from]];
      return { ...current, parts: next };
    });
  }

  async function importFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const loaded = JSON.parse(await file.text());
      if (!validRoninLayout(loaded)) throw new Error();
      change(() => openDocument({ ...loaded, scene: workspace.scene }));
      setNotice("Раскладка загружена.");
    } catch {
      setNotice("Не удалось открыть файл. Выберите JSON раскладки Ронина.");
    }
  }

  function download() {
    const contents = JSON.stringify(documentFor(parts, scene), null, 2) + "\n";
    const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "ronin-layout.json";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Файл раскладки подготовлен.");
  }

  function patchSelected(patch) {
    resize(selectedId, patch);
  }

  async function exportPage() {
    try {
      await downloadWorkshopPage(parts);
      setNotice("HTML-файл готов. Откройте его в браузере.");
    } catch (error) {
      setNotice(error.message || "Не удалось скачать страницу.");
    }
  }

  return <main className="ronin-studio" data-workspace={initialScene} onKeyDown={keyboard}>
    <header className="ronin-studio__header">
      <div className="ronin-studio__title"><img alt="" src="/alias-d006/header-brand.svg"/><h1>{title}</h1></div>
      <div className="ronin-studio__file-actions">
        <input hidden ref={fileInput} type="file" accept=".json,application/json" aria-label="Файл раскладки" onChange={importFile}/>
        {atlas && <a className="ronin-studio__workspace-link" href="/alias/studio/page"><StudioIcon name="new"/>Перейти к моему макету</a>}
        {initialScene === "page" && <button type="button" onClick={() => {
          change(() => openDocument({ scene: "page", parts: [] }));
          setNotice("Открыт пустой макет. Выберите первую деталь в библиотеке.");
        }}><StudioIcon name="new"/>Новый макет</button>}
        <button type="button" onClick={() => fileInput.current?.click()}><StudioIcon name="import"/>Импорт</button>
        <button type="button" className={scene === "lobby" ? "ronin-studio__export" : ""} onClick={download}>
          <StudioIcon name="export"/>Скачать раскладку</button>
        {scene === "page" && <button type="button" className={atlas ? undefined : "ronin-studio__export"} onClick={exportPage}>
          <StudioIcon name="export"/>Скачать HTML</button>}
      </div>
    </header>
    <nav className="ronin-studio__jumps" aria-label="Разделы мастерской">
      <a href="#ronin-artboard">Холст</a>{!atlas && <a href="#ronin-library">Библиотека</a>}
      <a href="#ronin-properties">Свойства</a><a href="#ronin-layers">Слои</a>
    </nav>

    <div className="ronin-studio__workspace">
      <aside id="ronin-library" className="ronin-studio__library" aria-label="Детали и слои">
        <section>
          <Catalog full={parts.length >= limit} onAdd={add} opener={catalogOpener} selectedType={selected?.type} showPalette={!atlas}/>
          <input hidden ref={svgInput} type="file" aria-label="Файл SVG" accept=".svg,image/svg+xml" onChange={addArtwork}/>
          <button type="button" className="ronin-studio__add-svg" disabled={parts.length >= limit}
            onClick={() => svgInput.current?.click()}><StudioIcon name="import" size={15}/>Добавить SVG</button>
          {parts.length >= limit && <p className="ronin-studio__help">В этом макете уже {limit} деталей.</p>}
        </section>
        <section id="ronin-layers" className="ronin-studio__layers">
          <h2>Слои <span>{parts.length}</span></h2>
          {parts.length ? <ol reversed>{parts.map((part, index) => <li key={part.id}>
            <button type="button" aria-pressed={selectedId === part.id} onClick={() => select(part.id)}>
              <span className="ronin-studio__layer-number">{String(index + 1).padStart(2,"0")}</span>
              {part.type === "text" && part.text ? part.text : roninPartSpec(part).label}
            </button>
          </li>).reverse()}</ol> : <p className="ronin-studio__help">Добавьте первую деталь из библиотеки.</p>}
        </section>
      </aside>

      <section ref={artboardRef} id="ronin-artboard" className="ronin-studio__artboard" aria-label="Холст макета">
        <div className="ronin-studio__toolbar">
          {atlas ? <strong className="ronin-studio__sheet-title">Образцы</strong> : <nav className="ronin-studio__scenes" aria-label="Рабочие макеты">
            <a className="ronin-studio__scene-link" href="/alias/studio/page" aria-current={initialScene === "page" ? "page" : undefined}>Моя страница</a>
            <a className="ronin-studio__scene-link" href="/alias/studio/ronin" aria-current={initialScene === "lobby" ? "page" : undefined}>Рама лобби</a>
          </nav>}
          <button id="add-studio-part" type="button" className="ronin-studio__add-part" disabled={parts.length >= limit}
            onClick={() => catalogOpener.current?.click()}><StudioIcon name="new" size={16}/>Добавить деталь</button>
          <div role="group" aria-label="Размер поля">
            {[["desktop", "Компьютер"], ["mobile", "Телефон"]].map(([mode,label]) => <button type="button" key={mode}
              aria-pressed={device === mode} onClick={() => setDevice(mode)} title={label} aria-label={label}>
              <StudioIcon name={mode}/><span>{label}</span></button>)}
          </div>
          <div role="group" aria-label="Инструменты поля">
            <button type="button" aria-pressed={grid} onClick={() => setGrid(!grid)} title="Сетка" aria-label="Сетка">
              <StudioIcon name="grid"/><span>Сетка</span></button>
            <button type="button" title="Отменить действие" aria-label="Отменить действие" disabled={!state.undo.length}
              onClick={() => dispatch({ type: "undo" })}><StudioIcon name="undo"/></button>
            <button type="button" title="Повторить действие" aria-label="Повторить действие" disabled={!state.redo.length}
              onClick={() => dispatch({ type: "redo" })}><StudioIcon name="redo"/></button>
          </div>
        </div>
        <div className="ronin-studio__stage"><RoninStudioStage parts={viewParts} selectedId={selectedId}
          onSelect={select} onMove={move} device={device} scene={scene} grid={grid} lockRatio={lockRatio}
          onResize={resize} onFrameSize={currentFrame} onDropPart={(type, point) => add(type, undefined, undefined, point)}/>
          {scene === "page" && !parts.length && <div className="ronin-studio__first-step">
            <h2>Ваша страница</h2>
            <p>Выберите деталь в библиотеке или перетащите её на холст.</p>
            <button type="button" className="ronin-studio__first" onClick={() => catalogOpener.current?.click()}>
              <StudioIcon name="new" size={18}/>Добавить первую деталь</button>
          </div>}
        </div>
        <p className="ronin-studio__stage-help">{frame && <span>{Math.round(frame.w)} × {Math.round(frame.h)}</span>}
          {atlas ? "Выберите образец на листе и нажмите «В мой макет»." : parts.length > 0 ? "Тяните за деталь, чтобы переместить её, за край — чтобы изменить размер." : null}</p>
      </section>

      <aside id="ronin-properties" className="ronin-studio__inspector" aria-label="Свойства выбранной детали">
        <h2>Свойства</h2>
        {selected ? <div key={selected.id} className="ronin-studio__properties">
          <h3>{roninPartSpec(selected).label}</h3>
          {atlas && <button type="button" className="ronin-studio__use-part" onClick={useSelectedPart}>
            <StudioIcon name="new" size={16}/>В мой макет</button>}
          <div className="ronin-studio__fields">
            {size && [["width","Ширина"],["height","Высота"]].map(([axis,label]) =>
              <NumericField key={axis} label={label} value={Number(size[axis].toFixed(2))} min={1} max={4096}
                onCommit={value => patchSelected(resizeRoninPart(selected, axis, value, lockRatio, frame))}/>)}
          </div>
          <label className="ronin-studio__mirror"><input type="checkbox" checked={lockRatio}
            onChange={event => setLockRatio(event.target.checked)}/>Сохранять пропорции</label>
          <div className="ronin-studio__content-fields">
            {selected.type === "text" && <LayerTextField label="Текст" value={selected.text ?? "Ваш текст"}
              maxLength={240} onCommit={text => patchSelected({ text })}/>}
            <LayerTextField label="Ссылка" value={selected.link} maxLength={2048} placeholder="https:// или #якорь"
              validate={validWorkshopLink} onCommit={link => patchSelected({ link })}/>
          </div>
          <details className="ronin-studio__precision">
          <summary>Положение и поворот</summary>
          <fieldset className="ronin-studio__anchor"><legend>Привязка</legend>
            <div className="ronin-studio__anchor-row"><div className="ronin-studio__anchor-map">
              {anchors.map(([corner,label]) => <label key={corner} title={label}>
                <input type="radio" name="ronin-anchor" checked={selected.anchor === corner} aria-label={label}
                  disabled={!frame} onChange={() => patchSelected(reanchorRoninPart(selected, corner, frame))}/>
                <span aria-hidden="true" data-corner={corner}/>
              </label>)}
            </div><span>{anchors.find(([key]) => key === selected.anchor)?.[1]}</span></div>
          </fieldset>
          <div className="ronin-studio__fields">
            <NumericField label="X" value={selected.x} min={-4096} max={4096} onCommit={x => patchSelected({ x })}/>
            <NumericField label="Y" value={selected.y} min={-4096} max={4096} onCommit={y => patchSelected({ y })}/>
            <NumericField label="Масштаб" suffix="%" value={Number((selected.scale * 100).toFixed(3))}
              min={15} max={400} onCommit={percent => patchSelected({ scale: percent / 100 })}/>
            <NumericField label="Поворот" suffix="°" value={selected.rotation} min={-360} max={360}
              onCommit={rotation => patchSelected({ rotation })}/>
          </div>
          <label className="ronin-studio__mirror"><input type="checkbox" checked={selected.flip}
            onChange={event => patchSelected({ flip: event.target.checked })}/>Отразить по горизонтали</label>
          </details>
          <div className="ronin-studio__object-tools">
            <button type="button" disabled={selectedIndex === parts.length - 1} onClick={() => reorder(1)}><StudioIcon name="up" size={15}/>Слой выше</button>
            <button type="button" disabled={!selectedIndex} onClick={() => reorder(-1)}><StudioIcon name="down" size={15}/>Слой ниже</button>
            <button type="button" disabled={parts.length >= limit} onClick={() => add(selected.type, parts[selectedIndex])}><AliasIcon name="copy" size={15}/>Копия</button>
            <button type="button" className="ronin-studio__delete" onClick={removeSelected}><StudioIcon name="trash" size={15}/>Удалить</button>
          </div>
        </div> : <p className="ronin-studio__help">{atlas ? "Выберите образец на листе, чтобы перенести его в свой макет." : "Здесь появятся размеры выбранной детали."}</p>}
      </aside>
    </div>
    <footer className="ronin-studio__footer">
      {initialScene !== "page" && <button type="button" onClick={() => {
        change(() => openDocument({ scene: workspace.scene, parts: workspace.initial() }));
        setNotice("Исходный макет восстановлен. Предыдущую раскладку можно вернуть кнопкой отмены.");
      }}>{atlas ? "Исходный лист" : "Исходная рама"}</button>}
      {initialScene === "page" && <a href="/alias/studio/atlas">Лист всех деталей</a>}
      {initialScene === "atlas" && <a href="/alias/studio/page">В мастерскую интерфейсов</a>}
      <span role="status">{storageError || notice || state.warning || "Раскладка сохранена в этом браузере."}</span>
      <span>Чтобы передать макет, скачайте раскладку и приложите JSON к сообщению в чате.</span>
    </footer>
  </main>;
}
