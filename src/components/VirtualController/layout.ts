import type { Circle, ControlGeometry, Rect } from '../../services/input/hitTest';

export type Orientation = 'portrait' | 'landscape';

export interface Insets { top: number; right: number; bottom: number; left: number }

export interface PlayerLayout extends ControlGeometry {
  orientation: Orientation;
  width: number;
  height: number;
  /** 控制器整體縮放（相對於 iPhone 14 基準） */
  scale: number;
  /** 螢幕外框（bezel） */
  bezel: Rect;
  /** GBA 畫面（canvas）實際顯示矩形 */
  screen: Rect;
  /** 畫面縮放倍率（整數優先） */
  screenScale: number;
  /** MENU 膠囊 */
  menu: Rect;
}

export interface LayoutOptions {
  width: number;
  height: number;
  insets: Insets;
  /** 使用者設定的按鍵大小係數（0.9 / 1 / 1.1） */
  sizeFactor?: number;
}

export const GBA_W = 240;
export const GBA_H = 160;
const BEZEL_PAD = 10;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 整數倍優先（≥2 倍時取整數），放不下 2 倍時用最大可容納尺寸。 */
export function fitScreenScale(availW: number, availH: number): number {
  const raw = Math.min(availW / GBA_W, availH / GBA_H);
  return raw >= 2 ? Math.floor(raw) : Math.max(raw, 0.5);
}

function circle(cx: number, cy: number, d: number): Circle {
  return { cx, cy, r: d / 2 };
}

/** 純函式：依視窗尺寸與安全區算出所有元件的位置（單位 px，座標同 clientX/Y）。 */
export function computeLayout({ width: w, height: h, insets, sizeFactor = 1 }: LayoutOptions): PlayerLayout {
  const orientation: Orientation = h > w ? 'portrait' : 'landscape';
  const { top: sat, right: sar, bottom: sab, left: sal } = insets;
  const sizeBase = orientation === 'portrait' ? w / 390 : h / 390;
  const s = clamp(sizeBase, 0.8, 1.3) * sizeFactor;

  const abD = 68 * s;
  const abGap = 80 * s;
  const tilt = (25 * Math.PI) / 180;
  const abDx = -abGap * Math.cos(tilt);
  const abDy = abGap * Math.sin(tilt);
  const lrW = 88 * s;
  const lrH = 36 * s;
  const smallD = 30 * s;
  const menuW = 72 * s;
  const menuH = 28 * s;

  if (orientation === 'portrait') {
    const gutter = 16;
    const availW = w - sal - sar - gutter * 2 - BEZEL_PAD * 2;
    const availH = h * 0.42;
    const screenScale = fitScreenScale(availW, availH);
    const sw = GBA_W * screenScale;
    const sh = GBA_H * screenScale;
    const bw = sw + BEZEL_PAD * 2;
    const bh = sh + BEZEL_PAD * 2;
    const bx = sal + (w - sal - sar - bw) / 2;
    const by = sat + 14 + menuH / 2 + 10;
    const bezel = { x: bx, y: by, w: bw, h: bh };
    const screen = { x: bx + BEZEL_PAD, y: by + BEZEL_PAD, w: sw, h: sh };

    const lrTop = by + bh + 12 * s;
    const l = { x: bx, y: lrTop, w: lrW, h: lrH };
    const r = { x: bx + bw - lrW, y: lrTop, w: lrW, h: lrH };

    const ssY = h - sab - 54 * s;
    const centerX = sal + (w - sal - sar) / 2;
    const select = circle(centerX - 34 * s, ssY, smallD);
    const start = circle(centerX + 34 * s, ssY, smallD);

    const zoneTop = lrTop + lrH + 8;
    const zoneBottom = ssY - 36 * s;
    const cy = zoneTop + (zoneBottom - zoneTop) * 0.42;
    const dpadD = 150 * s;
    const dpad = circle(sal + 18 + dpadD / 2, cy + 14 * s, dpadD);
    const aCx = w - sar - 22 - abD / 2;
    const a = circle(aCx, cy - 20 * s, abD);
    const b = circle(aCx + abDx, a.cy + abDy, abD);

    const menu = { x: sal + (w - sal - sar - menuW) / 2, y: by - menuH / 2 - 2, w: menuW, h: menuH };
    return { orientation, width: w, height: h, scale: s, bezel, screen, screenScale, menu, dpad, a, b, l, r, select, start };
  }

  // landscape
  const availW = w - sal - sar - 290;
  const availH = h - sat - sab - 16 - BEZEL_PAD * 2;
  const screenScale = fitScreenScale(availW, availH);
  const sw = GBA_W * screenScale;
  const sh = GBA_H * screenScale;
  const bw = sw + BEZEL_PAD * 2;
  const bh = sh + BEZEL_PAD * 2;
  const bx = sal + (w - sal - sar - bw) / 2;
  const by = sat + (h - sat - sab - bh) / 2;
  const bezel = { x: bx, y: by, w: bw, h: bh };
  const screen = { x: bx + BEZEL_PAD, y: by + BEZEL_PAD, w: sw, h: sh };

  const edge = 12;
  const topY = sat + 8;
  const l = { x: sal + edge, y: topY, w: lrW, h: lrH };
  const r = { x: w - sar - edge - lrW, y: topY, w: lrW, h: lrH };
  const row2 = topY + lrH + 34 * s;
  const select = circle(sal + edge + 18 * s, row2, smallD);
  const start = circle(sal + edge + 18 * s + 56 * s, row2, smallD);
  const menu = { x: w - sar - edge - menuW, y: row2 - menuH / 2, w: menuW, h: menuH };

  const dpadD = 130 * s;
  const dpad = circle(sal + edge + 6 + dpadD / 2, clamp(h / 2 + 46 * s, row2 + 40 * s + dpadD / 2, h - sab - 10 - dpadD / 2), dpadD);
  const aCx = w - sar - 20 - abD / 2;
  const a = circle(aCx, h / 2 - 8 * s, abD);
  const b = circle(aCx + abDx, a.cy + abDy, abD);

  return { orientation, width: w, height: h, scale: s, bezel, screen, screenScale, menu, dpad, a, b, l, r, select, start };
}
