import { t } from '../../i18n/zh-TW';
import type { SpeedMultiplier } from '../../core/EmulatorCore';
import { QUICK_SLOT } from '../../services/saveStates';
import { useSessionStore } from '../../stores/sessionStore';
import { useUiStore } from '../../stores/uiStore';
import { Sheet } from '../common/Sheet';
import './sheets.css';

const SPEEDS: SpeedMultiplier[] = [1, 2, 3, 4, 5];

interface Props {
  side: 'bottom' | 'right';
  title: string;
  onRestart: () => void;
  onSettings: () => void;
  onExit: () => void;
}

export function MenuSheet({ side, title, onRestart, onSettings, onExit }: Props) {
  const open = useUiStore((s) => s.menuOpen);
  const setMenuOpen = useUiStore((s) => s.setMenuOpen);
  const setStateSheetOpen = useUiStore((s) => s.setStateSheetOpen);
  const speed = useSessionStore((s) => s.speed);
  const setSpeed = useSessionStore((s) => s.setSpeed);
  const saveSlot = useSessionStore((s) => s.saveSlot);
  const loadSlot = useSessionStore((s) => s.loadSlot);

  const close = () => setMenuOpen(false);

  return (
    <Sheet open={open} onClose={close} side={side} title={title}>
      <section className="msec">
        <h3>{t.menu.speed}</h3>
        <div className="seg" role="radiogroup" aria-label={t.menu.speed}>
          {SPEEDS.map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={speed === m}
              data-active={speed === m || undefined}
              data-testid={`speed-${m}`}
              onClick={() => setSpeed(m)}
            >
              {m}×
            </button>
          ))}
        </div>
      </section>

      <section className="msec">
        <h3>{t.menu.states}</h3>
        <div className="pair">
          <button
            className="big-btn"
            data-testid="quick-save"
            onClick={async () => {
              if (await saveSlot(QUICK_SLOT)) close();
            }}
          >
            <span className="ico" aria-hidden>⤓</span>
            {t.menu.quickSave}
          </button>
          <button
            className="big-btn"
            data-testid="quick-load"
            onClick={async () => {
              await loadSlot(QUICK_SLOT);
              close();
            }}
          >
            <span className="ico" aria-hidden>⤒</span>
            {t.menu.quickLoad}
          </button>
        </div>
        <button
          className="row-btn"
          data-testid="open-states"
          onClick={() => {
            setMenuOpen(false);
            setStateSheetOpen(true);
          }}
        >
          {t.menu.manage}
          <span aria-hidden>›</span>
        </button>
      </section>

      <section className="msec">
        <h3>{t.menu.other}</h3>
        <button
          className="row-btn"
          onClick={() => {
            onRestart();
            close();
          }}
        >
          {t.menu.restart}
        </button>
        <button className="row-btn" onClick={onSettings}>
          {t.menu.settings}
          <span aria-hidden>›</span>
        </button>
        <button className="row-btn danger" data-testid="exit-game" onClick={onExit}>
          {t.menu.exit}
        </button>
      </section>
    </Sheet>
  );
}
