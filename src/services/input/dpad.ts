import type { GbaButton } from '../../core/EmulatorCore';

export type DpadButton = Extract<GbaButton, 'Up' | 'Down' | 'Left' | 'Right'>;

/** 中心死區比例（相對於熱區半徑） */
export const DPAD_DEAD_ZONE = 0.15;
/** sin(22.5°)：八個 45° 扇區，斜角同時按兩鍵 */
const T = Math.sin(Math.PI / 8);

/**
 * 由相對於十字鍵中心的位移 (dx, dy)（螢幕座標，y 向下）與熱區半徑，
 * 回傳 8 方向對應的按鍵（斜角為兩鍵）。死區內回傳空陣列。
 */
export function dpadDirections(dx: number, dy: number, radius: number): DpadButton[] {
  const dist = Math.hypot(dx, dy);
  if (dist === 0 || dist < radius * DPAD_DEAD_ZONE) return [];
  const out: DpadButton[] = [];
  if (dx / dist > T) out.push('Right');
  else if (dx / dist < -T) out.push('Left');
  if (dy / dist > T) out.push('Down');
  else if (dy / dist < -T) out.push('Up');
  return out;
}
