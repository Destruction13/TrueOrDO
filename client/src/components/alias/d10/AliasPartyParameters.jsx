import { useEffect, useId, useRef, useState } from "react";
import AliasIcon from "../AliasIcon";
import { difficultyNames } from "./AliasDifficultyPicker";
import "./AliasPartyParameters.css";

const scoreForms = { one: "очко", few: "очка", many: "очков", other: "очка" };
const plural = new Intl.PluralRules("ru");
const numbers = [
  { key: "turnSeconds", label: "Время хода", min: 30, max: 300 },
  { key: "targetScore", label: "Цель по очкам", min: 10, max: 100 },
];
function unit(key, value) {
  return key === "turnSeconds" ? "сек" : scoreForms[plural.select(Number(value))];
}

function DifficultyField({ value, canEdit, onOpen }) {
  return <li>
    <button type="button" className="d006-parameter d006-parameter--difficulty" aria-haspopup="dialog"
      aria-label={`${canEdit ? "Выбрать сложность" : "Посмотреть сложности"}: ${difficultyNames[value]}`} onClick={onOpen}>
      <span className="d006-parameter__label">Сложность</span>
      <span className="d006-parameter__value">{difficultyNames[value]}<AliasIcon name={canEdit ? "edit" : "diagonal"} size={14} /></span>
    </button>
  </li>;
}

export function AliasParameterSummary({ settings, children }) {
  return <ul className="d006-parameters" data-with-level={Boolean(children)} aria-label="Параметры партии">
    {numbers.map(({ key, label }) => <li key={key}>
      <span className="d006-parameter__label">{label}</span>
      <span className="d006-parameter__value">{settings[key]} <small>{unit(key, settings[key])}</small></span>
    </li>)}
    <li>
      <span className="d006-parameter__label">Очки за пропуск</span>
      <span className="d006-parameter__value">{settings.skipPenalty === -1 ? "−1 очко" : "Без штрафа"}</span>
    </li>
    {children}
  </ul>;
}

function EditableParameters({ settings, disabled, onSave, children }) {
  const id = useId();
  const [draft, setDraft] = useState({});
  const [error, setError] = useState("");
  const edits = useRef(draft);
  const timers = useRef(new Map());
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    const scheduled = timers.current;
    return () => {
      mounted.current = false;
      for (const timer of scheduled.values()) clearTimeout(timer);
    };
  }, []);

  const valueOf = key => draft[key]?.value ?? String(settings[key]);

  function updateField(key, entry) {
    const next = { ...edits.current };
    if (entry) next[key] = entry;
    else delete next[key];
    edits.current = next;
    setDraft(next);
  }

  function commit(key) {
    const entry = edits.current[key];
    if (!entry || entry.sending) return;
    clearTimeout(timers.current.get(key));
    const number = Number(entry.value);
    const spec = numbers.find(field => field.key === key);
    if (spec && (!entry.value.trim() || !Number.isInteger(number) || number < spec.min || number > spec.max)) {
      updateField(key, { value: entry.value, error: `${spec.label} — целое число от ${spec.min} до ${spec.max}.` });
      return;
    }

    const sending = { value: entry.value, sending: true };
    updateField(key, sending);
    async function send(mayRetry) {
      let result;
      try {
        result = await onSave({ [key]: number });
      } catch {
        result = { ok: false, transient: true };
      }
      // A stale reply or retry must never replace a more recent edit.
      if (!mounted.current || edits.current[key] !== sending) return;
      if (mayRetry && result?.transient) {
        timers.current.set(key, setTimeout(() => send(false), 800));
        return;
      }
      updateField(key, null);
      if (!result?.ok) setError(result?.error || "Не удалось применить параметр. Проверьте соединение и повторите ввод.");
    }
    send(true);
  }

  function edit(key, value, immediate = false) {
    clearTimeout(timers.current.get(key));
    updateField(key, { value: String(value) });
    setError("");
    if (immediate) commit(key);
    else timers.current.set(key, setTimeout(() => commit(key), 500));
  }

  function onNumberKey(event, key) {
    if (event.key === "Enter") {
      event.preventDefault();
      commit(key);
    } else if (event.key === "Escape" && !edits.current[key]?.sending) {
      event.preventDefault();
      clearTimeout(timers.current.get(key));
      updateField(key, null);
    }
  }

  return <form onSubmit={event => event.preventDefault()} noValidate aria-label="Настройка параметров партии">
    <h3>Параметры партии</h3>
    <ul className="d006-parameters" data-with-level={Boolean(children)}>
      {numbers.map(({ key, label, min, max }) => <li key={key}>
        <label className="d006-parameter">
          <span className="d006-parameter__label">{label}</span>
          <span className="d006-parameter__value">
            <input type="number" name={key} min={min} max={max} step="1" inputMode="numeric" required
              disabled={disabled} value={valueOf(key)} aria-label={label} aria-invalid={Boolean(draft[key]?.error)}
              aria-describedby={draft[key]?.error ? id + key : undefined} title={`От ${min} до ${max}`}
              style={{ width: `${Math.max(1, Math.min(4, valueOf(key).length)) + 0.15}ch` }}
              onChange={event => edit(key, event.target.value)}
              onBlur={() => commit(key)} onKeyDown={event => onNumberKey(event, key)}
              onFocus={event => event.target.select()} />
            <small aria-hidden="true">{unit(key, valueOf(key))}</small>
            <AliasIcon name="edit" size={12} />
          </span>
        </label>
        {draft[key]?.error && <p className="d006-parameter-error" id={id + key} role="alert">{draft[key].error}</p>}
      </li>)}
      <li className="d006-parameter-penalty">
        <fieldset className="d006-penalty" disabled={disabled}>
          <legend className="d006-parameter__label">Очки за пропуск</legend>
          <div className="d006-penalty__options">
            <svg className="d006-penalty__rail" viewBox="0 0 112 12" preserveAspectRatio="none" aria-hidden="true">
              <path fill="none" stroke="#806e74" d="M2 6.5h40l4-4h20l4 4h40"/>
              <path fill="none" stroke="#52434a" d="M43 10.5l4-4h16"/>
            </svg>
            {[[0, "Без штрафа, 0 очков"], [-1, "−1 очко"]].map(([value, label]) => <label key={value} title={label}>
              <input type="radio" name={id + "-penalty"} aria-label={label} value={value} checked={valueOf("skipPenalty") === String(value)}
                onChange={() => edit("skipPenalty", value, true)} />
              <span className="d006-penalty__score" aria-hidden="true">{value === 0 ? "0" : "−1"}</span>
              <svg className="d006-penalty__stop" viewBox="0 0 22 12" aria-hidden="true">
                <path className="d006-penalty__seat" d="M1 6.5 6 2h14.5v4l-5 4.5H1Z"/>
                <path className="d006-penalty__pin" d="m5 7 3.5-3h8l-3.5 3Z"/>
              </svg>
            </label>)}
          </div>
        </fieldset>
      </li>
      {children}
    </ul>
    {error && <p className="d006-parameter-error" role="alert">{error}</p>}
  </form>;
}

export default function AliasPartyParameters({ settings, isHost, disabled, showDifficulty, onDifficulty, onSave }) {
  const difficulty = showDifficulty && <DifficultyField value={settings.difficulty} canEdit={isHost} onOpen={onDifficulty} />;
  return <section className="d006-party-setup d10-scene__settings" aria-label="Параметры партии">
    {isHost
      ? <EditableParameters settings={settings} disabled={disabled} onSave={onSave}>{difficulty}</EditableParameters>
      : <><h3>Параметры партии</h3><AliasParameterSummary settings={settings}>{difficulty}</AliasParameterSummary></>}
  </section>;
}
