import { useId, useLayoutEffect, useRef, useState } from "react";
import AliasIcon from "./AliasIcon";
import "./AliasDialog.css";
import "./AliasAuthModal.css";
import "./d10/AliasD10Dialogs.css";
import "./v11/AliasV11Dialog.css";

export default function AliasDialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className = "",
  focusableBody = false,
  initialFocusRef,
}) {
  const ref = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  const lastOpenContent = useRef(null);
  const [outgoing, setOutgoing] = useState(null);
  const content = (
    <>
      <div className="alias-dialog__head">
        <h2 id={titleId}>{title}</h2>
        <button
          className="alias-icon-button"
          type="button"
          onClick={onClose}
          aria-label="Закрыть окно"
        >
          <AliasIcon name="close" />
        </button>
      </div>
      <div
        className="alias-dialog__body"
        tabIndex={focusableBody ? 0 : undefined}
        role={focusableBody ? "region" : undefined}
        aria-labelledby={focusableBody ? titleId : undefined}
      >
        {description && <p id={descriptionId} className="alias-dialog__description">{description}</p>}
        {children}
      </div>
      {footer && <div className="alias-dialog__foot">{footer}</div>}
    </>
  );
  useLayoutEffect(() => {
    if (open) lastOpenContent.current = content;
  });
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
        initialFocusRef?.current?.focus({ preventScroll: true });
      }
      return;
    }
    if (!dialog.open) return;
    // Native close releases focus and modality immediately. Keep only the outgoing
    // view while its opacity fades, so changing confirmation copy cannot flash.
    dialog.close();
    const previous = lastOpenContent.current;
    lastOpenContent.current = null;
    const duration = parseFloat(getComputedStyle(dialog).transitionDuration);
    if (duration >= .001) {
      setOutgoing(previous);
      const timer = window.setTimeout(() => setOutgoing(null), duration * 1000 + 20);
      return () => clearTimeout(timer);
    }
    setOutgoing(null);
  }, [open, initialFocusRef]);
  return (
    <dialog
      ref={ref}
      inert={open ? undefined : ""}
      aria-hidden={open ? undefined : true}
      className={`alias-dialog d10-dialog v11-dialog ${className}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) {
          const box = ref.current.getBoundingClientRect();
          if (
            event.clientX < box.left ||
            event.clientX > box.right ||
            event.clientY < box.top ||
            event.clientY > box.bottom
          )
            onClose();
        }
      }}
    >
      {open ? content : outgoing}
    </dialog>
  );
}
