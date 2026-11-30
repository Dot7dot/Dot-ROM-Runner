import { useEffect, type ReactNode } from 'react';
import { t } from '../../i18n/zh-TW';
import './common.css';

interface Props {
  open: boolean;
  onClose: () => void;
  side: 'bottom' | 'right';
  title: ReactNode;
  onBack?: () => void;
  size?: 'normal' | 'tall';
  children: ReactNode;
}

/** 底部（直式）/ 右側（橫式）滑出面板，Esc 或點遮罩關閉。 */
export function Sheet({ open, onClose, side, title, onBack, size = 'normal', children }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="sheet-root" data-side={side}>
      <div className="sheet-scrim" onClick={onClose} />
      <div className="sheet" data-size={size} role="dialog" aria-modal="true">
        {side === 'bottom' && <div className="sheet-grab" aria-hidden />}
        <header className="sheet-head">
          {onBack && (
            <button className="icon-btn" onClick={onBack} aria-label={t.common.back}>
              ‹
            </button>
          )}
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t.common.close}>
            ✕
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
