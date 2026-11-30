import type { GbaButton } from '../../core/EmulatorCore';
import type { InputBus } from './InputBus';
import { hitTest, type ControlGeometry } from './hitTest';

interface TouchOptions {
  getGeometry: () => ControlGeometry;
  bus: InputBus;
  /** 回傳目前是否啟用觸覺回饋 */
  haptics: () => boolean;
}

/**
 * 整層一個 Pointer Events 監聽，自行 hit-test；
 * 手指滑動時重新計算，從 A 滑到 B 不必抬手。
 * 回傳 detach 函式。
 */
export function attachTouch(el: HTMLElement, opts: TouchOptions): () => void {
  const active = new Map<number, Set<GbaButton>>();

  const source = (id: number) => `touch:${id}`;

  const update = (e: PointerEvent) => {
    const prev = active.get(e.pointerId);
    if (!prev) return;
    const next = new Set(hitTest(opts.getGeometry(), e.clientX, e.clientY));
    let pressedNew = false;
    for (const b of prev) if (!next.has(b)) opts.bus.set(source(e.pointerId), b, false);
    for (const b of next)
      if (!prev.has(b)) {
        opts.bus.set(source(e.pointerId), b, true);
        pressedNew = true;
      }
    active.set(e.pointerId, next);
    if (pressedNew && opts.haptics()) {
      try {
        navigator.vibrate?.(10);
      } catch {
        /* iOS 不支援 */
      }
    }
  };

  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    active.set(e.pointerId, new Set());
    update(e);
  };
  const move = (e: PointerEvent) => {
    if (!active.has(e.pointerId)) return;
    e.preventDefault();
    update(e);
  };
  const end = (e: PointerEvent) => {
    if (!active.has(e.pointerId)) return;
    active.delete(e.pointerId);
    opts.bus.releaseSource(source(e.pointerId));
  };
  const block = (e: Event) => e.preventDefault();

  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
  el.addEventListener('contextmenu', block);
  el.addEventListener('touchstart', block, { passive: false });

  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', end);
    el.removeEventListener('pointercancel', end);
    el.removeEventListener('lostpointercapture', end);
    el.removeEventListener('contextmenu', block);
    el.removeEventListener('touchstart', block);
    for (const id of active.keys()) opts.bus.releaseSource(source(id));
    active.clear();
  };
}
