import { useId, useRef, useState } from "react";
import AliasDialog from "../AliasDialog";
import AliasIcon from "../AliasIcon";
import { difficultyNames } from "../d10/AliasDifficultyPicker";

const numericFields = [
  { key: "turnSeconds", label: "Время хода, с", min: 30, max: 300 },
  { key: "targetScore", label: "Цель по очкам", min: 10, max: 100 },
];

function Toggle({ text, checked, disabled, onClick }) {
  return <button type="button" className="v11-settings__toggle" aria-pressed={checked} disabled={disabled} onClick={onClick}>
    <span>{text}</span><span aria-hidden="true">{checked ? "Вкл." : "Выкл."}</span>
  </button>;
}

export default function AliasV11Settings({
  open, onClose, settings, canEdit, onSave, onDifficulty, roomControls,
  user, onLogin, onProfile, preferences, onCopyRoomLink, copyLinkStatus,
}) {
  const formId = useId();
  const [draft, setDraft] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const { menuTheme, sound, onToggleSound, motionPaused, reducedMotion, onToggleMotion } = preferences;
  const changes = Object.entries(draft).filter(([key, value]) => value !== String(settings?.[key]));

  function close() {
    if (savingRef.current) return;
    setDraft({});
    setError("");
    onClose();
  }

  async function save(event) {
    event.preventDefault();
    if (!canEdit || !changes.length || savingRef.current) return;
    setError("");
    setSaving(true);
    savingRef.current = true;
    try {
      const result = await onSave(Object.fromEntries(changes.map(([key, value]) => [key, Number(value)])));
      if (!result?.ok) {
        setError(result?.error || "Не удалось сохранить параметры. Проверьте соединение и повторите.");
        return;
      }
      setDraft({});
      onClose();
    } catch {
      setError("Не удалось сохранить параметры. Проверьте соединение и повторите.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const change = (key, value) => {
    setDraft(current => ({ ...current, [key]: value }));
    setError("");
  };
  return <AliasDialog open={open} onClose={close} title="Настройки" className="v11-settings"
    footer={<>
      <button type="button" className="alias-button alias-button--quiet" onClick={close} disabled={saving}>
        {canEdit && changes.length ? "Отмена" : "Закрыть"}
      </button>
      {settings && canEdit && <button type="submit" form={formId} disabled={saving || !changes.length} className="alias-button alias-button--primary">
        {saving ? "Сохраняем…" : "Применить"}
      </button>}
    </>}>
    {roomControls && <section className="v11-settings__group"><h3>Управление партией</h3>
      <fieldset className="v11-settings__commands" disabled={saving} aria-label="Действия ведущего"
        onClick={event => { if (event.target.closest("button:enabled")) close(); }}>{roomControls}</fieldset>
    </section>}
    {settings && <section className="v11-settings__group">
      <h3>Параметры партии</h3>
      {canEdit ? <form className="v11-settings__fields" id={formId} onSubmit={save}>
        {numericFields.map(({ key, label, min, max }) => <label key={key}>{label}
          <input type="number" required min={min} max={max} step="1" inputMode="numeric" disabled={saving}
            value={draft[key] ?? settings[key]} onChange={event => change(key, event.target.value)} />
        </label>)}
        <label>Пропуск слова
          <select value={draft.skipPenalty ?? settings.skipPenalty} disabled={saving} onChange={event => change("skipPenalty", event.target.value)}>
            <option value="0">Без штрафа</option><option value="-1">−1 очко</option>
          </select>
        </label>
      </form> : <dl className="v11-settings__values">
        <div><dt>Время хода</dt><dd>{settings.turnSeconds} с</dd></div>
        <div><dt>Цель по очкам</dt><dd>{settings.targetScore}</dd></div>
        <div><dt>Пропуск слова</dt><dd>{settings.skipPenalty === -1 ? "−1 очко" : "Без штрафа"}</dd></div>
      </dl>}
      <div className="v11-settings__line v11-settings__difficulty"><span>Сложность</span>
        {onDifficulty ? <button type="button" disabled={saving || (canEdit && changes.length > 0)}
          onClick={() => { close(); onDifficulty(); }}>{difficultyNames[settings.difficulty]} <AliasIcon name="diagonal" size={15}/></button>
          : <strong>{difficultyNames[settings.difficulty]}</strong>}
      </div>
      {error && <p className="v11-settings__error" role="alert">{error}</p>}
      {onCopyRoomLink && <>
        <button className="v11-settings__identity" type="button" onClick={onCopyRoomLink}>
          Скопировать ссылку на комнату <AliasIcon name="copy" size={18}/>
        </button>
        <span role="status" className="v11-settings__note">{copyLinkStatus}</span>
      </>}
    </section>}
    <section className="v11-settings__group"><h3>Интерфейс</h3>
      <Toggle text="Звук игры" checked={sound} onClick={onToggleSound} />
      <Toggle text="Анимация интерфейса" checked={!motionPaused && !reducedMotion} disabled={reducedMotion} onClick={onToggleMotion} />
      {reducedMotion && <p className="v11-settings__note">Анимация ограничена в настройках устройства.</p>}
      <div className="v11-settings__line" role="group" aria-label="Тема сайта">
        <span>Тема сайта</span><div className="v11-settings__choices">
          {["day", "night"].map(theme => <button key={theme} type="button" aria-pressed={menuTheme.theme === theme}
            aria-label={theme === "day" ? "Дневная тема сайта" : "Ночная тема сайта"} onClick={() => menuTheme.setTheme(theme)}>
            {theme === "day" ? "День" : "Ночь"}</button>)}
        </div>
      </div>
    </section>
    <section className="v11-settings__group"><h3>Аккаунт</h3>
      <button type="button" className="v11-settings__identity" disabled={saving}
        aria-label={user ? `Меню профиля: ${user.nickname || user.email}` : "Войти в аккаунт"}
        onClick={() => { close(); if (user) onProfile(); else onLogin(); }}>
        <span>{user ? user.nickname || user.email : "Войти в аккаунт"}</span><AliasIcon name="diagonal" size={19}/>
      </button>
    </section>
  </AliasDialog>;
}
