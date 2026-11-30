import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n/zh-TW';
import { useSessionStore } from '../../stores/sessionStore';
import { useSettingsStore } from '../../stores/settingsStore';
import './common.css';

/** 右上角加速標示：1× 時隱藏；點擊在 1× 與上次倍率間切換。 */
export function SpeedBadge() {
  const speed = useSessionStore((s) => s.speed);
  const toggle = useSessionStore((s) => s.toggleSpeed);
  if (speed === 1) return null;
  return (
    <button
      className="speed-badge"
      data-testid="speed-badge"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={toggle}
      aria-label={t.player.speedBadgeAria(speed)}
    >
      <span aria-hidden>▶▶</span> {speed}×
    </button>
  );
}

export function FpsCounter() {
  const show = useSettingsStore((s) => s.showFps);
  const core = useSessionStore((s) => s.core);
  const [fps, setFps] = useState(0);
  const count = useRef(0);
  useEffect(() => {
    if (!show || !core) return;
    const off = core.on('frame', () => count.current++);
    const id = setInterval(() => {
      setFps(count.current);
      count.current = 0;
    }, 1000);
    return () => {
      off();
      clearInterval(id);
    };
  }, [show, core]);
  if (!show) return null;
  return <div className="fps">{fps} FPS</div>;
}

export function PauseOverlay({ onResume }: { onResume: () => void }) {
  return (
    <button className="pause-overlay" onClick={onResume} data-testid="pause-overlay">
      <span className="pause-icon" aria-hidden>
        <i />
        <i />
      </span>
      <strong>{t.player.paused}</strong>
      <span>{t.player.tapToResume}</span>
    </button>
  );
}
