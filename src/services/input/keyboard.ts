import type { GbaButton } from '../../core/EmulatorCore';
import type { InputBus } from './InputBus';

export const KEY_MAP: Record<string, GbaButton> = {
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  KeyZ: 'B',
  KeyX: 'A',
  KeyA: 'L',
  KeyS: 'R',
  Enter: 'Start',
  ShiftLeft: 'Select',
  ShiftRight: 'Select',
};

/** 鍵盤輸入來源。Tab = 按住加速（透過 onTurbo 回報）。 */
export function attachKeyboard(bus: InputBus, onTurbo?: (down: boolean) => void): () => void {
  const SRC = 'keyboard';
  const held = new Map<string, GbaButton>();

  const down = (e: KeyboardEvent) => {
    if (e.code === 'Tab') {
      e.preventDefault();
      if (!e.repeat) onTurbo?.(true);
      return;
    }
    const b = KEY_MAP[e.code];
    if (!b) return;
    e.preventDefault();
    held.set(e.code, b);
    bus.set(SRC, b, true);
  };
  const up = (e: KeyboardEvent) => {
    if (e.code === 'Tab') {
      onTurbo?.(false);
      return;
    }
    const b = held.get(e.code);
    if (!b) return;
    held.delete(e.code);
    // 兩個實體鍵對應同一鍵（左右 Shift）時，另一個還按著就不放開
    if (![...held.values()].includes(b)) bus.set(SRC, b, false);
  };
  const blur = () => {
    held.clear();
    bus.releaseSource(SRC);
    onTurbo?.(false);
  };

  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', blur);
    blur();
  };
}
