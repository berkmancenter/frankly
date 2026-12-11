import { useCallback, useEffect, useState } from 'react';

/**
 * Mouse drag-to-scroll for a horizontally scrollable element (touch already scrolls natively).
 * Suppresses the click that ends a drag so cards don't navigate when you let go.
 */
export function useDragScroll<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null);
  const ref = useCallback((node: T | null) => setEl(node), []);

  useEffect(() => {
    if (!el) return;
    let down = false;
    let startX = 0;
    let startScroll = 0;
    let moved = 0;

    const onDown = (e: PointerEvent) => {
      moved = 0;
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true;
      startX = e.clientX;
      startScroll = el.scrollLeft;
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - startX;
      moved = Math.max(moved, Math.abs(dx));
      el.scrollLeft = startScroll - dx;
    };
    const onUp = (e: PointerEvent) => {
      down = false;
      if (!(e.target instanceof Node) || !el.contains(e.target)) moved = 0;
    };
    const onClickCapture = (e: MouseEvent) => {
      if (e.detail === 0) {
        moved = 0;
        return;
      }
      if (moved > 5) {
        e.stopPropagation();
        e.preventDefault();
        moved = 0;
      }
    };

    const onCancel = () => {
      down = false;
      moved = 0;
    };
    const onDragStart = (e: DragEvent) => {
      if (down) e.preventDefault();
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('dragstart', onDragStart);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
    el.addEventListener('click', onClickCapture, true);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
      el.removeEventListener('click', onClickCapture, true);
    };
  }, [el]);
  return ref;
}
