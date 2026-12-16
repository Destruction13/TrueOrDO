import { useEffect } from "react";
export default function useSocialOutsideDismiss(panel, isOpen, onClose) {
  useEffect(() => {
    if (!isOpen) return;
    const outside = (event) => {
      if (
        panel.current?.contains(event.target) ||
        event.target.closest?.(
          ".social-header-toggle, .social-launcher, .social-message-menu, .pc-mini, [data-profile-layer], dialog, .pc-profile-tooltip",
        )
      )
        return;
      onClose();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [panel, isOpen, onClose]);
}
