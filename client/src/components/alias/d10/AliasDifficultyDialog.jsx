import { useEffect, useRef, useState } from "react";
import AliasDialog from "../AliasDialog";
import AliasDifficultyPicker, { difficultyNames } from "./AliasDifficultyPicker";
import "./AliasDifficultyDialog.css";

export default function AliasDifficultyDialog({ open, value, isHost, canEdit, connected, onSave, onClose }) {
  const selected = Object.hasOwn(difficultyNames, value) ? value : "normal";
  const [choice, setChoice] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const selectedRef = useRef(null);
  const savingRef = useRef(false);
  const writable = isHost && canEdit;
  const draft = writable ? choice ?? selected : selected;

  useEffect(() => {
    setChoice(null);
    setError("");
  }, [open, selected, writable]);

  function close() {
    if (!savingRef.current) onClose();
  }

  async function save() {
    if (!connected || !writable || savingRef.current || draft === selected) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      const result = await onSave({ difficulty: draft });
      if (result?.ok) onClose();
      else setError(result?.error || "Не удалось сохранить сложность. Попробуйте ещё раз.");
    } catch {
      setError("Не удалось связаться с сервером. Проверьте соединение и повторите попытку.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  let description;
  if (!connected) description = "Соединение потеряно. Выбор снова станет доступен после подключения.";
  else if (!isHost) description = "Сложность выбирает ведущий комнаты.";
  else if (!canEdit) description = "Сложность можно изменить между ходами.";

  return (
    <AliasDialog open={open} onClose={close} title="Сложность слов" description={description}
      className="d10-difficulty-dialog" initialFocusRef={writable && connected ? selectedRef : undefined}
      footer={
        <>
          <button className="alias-button alias-button--quiet" type="button" disabled={saving} onClick={close}>
            {writable ? "Отмена" : "Закрыть"}
          </button>
          {writable && (
            <button className="alias-button alias-button--primary" type="button" onClick={save}
              disabled={!connected || saving || draft === selected}>
              {saving ? "Сохраняем…" : "Сохранить"}
            </button>
          )}
        </>
      }
    >
      <AliasDifficultyPicker value={draft} disabled={!writable || !connected || saving}
        selectedRef={selectedRef} onChange={(next) => { setChoice(next); setError(""); }} />
      {error && <p className="d10-difficulty-dialog__error" role="alert">{error}</p>}
    </AliasDialog>
  );
}
