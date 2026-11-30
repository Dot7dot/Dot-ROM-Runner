import { useEffect, useMemo, useState } from 'react';
import { computeLayout, type Insets, type PlayerLayout } from '../../components/VirtualController/layout';
import { SIZE_FACTOR, useSettingsStore } from '../../stores/settingsStore';

function readInsets(): Insets {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const insets = {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
  probe.remove();
  return insets;
}

function readViewport() {
  return { width: window.innerWidth, height: window.innerHeight, insets: readInsets() };
}

/** 依視窗尺寸（含旋轉）與安全區即時計算直式 / 橫式配置。 */
export function usePlayerLayout(): PlayerLayout {
  const [vp, setVp] = useState(readViewport);
  const size = useSettingsStore((s) => s.size);

  useEffect(() => {
    const update = () => setVp(readViewport());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  return useMemo(
    () => computeLayout({ width: vp.width, height: vp.height, insets: vp.insets, sizeFactor: SIZE_FACTOR[size] }),
    [vp, size],
  );
}
