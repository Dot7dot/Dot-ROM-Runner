import type { GbaButton } from '../../core/EmulatorCore';
import { dpadDirections } from './dpad';

export interface Circle { cx: number; cy: number; r: number }
export interface Rect { x: number; y: number; w: number; h: number }

export interface ControlGeometry {
  dpad: Circle;
  a: Circle;
  b: Circle;
  l: Rect;
  r: Rect;
  select: Circle;
  start: Circle;
}

/** 熱區比視覺大 20% */
export const HIT_SCALE = 1.2;
/** 小圓鈕熱區的最小半徑（px），避免 28px 的鈕太難按 */
const MIN_SMALL_HIT_R = 22;

export function circleHitRadius(c: Circle, min = 0) {
  return Math.max(c.r * HIT_SCALE, min);
}

function inRect(rc: Rect, x: number, y: number) {
  const ex = (rc.w * (HIT_SCALE - 1)) / 2;
  const ey = (rc.h * (HIT_SCALE - 1)) / 2;
  return x >= rc.x - ex && x <= rc.x + rc.w + ex && y >= rc.y - ey && y <= rc.y + rc.h + ey;
}

interface Candidate { buttons: GbaButton[]; score: number }

/** 自行 hit-test：回傳座標 (x, y) 目前按下的按鍵集合。 */
export function hitTest(g: ControlGeometry, x: number, y: number): GbaButton[] {
  const cands: Candidate[] = [];

  // 十字鍵
  {
    const hr = circleHitRadius(g.dpad);
    const dx = x - g.dpad.cx;
    const dy = y - g.dpad.cy;
    const d = Math.hypot(dx, dy);
    if (d <= hr) {
      const dirs = dpadDirections(dx, dy, hr);
      if (dirs.length) cands.push({ buttons: dirs, score: d / hr });
    }
  }

  // A / B / A+B
  {
    const ha = circleHitRadius(g.a);
    const hb = circleHitRadius(g.b);
    const da = Math.hypot(x - g.a.cx, y - g.a.cy);
    const db = Math.hypot(x - g.b.cx, y - g.b.cy);
    const mx = (g.a.cx + g.b.cx) / 2;
    const my = (g.a.cy + g.b.cy) / 2;
    const gap = Math.hypot(g.a.cx - g.b.cx, g.a.cy - g.b.cy);
    const inMid = Math.hypot(x - mx, y - my) <= gap * 0.22; // 隱藏的 A+B 熱區
    const inA = da <= ha;
    const inB = db <= hb;
    if ((inA && inB) || inMid) cands.push({ buttons: ['A', 'B'], score: 0.01 });
    else if (inA) cands.push({ buttons: ['A'], score: da / ha });
    else if (inB) cands.push({ buttons: ['B'], score: db / hb });
  }

  // 小圓鈕
  for (const [name, c] of [['Select', g.select], ['Start', g.start]] as const) {
    const hr = circleHitRadius(c, MIN_SMALL_HIT_R);
    const d = Math.hypot(x - c.cx, y - c.cy);
    if (d <= hr) cands.push({ buttons: [name], score: d / hr });
  }

  // 肩鍵
  if (inRect(g.l, x, y)) cands.push({ buttons: ['L'], score: 0.5 });
  if (inRect(g.r, x, y)) cands.push({ buttons: ['R'], score: 0.5 });

  if (!cands.length) return [];
  cands.sort((p, q) => p.score - q.score);
  return cands[0].buttons;
}
