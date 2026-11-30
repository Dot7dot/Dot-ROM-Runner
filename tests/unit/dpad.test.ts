import { describe, expect, it } from 'vitest';
import { dpadDirections } from '../../src/services/input/dpad';
import { hitTest } from '../../src/services/input/hitTest';
import { computeLayout } from '../../src/components/VirtualController/layout';

const R = 100;
const at = (deg: number, dist = 80) => {
  const rad = (deg * Math.PI) / 180;
  return dpadDirections(Math.cos(rad) * dist, Math.sin(rad) * dist, R).sort();
};

describe('dpadDirections', () => {
  it('maps 8 directions (screen coords, y down)', () => {
    expect(at(0)).toEqual(['Right']);
    expect(at(90)).toEqual(['Down']);
    expect(at(180)).toEqual(['Left']);
    expect(at(270)).toEqual(['Up']);
    expect(at(45)).toEqual(['Down', 'Right']);
    expect(at(135)).toEqual(['Down', 'Left']);
    expect(at(225)).toEqual(['Left', 'Up']);
    expect(at(315)).toEqual(['Right', 'Up']);
  });
  it('has a 15% dead zone', () => {
    expect(at(0, 14)).toEqual([]);
    expect(at(0, 16)).toEqual(['Right']);
    expect(dpadDirections(0, 0, R)).toEqual([]);
  });
  it('switches sectors at 22.5 degrees', () => {
    expect(at(20)).toEqual(['Right']);
    expect(at(25)).toEqual(['Down', 'Right']);
  });
});

describe('hitTest on a portrait layout', () => {
  const l = computeLayout({ width: 390, height: 844, insets: { top: 0, right: 0, bottom: 0, left: 0 } });
  it('hits A, B and the hidden A+B zone', () => {
    expect(hitTest(l, l.a.cx, l.a.cy)).toEqual(['A']);
    expect(hitTest(l, l.b.cx, l.b.cy)).toEqual(['B']);
    expect(hitTest(l, (l.a.cx + l.b.cx) / 2, (l.a.cy + l.b.cy) / 2).sort()).toEqual(['A', 'B']);
  });
  it('hit area is 20% larger than the visual', () => {
    const justOutsideVisual = l.a.cx + l.a.r * 1.1;
    expect(hitTest(l, justOutsideVisual, l.a.cy + 0.001)).toContain('A');
    expect(hitTest(l, l.a.cx, l.a.cy - l.a.r * 1.3)).not.toContain('A');
  });
  it('dpad diagonal presses two buttons, centre none', () => {
    const { cx, cy, r } = l.dpad;
    expect(hitTest(l, cx + r * 0.6, cy - r * 0.6).sort()).toEqual(['Right', 'Up']);
    expect(hitTest(l, cx, cy)).toEqual([]);
  });
  it('shoulders and small buttons', () => {
    expect(hitTest(l, l.l.x + l.l.w / 2, l.l.y + l.l.h / 2)).toEqual(['L']);
    expect(hitTest(l, l.r.x + l.r.w / 2, l.r.y + l.r.h / 2)).toEqual(['R']);
    expect(hitTest(l, l.select.cx, l.select.cy)).toEqual(['Select']);
    expect(hitTest(l, l.start.cx, l.start.cy)).toEqual(['Start']);
    expect(hitTest(l, 5, 5)).toEqual([]);
  });
});

describe('computeLayout', () => {
  it('chooses orientation and keeps 3:2 screen', () => {
    const p = computeLayout({ width: 390, height: 844, insets: { top: 47, right: 0, bottom: 34, left: 0 } });
    const ls = computeLayout({ width: 844, height: 390, insets: { top: 0, right: 47, bottom: 21, left: 47 } });
    expect(p.orientation).toBe('portrait');
    expect(ls.orientation).toBe('landscape');
    for (const x of [p, ls]) expect(Math.abs(x.screen.w / x.screen.h - 1.5)).toBeLessThan(1e-9);
    expect(computeLayout({ width: 844, height: 390, insets: { top: 0, right: 0, bottom: 0, left: 0 } }).screenScale).toBe(2);
    expect(p.screen.y).toBeGreaterThan(47);
  });
});
