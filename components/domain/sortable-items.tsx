'use client';

import { createContext, useContext, useId, useRef } from 'react';

import {
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';

import { type OrderEntry, computeReorderUpdates } from '@/core/reorder';
import { UnifiedMediaItem } from '@/core/types/media';

const SuppressClickContext = createContext<React.RefObject<boolean> | null>(null);

// Po upuszczeniu przegladarka wysyla "click" — karta go tlumi, zeby nie otwierac okna.
export function useDragClickGuard() {
  const suppressClick = useContext(SuppressClickContext);
  return (e: React.MouseEvent<HTMLElement>) => {
    if (suppressClick?.current && e.currentTarget.contains(e.target as Node)) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
}

// Pozycje ukryte na telefonie (CSS) nie maja wymiarow — bez tego "lezalyby" w rogu ekranu.
const closestVisible: CollisionDetection = (args) =>
  closestCenter({
    ...args,
    droppableContainers: args.droppableContainers.filter(
      ({ id }) => (args.droppableRects.get(id)?.width ?? 0) > 0
    ),
  });

interface SortableItemsProps {
  items: UnifiedMediaItem[]; // posortowane malejaco po dacie
  onReorder: (updates: OrderEntry[]) => void;
  children: React.ReactNode;
}

// Przeciaganie pozycji jednej listy; same karty (useSortable) sa w `children`.
export function SortableItems({ items, onReorder, children }: SortableItemsProps) {
  const suppressClick = useRef(false);

  // Stale id dla dnd-kit (aria-describedby) — bez tego licznik daje inne id na
  // serwerze i w przegladarce, co konczy sie bledem hydratacji.
  const dndId = useId();

  const sensors = useSensors(
    // Mysz: przeciaganie dopiero po przesunieciu o 8 px, wiec zwykly klik otwiera modal.
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    // Dotyk: przytrzymanie, zeby przewijanie strony dzialalo normalnie.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const releaseClick = () => {
    setTimeout(() => {
      suppressClick.current = false;
    }, 0);
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    releaseClick();
    if (!over || active.id === over.id) return;

    const oldIndex = items.findIndex((i) => i.externalId === active.id);
    const newIndex = items.findIndex((i) => i.externalId === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const entries: OrderEntry[] = items.map((i) => ({ id: i.externalId, ts: i.activityTs ?? 0 }));
    const updates = computeReorderUpdates(arrayMove(entries, oldIndex, newIndex), newIndex);
    if (updates.length > 0) onReorder(updates);
  };

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={closestVisible}
      onDragStart={() => {
        suppressClick.current = true;
      }}
      onDragEnd={handleDragEnd}
      onDragCancel={releaseClick}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            'Aby przenieść kartę, naciśnij spację lub Enter. Strzałkami zmieniasz pozycję, spacją lub Enterem upuszczasz, Escape anuluje.',
        },
      }}
    >
      <SortableContext items={items.map((i) => i.externalId)} strategy={rectSortingStrategy}>
        <SuppressClickContext.Provider value={suppressClick}>
          {children}
        </SuppressClickContext.Provider>
      </SortableContext>
    </DndContext>
  );
}
