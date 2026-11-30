import type { GbaButton } from '../../core/EmulatorCore';
import type { InputBus } from './InputBus';

/** 標準配置（Standard Gamepad）：下方鍵=B、右方鍵=A，LB/RB=L/R，Back=Select。 */
const BUTTON_MAP: Record<number, GbaButton> = {
  0: 'B', 1: 'A', 2: 'B', 3: 'A',
  4: 'L', 5: 'R',
  8: 'Select', 9: 'Start',
  12: 'Up', 13: 'Down', 14: 'Left', 15: 'Right',
};

/** 手把輸入（輪詢）。Phase 3 再補：重新對應、連線提示。 */
export function attachGamepad(bus: InputBus): () => void {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return () => {};
  const SRC = 'gamepad';
  let raf = 0;
  const state = new Map<GbaButton, boolean>();

  const tick = () => {
    raf = requestAnimationFrame(tick);
    const pad = [...navigator.getGamepads()].find((p) => p && p.connected);
    const want = new Set<GbaButton>();
    if (pad) {
      pad.buttons.forEach((btn, i) => {
        const m = BUTTON_MAP[i];
        if (m && btn.pressed) want.add(m);
      });
      const [ax = 0, ay = 0] = pad.axes;
      if (ax > 0.5) want.add('Right');
      if (ax < -0.5) want.add('Left');
      if (ay > 0.5) want.add('Down');
      if (ay < -0.5) want.add('Up');
    }
    for (const b of new Set([...state.keys(), ...want])) {
      const on = want.has(b);
      if (state.get(b) !== on) {
        bus.set(SRC, b, on);
        state.set(b, on);
      }
    }
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    bus.releaseSource(SRC);
  };
}
