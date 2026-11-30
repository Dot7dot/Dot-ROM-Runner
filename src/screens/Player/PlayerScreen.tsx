import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { createCore } from '../../core/createCore';
import type { EmulatorCore } from '../../core/EmulatorCore';
import { t } from '../../i18n/zh-TW';
import { VirtualController } from '../../components/VirtualController/VirtualController';
import { Toast } from '../../components/common/Toast';
import { FpsCounter, PauseOverlay, SpeedBadge } from '../../components/common/HUD';
import { MenuSheet } from '../../components/sheets/MenuSheet';
import { SaveStateSheet } from '../../components/sheets/SaveStateSheet';
import { InputBus } from '../../services/input/InputBus';
import { attachKeyboard } from '../../services/input/keyboard';
import { attachGamepad } from '../../services/input/gamepad';
import { getGame, getRom } from '../../services/library';
import { AUTO_SLOT } from '../../services/saveStates';
import { listStateMeta } from '../../services/saveStates';
import { useLibraryStore } from '../../stores/libraryStore';
import { useSessionStore } from '../../stores/sessionStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useUiStore } from '../../stores/uiStore';
import { usePlayerLayout } from './usePlayerLayout';
import './PlayerScreen.css';

type Status = 'loading' | 'ready' | 'missing';

const px = (r: { x: number; y: number; w: number; h: number }) => ({ left: r.x, top: r.y, width: r.w, height: r.h });

export function PlayerScreen() {
  const { gameId = '' } = useParams();
  const navigate = useNavigate();
  const layout = usePlayerLayout();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const coreRef = useRef<EmulatorCore | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [title, setTitle] = useState('');
  const [resumePrompt, setResumePrompt] = useState(false);

  const bus = useMemo(
    () =>
      new InputBus({
        press: (b) => coreRef.current?.press(b),
        release: (b) => coreRef.current?.release(b),
      }),
    [],
  );

  const menuOpen = useUiStore((s) => s.menuOpen);
  const stateSheetOpen = useUiStore((s) => s.stateSheetOpen);
  const resumeOverlay = useUiStore((s) => s.resumeOverlay);
  const setMenuOpen = useUiStore((s) => s.setMenuOpen);
  const setResumeOverlay = useUiStore((s) => s.setResumeOverlay);
  const volume = useSettingsStore((s) => s.volume);
  const muteFast = useSettingsStore((s) => s.muteOnFastForward);

  // 啟動 / 結束遊戲
  useEffect(() => {
    let cancelled = false;
    const core = createCore();
    coreRef.current = core;
    const ui = useUiStore.getState();
    ui.setMenuOpen(false);
    ui.setStateSheetOpen(false);
    ui.setResumeOverlay(false);

    (async () => {
      const game = await getGame(gameId);
      const rom = game ? await getRom(gameId) : null;
      if (cancelled) return;
      if (!game || !rom || !canvasRef.current) {
        setStatus('missing');
        return;
      }
      setTitle(game.title);
      await core.init(canvasRef.current);
      await core.loadRom(gameId, rom);
      if (cancelled) return;
      useSessionStore.getState().attach(core, gameId);
      useSessionStore.getState().applyVolume();
      setStatus('ready');
      void useLibraryStore.getState().markPlayed(gameId);
      await useSessionStore.getState().refreshStates();
      const metas = await listStateMeta(gameId);
      if (!cancelled && metas.some((m) => m.slot === AUTO_SLOT)) setResumePrompt(true);
    })();

    return () => {
      cancelled = true;
      bus.releaseAll();
      const s = useSessionStore.getState();
      void (async () => {
        if (s.core === core) {
          await s.captureAuto();
        }
        await core.quit();
        if (useSessionStore.getState().core === core) useSessionStore.getState().detach();
      })();
      coreRef.current = null;
    };
  }, [gameId, bus]);

  // 輸入來源：鍵盤、手把
  useEffect(() => {
    if (status !== 'ready') return;
    const offKb = attachKeyboard(bus, (d) => useSessionStore.getState().holdTurbo(d));
    const offPad = attachGamepad(bus);
    return () => {
      offKb();
      offPad();
    };
  }, [status, bus]);

  // 音量
  useEffect(() => {
    useSessionStore.getState().applyVolume();
  }, [volume, muteFast]);

  // 暫停邏輯：選單 / 存檔管理 / 回到前景覆蓋層 / 續玩詢問
  const shouldPause = menuOpen || stateSheetOpen || resumeOverlay || resumePrompt;
  useEffect(() => {
    const core = coreRef.current;
    if (status !== 'ready' || !core) return;
    if (shouldPause) {
      bus.releaseAll();
      core.pause();
    } else core.resume();
  }, [shouldPause, status, bus]);

  // 生命週期：切背景 → 暫停 + 自動存檔；回來顯示「點擊繼續」
  useEffect(() => {
    if (status !== 'ready') return;
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return;
      bus.releaseAll();
      coreRef.current?.pause();
      setResumeOverlay(true);
      void useSessionStore.getState().captureAuto();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [status, bus, setResumeOverlay]);

  const exit = () => navigate('/');
  const side = layout.orientation === 'portrait' ? 'bottom' : 'right';

  return (
    <div className="player" data-orientation={layout.orientation} data-testid="player">
      <div className="bezel" style={px(layout.bezel)}>
        <canvas ref={canvasRef} className="gba-canvas" style={{ left: 10, top: 10, width: layout.screen.w, height: layout.screen.h }} />
        {status === 'loading' && <div className="center-note">{t.player.loading}</div>}
      </div>

      {layout.orientation === 'portrait' && (
        <div className="brand" style={{ top: layout.bezel.y + layout.bezel.h + 12 + (layout.l.h - 16) / 2, left: 0, right: 0 }}>
          <i style={{ background: '#ff5a5f' }} />
          <i style={{ background: '#ffd166' }} />
          <i style={{ background: '#06d6a0' }} />
          <i style={{ background: '#4cc9f0' }} />
        </div>
      )}

      {status === 'missing' ? (
        <div className="missing">
          <p>{t.player.notFound}</p>
          <button className="btn primary" onClick={exit}>
            {t.player.backToLibrary}
          </button>
        </div>
      ) : (
        <>
          <VirtualController layout={layout} bus={bus} />
          <div className="hud" style={px(layout.screen)}>
            <SpeedBadge />
            <FpsCounter />
          </div>
          <button
            className="menu-pill"
            style={px(layout.menu)}
            onClick={() => setMenuOpen(true)}
            aria-label={t.player.menuAria}
            data-testid="menu-button"
          >
            {t.player.menu}
          </button>
        </>
      )}

      <Toast style={menuOpen || stateSheetOpen ? { bottom: 'auto', top: 'calc(var(--sat) + 12px)' } : undefined} />

      {resumeOverlay && <PauseOverlay onResume={() => setResumeOverlay(false)} />}

      {resumePrompt && (
        <div className="dialog-scrim">
          <div className="dialog" role="dialog" aria-modal="true" data-testid="resume-dialog">
            <h3>{t.states.resumeTitle}</h3>
            <div className="dialog-row">
              <button
                className="btn primary"
                onClick={async () => {
                  await useSessionStore.getState().loadSlot(AUTO_SLOT);
                  setResumePrompt(false);
                }}
              >
                {t.states.load}
              </button>
              <button className="btn" data-testid="resume-fresh" onClick={() => setResumePrompt(false)}>
                {t.menu.restart}
              </button>
            </div>
          </div>
        </div>
      )}

      <MenuSheet
        side={side}
        title={title}
        onRestart={() => coreRef.current?.reset()}
        onSettings={() => navigate('/settings')}
        onExit={exit}
      />
      <SaveStateSheet side={side} onBackToMenu={() => setMenuOpen(true)} />
    </div>
  );
}
