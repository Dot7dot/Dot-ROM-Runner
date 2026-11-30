import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { t } from '../../i18n/zh-TW';
import type { GameRecord } from '../../services/storage/db';
import { useLibraryStore } from '../../stores/libraryStore';
import { useUiStore } from '../../stores/uiStore';
import { exportSave, importSave } from '../../services/batterySave';
import { Sheet } from '../../components/common/Sheet';
import { Toast } from '../../components/common/Toast';
import { useObjectUrl } from '../../components/common/useObjectUrl';
import './LibraryScreen.css';

function relTime(ts: number | undefined) {
  if (!ts) return t.library.neverPlayed;
  const d = new Date(ts);
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (diff === 0) return t.library.lastPlayed(`${t.states.today} ${hm}`);
  if (diff === 1) return t.library.lastPlayed(`${t.states.yesterday} ${hm}`);
  return t.library.lastPlayed(`${d.getMonth() + 1}/${d.getDate()}`);
}

function GameCard({ game, onOpen, onMore }: { game: GameRecord; onOpen: () => void; onMore: () => void }) {
  const cover = useObjectUrl(game.cover);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const longPressed = useRef(false);
  return (
    <article className="card" data-testid="game-card">
      <button
        className="card-main"
        onClick={() => {
          if (longPressed.current) {
            longPressed.current = false;
            return;
          }
          onOpen();
        }}
        onPointerDown={() => {
          longPressed.current = false;
          timer.current = setTimeout(() => {
            longPressed.current = true;
            onMore();
          }, 550);
        }}
        onPointerUp={() => clearTimeout(timer.current)}
        onPointerLeave={() => clearTimeout(timer.current)}
        onPointerCancel={() => clearTimeout(timer.current)}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={game.title}
      >
        <div className="cover">
          {cover && <img src={cover} alt="" draggable={false} />}
          <span className="cover-play" aria-hidden>▶</span>
        </div>
        <div className="card-title">{game.title}</div>
        <div className="card-sub">{relTime(game.lastPlayedAt)}</div>
      </button>
      <button className="card-more" onClick={onMore} aria-label={t.library.more}>
        ⋯
      </button>
    </article>
  );
}

function A2hsBanner() {
  const dismissed = useUiStore((s) => s.a2hsDismissed);
  const dismiss = useUiStore((s) => s.dismissA2hs);
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  if (dismissed || standalone) return null;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  return (
    <div className="a2hs" data-testid="a2hs">
      <div className="a2hs-ico" aria-hidden>⬆</div>
      <div className="a2hs-text">
        <strong>{t.a2hs.title}</strong>
        <span>{ios ? t.a2hs.bodyIos : t.a2hs.bodyOther}</span>
      </div>
      <button className="a2hs-x" onClick={dismiss}>
        {t.a2hs.dismiss}
      </button>
    </div>
  );
}

export function LibraryScreen() {
  const navigate = useNavigate();
  const { games, loaded, load, importFiles, rename, remove, importing } = useLibraryStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [actionGame, setActionGame] = useState<GameRecord | null>(null);

  useEffect(() => {
    void load();
  }, [load]);

  const pick = () => fileRef.current?.click();

  const saveFileRef = useRef<HTMLInputElement>(null);

  const doExportSave = async () => {
    const g = actionGame;
    setActionGame(null);
    if (!g) return;
    const toast = useUiStore.getState().showToast;
    try {
      const r = await exportSave(g.id, g.title);
      toast(r === 'ok' ? t.library.saveExported(g.title) : r === 'none' ? t.library.exportSaveNone : t.library.coreUnavailable);
    } catch {
      toast(t.library.coreUnavailable);
    }
  };

  const doImportSave = async (file: File) => {
    const g = saveTarget.current;
    saveTarget.current = null;
    if (!g) return;
    const toast = useUiStore.getState().showToast;
    try {
      const r = await importSave(g.id, file);
      toast(r === 'ok' ? t.library.saveImported(g.title) : t.library.coreUnavailable);
    } catch {
      toast(t.library.saveImportFailed);
    }
  };
  const saveTarget = useRef<GameRecord | null>(null);

  return (
    <div className="lib">
      <header className="lib-head">
        <div className="logo" aria-hidden>
          <i style={{ background: '#ff5a5f' }} />
          <i style={{ background: '#ffd166' }} />
          <i style={{ background: '#06d6a0' }} />
          <i style={{ background: '#4cc9f0' }} />
        </div>
        <h1>{t.app.name}</h1>
        <div className="lib-head-actions">
          <button className="pill-btn primary" onClick={pick} data-testid="import-btn" disabled={importing}>
            {t.library.importFull}
          </button>
          <button className="round-btn" onClick={() => navigate('/settings')} aria-label={t.library.settings} data-testid="settings-btn">
            ⚙
          </button>
        </div>
      </header>

      <input
        ref={fileRef}
        type="file"
        multiple
        hidden
        data-testid="file-input"
        onChange={(e) => {
          if (e.target.files?.length) void importFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <input
        ref={saveFileRef}
        type="file"
        accept=".sav"
        hidden
        data-testid="save-input"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void doImportSave(f);
          e.target.value = '';
        }}
      />

      <main className="lib-main">
        <A2hsBanner />

        {loaded && games.length === 0 && (
          <section className="empty" data-testid="empty-state">
            <div className="empty-art" aria-hidden>
              <div className="pixel-handheld">
                <div className="ph-screen" />
                <div className="ph-dpad" />
                <div className="ph-a" />
                <div className="ph-b" />
              </div>
            </div>
            <h2>{t.library.emptyTitle}</h2>
            <p>{t.library.emptyBody}</p>
            <button className="pill-btn primary big" onClick={pick}>
              {t.library.importRom}
            </button>
            <p className="note">{t.library.mockNote}</p>
          </section>
        )}

        {games.length > 0 && (
          <section className="grid" data-testid="game-grid">
            {games.map((g) => (
              <GameCard key={g.id} game={g} onOpen={() => navigate(`/play/${g.id}`)} onMore={() => setActionGame(g)} />
            ))}
          </section>
        )}
      </main>

      <Sheet open={!!actionGame} onClose={() => setActionGame(null)} side="bottom" title={actionGame?.title ?? ''}>
        <button
          className="row-btn"
          onClick={async () => {
            if (!actionGame) return;
            const name = window.prompt(t.library.renamePrompt, actionGame.title)?.trim();
            if (name) await rename(actionGame.id, name);
            setActionGame(null);
          }}
        >
          {t.library.rename}
        </button>
        <button className="row-btn" onClick={doExportSave}>
          {t.library.exportSave}
        </button>
        <button
          className="row-btn"
          onClick={() => {
            saveTarget.current = actionGame;
            setActionGame(null);
            saveFileRef.current?.click();
          }}
        >
          {t.library.importSave}
        </button>
        <button
          className="row-btn danger"
          data-testid="remove-game"
          onClick={async () => {
            if (!actionGame) return;
            if (window.confirm(t.library.removeConfirm(actionGame.title))) {
              await remove(actionGame.id);
            }
            setActionGame(null);
          }}
        >
          {t.library.remove}
        </button>
      </Sheet>
      <Toast style={{ bottom: 'calc(var(--sab) + 32px)' }} />
    </div>
  );
}
