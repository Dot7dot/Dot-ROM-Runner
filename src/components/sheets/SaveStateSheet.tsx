import { useEffect, useMemo, useState } from 'react';
import { t } from '../../i18n/zh-TW';
import { AUTO_SLOT, QUICK_SLOT, SLOTS, formatStateTime } from '../../services/saveStates';
import { slotName, useSessionStore } from '../../stores/sessionStore';
import { useUiStore } from '../../stores/uiStore';
import type { StateMetaRecord } from '../../services/storage/db';
import { Sheet } from '../common/Sheet';
import './sheets.css';

const ALL_SLOTS = [AUTO_SLOT, QUICK_SLOT, ...SLOTS];

function Thumb({ blob }: { blob: Blob }) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <img src={url} alt="" draggable={false} />;
}

export function SaveStateSheet({ side, onBackToMenu }: { side: 'bottom' | 'right'; onBackToMenu: () => void }) {
  const open = useUiStore((s) => s.stateSheetOpen);
  const setOpen = useUiStore((s) => s.setStateSheetOpen);
  const states = useSessionStore((s) => s.states);
  const refresh = useSessionStore((s) => s.refreshStates);
  const saveSlot = useSessionStore((s) => s.saveSlot);
  const loadSlot = useSessionStore((s) => s.loadSlot);
  const deleteSlot = useSessionStore((s) => s.deleteSlot);
  const [selected, setSelected] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setSelected(null);
      void refresh();
    }
  }, [open, refresh]);

  const labels = { today: t.states.today, yesterday: t.states.yesterday };

  const onCell = async (slot: number, meta?: StateMetaRecord) => {
    if (meta) setSelected(slot === selected ? null : slot);
    else if (slot !== AUTO_SLOT) await saveSlot(slot);
  };

  const selMeta = selected !== null ? states[selected] : undefined;

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      side={side}
      size="tall"
      title={t.states.title}
      onBack={() => {
        setOpen(false);
        onBackToMenu();
      }}
    >
      <div className="slot-grid" data-testid="slot-grid">
        {ALL_SLOTS.map((slot) => {
          const meta = states[slot];
          return (
            <button
              key={slot}
              className="slot"
              data-testid={`slot-${slot}`}
              data-filled={meta ? '' : undefined}
              data-selected={selected === slot || undefined}
              onClick={() => onCell(slot, meta)}
              disabled={!meta && slot === AUTO_SLOT}
            >
              <div className="slot-thumb">
                {meta ? <Thumb blob={meta.thumbnail} /> : <span>{t.states.empty}</span>}
              </div>
              <div className="slot-name">{slotName(slot)}</div>
              <div className="slot-time">{meta ? formatStateTime(meta.createdAt, labels) : '—'}</div>
            </button>
          );
        })}
      </div>

      {selected !== null && selMeta && (
        <div className="slot-actions" data-testid="slot-actions">
          <div className="slot-actions-title">{slotName(selected)}</div>
          <div className="slot-actions-row">
            <button
              className="btn primary"
              data-testid="slot-load"
              onClick={async () => {
                const ok = await loadSlot(selected);
                if (ok) setOpen(false);
              }}
            >
              {t.states.load}
            </button>
            {selected !== AUTO_SLOT && (
              <>
                <button
                  className="btn"
                  data-testid="slot-overwrite"
                  onClick={async () => {
                    await saveSlot(selected);
                    setSelected(null);
                  }}
                >
                  {t.states.overwrite}
                </button>
                <button
                  className="btn danger"
                  data-testid="slot-delete"
                  onClick={async () => {
                    await deleteSlot(selected);
                    setSelected(null);
                  }}
                >
                  {t.states.delete}
                </button>
              </>
            )}
          </div>
          {selected === AUTO_SLOT && <div className="hint">{t.states.autoReadOnly}</div>}
        </div>
      )}
    </Sheet>
  );
}
