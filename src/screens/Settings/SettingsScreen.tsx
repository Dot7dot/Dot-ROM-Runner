import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { t } from '../../i18n/zh-TW';
import { useSettingsStore, type ControlSize } from '../../stores/settingsStore';
import './SettingsScreen.css';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="srow">
      <span className="slabel">{label}</span>
      <div className="sctl">{children}</div>
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)}>
      <i />
    </button>
  );
}

function Segmented<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="sseg">
      {options.map((o) => (
        <button key={String(o.value)} data-active={o.value === value || undefined} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function formatBytes(n: number) {
  if (n > 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.round(n / 1024)} KB`;
}

export function SettingsScreen() {
  const navigate = useNavigate();
  const s = useSettingsStore();
  const [used, setUsed] = useState<number | null>(null);

  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => setUsed(e.usage ?? null)).catch(() => {});
  }, []);

  return (
    <div className="settings">
      <header className="set-head">
        <button className="round-btn" onClick={() => navigate(-1)} aria-label={t.common.back}>
          ‹
        </button>
        <h1>{t.settings.title}</h1>
      </header>
      <main className="set-main">
        <h2>{t.settings.control}</h2>
        <div className="group">
          <Row label={t.settings.opacity}>
            <input
              type="range"
              min={0.3}
              max={1}
              step={0.05}
              value={s.opacity}
              onChange={(e) => s.set('opacity', Number(e.target.value))}
              aria-label={t.settings.opacity}
            />
            <span className="val">{Math.round(s.opacity * 100)}%</span>
          </Row>
          <Row label={t.settings.size}>
            <Segmented<ControlSize>
              value={s.size}
              onChange={(v) => s.set('size', v)}
              options={[
                { value: 'S', label: t.settings.sizeS },
                { value: 'M', label: t.settings.sizeM },
                { value: 'L', label: t.settings.sizeL },
              ]}
            />
          </Row>
          <Row label={t.settings.haptics}>
            <Switch checked={s.haptics} onChange={(v) => s.set('haptics', v)} label={t.settings.haptics} />
          </Row>
        </div>

        <h2>{t.settings.audio}</h2>
        <div className="group">
          <Row label={t.settings.volume}>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.volume}
              onChange={(e) => s.set('volume', Number(e.target.value))}
              aria-label={t.settings.volume}
            />
            <span className="val">{Math.round(s.volume * 100)}%</span>
          </Row>
          <Row label={t.settings.muteFast}>
            <Switch checked={s.muteOnFastForward} onChange={(v) => s.set('muteOnFastForward', v)} label={t.settings.muteFast} />
          </Row>
        </div>

        <h2>{t.settings.game}</h2>
        <div className="group">
          <Row label={t.settings.autoSaveInterval}>
            <Segmented<15 | 30 | 60>
              value={s.autoSaveInterval}
              onChange={(v) => s.set('autoSaveInterval', v)}
              options={[15, 30, 60].map((n) => ({ value: n as 15 | 30 | 60, label: t.settings.seconds(n) }))}
            />
          </Row>
          <Row label={t.settings.showFps}>
            <Switch checked={s.showFps} onChange={(v) => s.set('showFps', v)} label={t.settings.showFps} />
          </Row>
        </div>

        <h2>{t.settings.data}</h2>
        <div className="group">
          <Row label={t.settings.exportBackup}>
            <span className="val dim">{t.settings.comingSoon}</span>
          </Row>
          <Row label={t.settings.importBackup}>
            <span className="val dim">{t.settings.comingSoon}</span>
          </Row>
          <Row label={t.settings.storageUsed}>
            <span className="val">{used === null ? '—' : formatBytes(used)}</span>
          </Row>
        </div>

        <h2>{t.settings.about}</h2>
        <div className="group">
          <Row label={t.settings.version}>
            <span className="val">0.1.0 (Phase 1)</span>
          </Row>
          <Row label={t.settings.license}>
            <a className="link" href="https://github.com/mgba-emu/mgba" target="_blank" rel="noreferrer">
              {t.settings.mgbaSource}
            </a>
          </Row>
          <Row label={t.settings.mgbaWasmSource}>
            <a className="link" href="https://github.com/thenick775/mgba" target="_blank" rel="noreferrer">
              {t.settings.source}
            </a>
          </Row>
        </div>
        <p className="disclaimer">{t.settings.mgbaCredit}</p>
        <p className="disclaimer">{t.settings.disclaimer}</p>
      </main>
    </div>
  );
}
