import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { reorderProfileItems } from "./boardModel";
import { verticalDropTarget, verticalDragTransform } from "./dragGeometry";
import ProfileTooltip from "./ProfileTooltip";
import "./ProfileDrag.css";

const InteractionContext = createContext(null);

function useInteractionLock() {
  const current = useRef(null);
  const [lock, setLock] = useState(null);
  return {
    lock,
    acquire(owner, phase = "save") {
      if (current.current) return null;
      const token = { owner, phase };
      current.current = token;
      setLock(token);
      return () => {
        if (current.current !== token) return;
        current.current = null;
        setLock(null);
      };
    },
  };
}

export function ProfileBoardInteraction({ children }) {
  const interaction = useInteractionLock();
  return <InteractionContext.Provider value={interaction}>{children}</InteractionContext.Provider>;
}

export function useProfileBoardInteraction() {
  const shared = useContext(InteractionContext);
  const local = useInteractionLock();
  return shared || local;
}

function SortableItem({ item, itemKey, getLabel, disabled, actionDisabled, draggable, onHandleClick, onHandlePointerDown, handleExpanded, as: Tag, className, children }) {
  const {
    attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging,
  } = useSortable({
    id: String(item[itemKey]),
    disabled,
    transition: { duration: 180, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
  });
  const handle = draggable || onHandleClick ? (
    <ProfileTooltip content={onHandleClick ? <><strong>Удерживайте и перетаскивайте,</strong> чтобы переместить<br /><strong>Щёлкните,</strong> чтобы управлять</> : "Удерживайте и перетаскивайте, чтобы переместить"}>
    <button
      {...(draggable ? attributes : {})}
      {...(!disabled && draggable ? listeners : {})}
      ref={setActivatorNodeRef}
      type="button"
      className="pc-drag-handle"
      aria-label={`${onHandleClick ? "Управлять:" : "Переместить"} ${getLabel(item)}`}
      aria-roledescription={draggable ? "перемещаемый элемент" : undefined}
      aria-haspopup={onHandleClick ? "menu" : undefined}
      aria-expanded={onHandleClick ? handleExpanded : undefined}
      aria-disabled={(onHandleClick ? actionDisabled : disabled) || undefined}
      onPointerDown={(event) => { onHandlePointerDown?.(); if (!disabled && draggable) listeners?.onPointerDown?.(event); }}
      onKeyDown={(event) => {
        if (onHandleClick && !isDragging && ["Enter", "ArrowDown"].includes(event.key)) {
          event.preventDefault();
          if (!actionDisabled) { onHandlePointerDown?.(); onHandleClick(item, event); }
        } else if (!disabled && draggable) listeners?.onKeyDown?.(event);
      }}
      onClick={(event) => { if (!actionDisabled) onHandleClick?.(item, event); }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        {[7, 12, 17].flatMap((y) => [9, 15].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.5" />))}
      </svg>
    </button>
    </ProfileTooltip>
  ) : null;
  return (
    <Tag
      ref={setNodeRef}
      className={`${className} pc-sortable-item${isDragging ? " pc-sortable-item--dragging" : ""}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-sortable-id={String(item[itemKey])}
    >
      {children(item, handle)}
    </Tag>
  );
}

// Each list gets its own DndContext. A game can never fall into another game list
// or be mistaken for a board widget, even when the contexts are nested.
export function ProfileSortableList({
  items,
  itemKey = "id",
  getLabel,
  isSelf,
  busy = false,
  layout = "vertical",
  kind = "games",
  className = "",
  itemClassName = "",
  itemTag = "div",
  onReorder,
  onHandleClick,
  expandedHandleId,
  renderPreview,
  children,
  interaction: suppliedInteraction,
}) {
  const id = useId();
  const localInteraction = useProfileBoardInteraction();
  const interaction = suppliedInteraction || localInteraction;
  const releaseDrag = useRef(null);
  const container = useRef(null);
  const scrollContainer = useRef(null);
  const activeHandle = useRef(null);
  const pointer = useRef(null);
  const widgets = kind === "widgets";
  const [activeId, setActiveId] = useState(null);
  const [pending, setPending] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  const saving = useRef(false);
  const suppressClick = useRef(false);
  const displayed = pending || items;
  const draggable = isSelf && items.length > 1;
  const disabled = !draggable || busy || Boolean(pending) ||
    Boolean(interaction.lock && !(interaction.lock.owner === id && interaction.lock.phase === "drag"));
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, scrollBehavior: "auto" }),
  );
  useEffect(() => () => releaseDrag.current?.(), []);
  useEffect(() => {
    if (activeId === null) return;
    // The pointer sensor cancels on Escape without preventing a native dialog's
    // default close action. Cancel only this drag and keep the profile open.
    const preventDialogClose = (event) => {
      if (event.key === "Escape") event.preventDefault();
    };
    document.addEventListener("keydown", preventDialogClose, true);
    return () => document.removeEventListener("keydown", preventDialogClose, true);
  }, [activeId]);

  const label = (itemId) => {
    const item = displayed.find((item) => String(item[itemKey]) === String(itemId));
    return item ? getLabel(item) : "Элемент";
  };
  const position = (itemId) => displayed.findIndex((item) => String(item[itemKey]) === String(itemId)) + 1;
  const finishDrag = () => {
    releaseDrag.current?.();
    releaseDrag.current = null;
    setActiveId(null);
  };
  const restoreHandleFocus = () => {
    const handle = activeHandle.current;
    requestAnimationFrame(() => {
      if (handle?.isConnected) handle.focus({ preventScroll: true });
    });
  };
  const activeItem = displayed.find((item) => String(item[itemKey]) === activeId);
  const overlay = (
    <DragOverlay zIndex={12000} dropAnimation={null} style={{ pointerEvents: "none" }}>
      {activeItem ? (
        <div className={`pc-profile pc-drag-preview pc-drag-preview--${layout}`} aria-hidden="true">
          {renderPreview ? renderPreview(activeItem) : <strong>{getLabel(activeItem)}</strong>}
        </div>
      ) : null}
    </DragOverlay>
  );
  return (
    <DndContext
      id={id}
      sensors={sensors}
      modifiers={widgets ? [verticalDragTransform] : undefined}
      autoScroll={{
        acceleration: 3,
        interval: 16,
        threshold: { x: 0, y: 0.08 },
        layoutShiftCompensation: false,
        canScroll: (element) => {
          if (element !== scrollContainer.current) return false;
          const point = pointer.current;
          const bounds = element.getBoundingClientRect();
          return !point || (point.x >= bounds.left && point.x <= bounds.right && point.y >= bounds.top && point.y <= bounds.bottom);
        },
      }}
      collisionDetection={(args) => {
        const point = args.pointerCoordinates;
        pointer.current = point;
        const bounds = container.current?.getBoundingClientRect();
        if (widgets && point) {
          const target = verticalDropTarget(point, bounds, args.droppableContainers.map((entry) => ({ id: entry.id, rect: args.droppableRects.get(entry.id) })));
          const entry = args.droppableContainers.find((entry) => entry.id === target);
          return entry ? [{ id: entry.id, data: { droppableContainer: entry, value: 0 } }] : [];
        }
        if (point && bounds && (point.x < bounds.left || point.x > bounds.right || point.y < bounds.top || point.y > bounds.bottom)) return [];
        return closestCenter(args);
      }}
      accessibility={{
        restoreFocus: false,
        screenReaderInstructions: {
          draggable: "Для перемещения нажмите пробел или Enter. Используйте стрелки, чтобы выбрать новое место. Снова нажмите пробел или Enter, чтобы сохранить порядок. Escape отменит перемещение.",
        },
        announcements: {
          onDragStart: ({ active }) => `Выбрано: ${label(active.id)}. Позиция ${position(active.id)} из ${displayed.length}.`,
          onDragOver: ({ active, over }) => over
            ? `${label(active.id)}: позиция ${position(over.id)} из ${displayed.length}.`
            : "За пределами списка. Отпустите, чтобы отменить.",
          onDragEnd: ({ active, over }) => over && active.id !== over.id
            ? `${label(active.id)}: позиция ${position(over.id)}. Сохранение порядка.`
            : "Порядок не изменён.",
          onDragCancel: () => "Перемещение отменено. Порядок не изменён.",
        },
      }}
      onDragStart={({ active, activatorEvent }) => {
        if (disabled) return;
        releaseDrag.current = interaction.acquire(id, "drag");
        if (!releaseDrag.current) return;
        suppressClick.current = true;
        activeHandle.current = activatorEvent.target?.closest?.(".pc-drag-handle");
        scrollContainer.current = null;
        for (let parent = container.current?.parentElement; parent; parent = parent.parentElement) {
          if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) {
            scrollContainer.current = parent;
            break;
          }
        }
        setActiveId(String(active.id));
      }}
      onDragCancel={() => { finishDrag(); restoreHandleFocus(); }}
      onDragEnd={async ({ active, over }) => {
        const allowed = Boolean(releaseDrag.current);
        finishDrag();
        if (!allowed || saving.current || !over) { restoreHandleFocus(); return; }
        const next = reorderProfileItems(items, active.id, over.id, itemKey);
        if (next === items) { restoreHandleFocus(); return; }
        saving.current = true;
        setPending(next);
        setAnnouncement("Сохраняем порядок…");
        try {
          const success = await onReorder(next, active.id, over.id);
          setAnnouncement(success ? "Порядок сохранён." : "Не удалось сохранить порядок. Восстановлен прежний порядок; попробуйте ещё раз.");
        } catch {
          setAnnouncement("Не удалось сохранить порядок. Восстановлен прежний порядок; попробуйте ещё раз.");
        } finally {
          saving.current = false;
          setPending(null);
          restoreHandleFocus();
        }
      }}
    >
      <SortableContext items={displayed.map((item) => String(item[itemKey]))} strategy={layout === "grid" ? rectSortingStrategy : verticalListSortingStrategy}>
        <div ref={container} className={className} aria-busy={Boolean(pending) || undefined}>
          {displayed.map((item, index) => (
            <SortableItem
              key={String(item[itemKey])}
              item={item}
              itemKey={itemKey}
              getLabel={getLabel}
              disabled={disabled}
              actionDisabled={busy || Boolean(pending) || Boolean(interaction.lock)}
              draggable={draggable}
              onHandleClick={isSelf && onHandleClick ? (entry, event) => {
                if (suppressClick.current) { suppressClick.current = false; return; }
                onHandleClick(entry, event);
              } : undefined}
              onHandlePointerDown={() => { suppressClick.current = false; }}
              handleExpanded={String(item[itemKey]) === String(expandedHandleId)}
              as={itemTag}
              className={typeof itemClassName === "function" ? itemClassName(item) : itemClassName}
            >
              {(entry, handle) => children(entry, index, handle)}
            </SortableItem>
          ))}
        </div>
      </SortableContext>
      <span className="pc-drag-announcement" role="status" aria-live="polite" aria-atomic="true">{announcement}</span>
      {typeof document !== "undefined" ? createPortal(overlay, container.current?.closest("dialog") || document.body) : null}
    </DndContext>
  );
}
