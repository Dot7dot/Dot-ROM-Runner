/** 產生像素風的占位封面（48×32，顯示時以 pixelated 放大）。 */

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function coverPalette(seed: string) {
  const h = hash(seed) % 360;
  return {
    h,
    top: `hsl(${h} 70% 22%)`,
    bottom: `hsl(${(h + 40) % 360} 75% 48%)`,
    sprite: `hsl(${(h + 180) % 360} 90% 78%)`,
    accent: `hsl(${(h + 90) % 360} 90% 65%)`,
  };
}

export function generateCover(seed: string): Promise<Blob | undefined> {
  return new Promise((resolve) => {
    try {
      const W = 48;
      const H = 32;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const c = canvas.getContext('2d');
      if (!c) return resolve(undefined);
      const rnd = mulberry32(hash(seed));
      const pal = coverPalette(seed);

      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, pal.top);
      g.addColorStop(1, pal.bottom);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      // 星點
      c.fillStyle = 'rgba(255,255,255,0.55)';
      for (let i = 0; i < 14; i++) c.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * 14), 1, 1);
      // 地平線像素塊
      c.fillStyle = 'rgba(0,0,0,0.35)';
      for (let x = 0; x < W; x += 2) {
        const hh = 3 + Math.floor(rnd() * 5);
        c.fillRect(x, H - hh, 2, hh);
      }
      // 左右對稱的 7×7 精靈
      const S = 7;
      const cells: boolean[][] = [];
      for (let y = 0; y < S; y++) {
        const row: boolean[] = [];
        for (let x = 0; x < 4; x++) row.push(rnd() > 0.45);
        cells.push([...row, ...row.slice(0, 3).reverse()]);
      }
      const px = 2;
      const ox = Math.floor((W - S * px) / 2);
      const oy = 6;
      c.fillStyle = pal.sprite;
      cells.forEach((row, y) => row.forEach((on, x) => on && c.fillRect(ox + x * px, oy + y * px, px, px)));
      c.fillStyle = pal.accent;
      c.fillRect(ox + 5 * px, oy + 2 * px, px, px);
      c.fillRect(ox + 8 * px, oy + 2 * px, px, px);

      canvas.toBlob((b) => resolve(b ?? undefined), 'image/png');
    } catch {
      resolve(undefined);
    }
  });
}
