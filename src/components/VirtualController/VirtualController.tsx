import { useEffect, useRef } from 'react';
import type { GbaButton } from '../../core/EmulatorCore';
import type { InputBus } from '../../services/input/InputBus';
import { attachTouch } from '../../services/input/touch';
import { t } from '../../i18n/zh-TW';
import type { PlayerLayout } from './layout';
import { useSettingsStore } from '../../stores/settingsStore';
import './VirtualController.css';

interface Props {
  layout: PlayerLayout;
  bus: InputBus;
}

const circleStyle = (c: { cx: number; cy: number; r: number }) => ({
  left: c.cx - c.r,
  top: c.cy - c.r,
  width: c.r * 2,
  height: c.r * 2,
});
const rectStyle = (r: { x: number; y: number; w: number; h: number }) => ({
  left: r.x,
  top: r.y,
  width: r.w,
  height: r.h,
});

/**
 * 虛擬手把：整層一個 Pointer Events 監聽（見 services/input/touch.ts），
 * 按下狀態以 data-pressed 直接寫在 DOM 上，不經 React state。
 */
export function VirtualController({ layout, bus }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const opacity = useSettingsStore((s) => s.opacity);

  useEffect(() => {
    const root = rootRef.current!;
    const detach = attachTouch(root, {
      getGeometry: () => layoutRef.current,
      bus,
      haptics: () => useSettingsStore.getState().haptics,
    });
    // 視覺狀態：訂閱 bus 的有效狀態變化（含鍵盤 / 手把），直接寫 DOM。
    const unsub = bus.subscribe((button: GbaButton, pressed: boolean) => {
      const els = root.querySelectorAll<HTMLElement>(`[data-btn="${button}"]`);
      els.forEach((el) => {
        if (pressed) el.setAttribute('data-pressed', '');
        else el.removeAttribute('data-pressed');
      });
    });
    return () => {
      detach();
      unsub();
    };
  }, [bus]);

  const { dpad, a, b, l, r, select, start } = layout;

  return (
    <div ref={rootRef} className="vc" data-layout={layout.orientation} style={{ opacity }} aria-label="虛擬手把">
      <div className="vc-shoulder" data-btn="L" style={rectStyle(l)} aria-label="L">
        <span>L</span>
      </div>
      <div className="vc-shoulder" data-btn="R" style={rectStyle(r)} aria-label="R">
        <span>R</span>
      </div>

      <div className="vc-dpad" style={circleStyle(dpad)} aria-label={t.player.dpad}>
        <div className="vc-dpad-well" />
        <div className="vc-dpad-cross">
          <div className="vc-arm up" data-btn="Up" />
          <div className="vc-arm down" data-btn="Down" />
          <div className="vc-arm left" data-btn="Left" />
          <div className="vc-arm right" data-btn="Right" />
          <div className="vc-dpad-hub" />
        </div>
      </div>

      <div className="vc-face" data-btn="B" style={circleStyle(b)} aria-label="B">
        <span>B</span>
      </div>
      <div className="vc-face a" data-btn="A" style={circleStyle(a)} aria-label="A">
        <span>A</span>
      </div>

      <div className="vc-small" style={circleStyle(select)}>
        <div className="vc-small-btn" data-btn="Select" aria-label="Select" />
        <span className="vc-small-label">{t.player.select}</span>
      </div>
      <div className="vc-small" style={circleStyle(start)}>
        <div className="vc-small-btn" data-btn="Start" aria-label="Start" />
        <span className="vc-small-label">{t.player.start}</span>
      </div>
    </div>
  );
}
