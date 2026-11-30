/**
 * 整個 App 共用的核心畫布。
 * mGBA 的 Module 只會建立一次並綁定在這個 canvas 上；PlayerScreen 每次進入時把它掛進 DOM，離開時卸下。
 */
let canvas: HTMLCanvasElement | null = null;

export function getSharedCanvas(): HTMLCanvasElement {
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 160;
    canvas.className = 'gba-canvas';
    canvas.tabIndex = -1;
  }
  return canvas;
}
