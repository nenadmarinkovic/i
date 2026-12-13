"use client";

import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  useDroppable,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  type SortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { createPortal } from "react-dom";
import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type SyntheticEvent,
} from "react";

type Sorting = { active: boolean; overlay: boolean; dropped: () => boolean };

const SortingContext = createContext<Sorting>({
  active: false,
  overlay: false,
  dropped: () => false,
});

export function useSorting() {
  return useContext(SortingContext);
}

const INTERACTIVE =
  "input, textarea, select, button, a, [role=checkbox], [role=menuitem], [contenteditable=true]";

function guard<E extends SyntheticEvent>(handler: (event: E) => void) {
  return (event: E) => {
    const target = event.target as HTMLElement | null;
    const current = event.currentTarget as HTMLElement;
    if (!target || !current.contains(target)) return;
    if (target !== current) {
      if (event.type === "keydown") return;
      const hit = target.closest(INTERACTIVE);
      if (hit && hit !== current && current.contains(hit)) return;
    }
    handler(event);
  };
}

export function SortableList({
  ids,
  onReorder,
  canDrop = () => true,
  onDropOn,
  onOver,
  onStay,
  overlay,
  strategy,
  grid = false,
  disabled = false,
  children,
}: {
  ids: string[];
  onReorder: (ids: string[], active: string, over: string) => void;
  canDrop?: (active: string, over: string) => boolean;
  onDropOn?: (active: string, target: string) => void;
  onOver?: (active: string | null, over: string | null) => void;
  onStay?: (active: string) => void;
  overlay?: (id: string) => ReactNode;
  strategy?: SortingStrategy;
  grid?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const [active, setActive] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const droppedAt = useRef(0);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 220, tolerance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: {
        start: ["Space"],
        cancel: ["Escape"],
        end: ["Space", "Enter"],
      },
    }),
  );

  const settle = () => {
    droppedAt.current = Date.now();
    onOver?.(null, null);
    delete document.documentElement.dataset.sorting;
    setDragged(null);
    requestAnimationFrame(() => requestAnimationFrame(() => setActive(false)));
  };

  const onDragEnd = ({ active: dragged, over }: DragEndEvent) => {
    settle();
    if (over && dragged.id === over.id) onStay?.(String(dragged.id));
    if (!over || dragged.id === over.id) return;
    const from = ids.indexOf(String(dragged.id));
    const to = ids.indexOf(String(over.id));
    if (from >= 0 && to < 0 && onDropOn) {
      onDropOn(String(dragged.id), String(over.id));
      return;
    }
    if (from < 0 || to < 0) return;
    if (!canDrop(String(dragged.id), String(over.id))) return;
    onReorder(arrayMove(ids, from, to), String(dragged.id), String(over.id));
  };

  const dropped = useCallback(
    () => Date.now() - droppedAt.current < 250,
    [],
  );
  const layered = overlay !== undefined;
  const sorting = useMemo<Sorting>(
    () => ({ active, overlay: layered, dropped }),
    [active, layered, dropped],
  );

  return (
    <SortingContext.Provider value={sorting}>
      <DndContext
        id={id}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={({ active: started }) => {
          document.documentElement.dataset.sorting = "";
          setDragged(String(started.id));
          setActive(true);
        }}
        onDragOver={({ active: dragged, over }) =>
          onOver?.(String(dragged.id), over ? String(over.id) : null)
        }
        onDragEnd={onDragEnd}
        onDragCancel={settle}
      >
        <SortableContext
          items={ids}
          strategy={strategy ?? (grid ? rectSortingStrategy : verticalListSortingStrategy)}
          disabled={disabled}
        >
          {children}
        </SortableContext>
        {overlay &&
          typeof document !== "undefined" &&
          createPortal(
            <DragOverlay
              dropAnimation={{ duration: 200, easing: "cubic-bezier(0.2, 0, 0, 1)" }}
            >
              {dragged ? overlay(dragged) : null}
            </DragOverlay>,
            document.body,
          )}
      </DndContext>
    </SortingContext.Provider>
  );
}

export function useSortableItem(id: string) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    position: "relative",
    zIndex: isDragging ? 20 : undefined,
    touchAction: "manipulation",
  };
  const handlers: Record<string, (event: SyntheticEvent) => void> =
    Object.fromEntries(
      Object.entries(listeners ?? {}).map(([name, handler]) => [
        name,
        guard(handler as (event: SyntheticEvent) => void),
      ]),
    );
  const { onKeyDown, ...pointer } = handlers;
  return {
    setNode: setNodeRef,
    style,
    props: { ...attributes, ...handlers },
    pointer,
    handle: { ...attributes, onKeyDown, ref: setActivatorNodeRef },
    dragging: isDragging,
  };
}

export function DropTarget({
  id,
  children,
}: {
  id: string;
  children: (over: boolean) => ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return <div ref={setNodeRef}>{children(isOver)}</div>;
}

export function Grip({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 10 10"
      aria-hidden
      className={className}
      fill="currentColor"
    >
      <circle cx="2.5" cy="2.5" r="1.3" />
      <circle cx="7.5" cy="2.5" r="1.3" />
      <circle cx="2.5" cy="7.5" r="1.3" />
      <circle cx="7.5" cy="7.5" r="1.3" />
    </svg>
  );
}
