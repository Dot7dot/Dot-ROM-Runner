import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { createCore } from '../../core/createCore';
import { getSharedCanvas } from '../../core/canvas';
import type { EmulatorCore } from '../../core/EmulatorCore';
import { canUnlockAudio } from '../../core/extras';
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

type Status = 'loading' | 'ready' | 'missing' | 'error' | 'crashed';

/** 串行化各局遊戲的啟動／結束，避免共用核心被並行操作（含 StrictMode 重複 effect）。 */
let chain: Promise<unknown> = Promise.resolve();

const px = (r: { x: number; y: number; w: number; h: number }) => ({ left: r.x, top: r.y, width: r.w, height: r.h });

export function PlayerScreen() {
  const { gameId = '' } = useParams();
  const navigate = useNavigate();
  const layout = usePlayerLayout();
  const canvasHostRef = useRef<HTMLDivElement>(null);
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

  // 把共用核心畫布掛進畫面
  useEffect(() => {
    const host = canvasHostRef.current;
    const canvas = getSharedCanvas();
    if (!host) return;
    Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%' });
    host.appendChild(canvas);
    return () => {
      canvas.remove();
    };
  }, []);

  // 啟動 / 結束遊戲
  useEffect(() => {
    let cancelled = false;
    let loaded = false;
    const core = createCore();
    coreRef.current = core;
    const ui = useUiStore.getState();
    ui.setMenuOpen(false);
    ui.setStateSheetOpen(false);
    ui.setResumeOverlay(false);
    setStatus('loading');
    setResumePrompt(false);

    const offs: Array<() => void> = [];
    let saveTimer: ReturnType<typeof setTimeout> | undefined;

    const start = async () => {
      if (cancelled) return;
      const game = await getGame(gameId);
      const rom = game ? await getRom(gameId) : null;
      if (cancelled) return;
      if (!game || !rom) {
        setStatus('missing');
        return;
      }
      setTitle(game.title);
      try {
        await core.init(getSharedCanvas());
      } catch (e) {
        console.error(e);
        if (!cancelled) setStatus('error');
        return;
      }
      if (cancelled) return;
      try {
        await core.loadRom(gameId, rom);
      } catch (e) {
        console.error(e);
        if (!cancelled) setStatus('error');
        return;
      }
      loaded = true;
      if (cancelled) return;
      // 卡帶存檔更新 → debounce 1 秒後寫回 IndexedDB
      offs.push(
        core.on('batterySaveUpdated', () => {
          clearTimeout(saveTimer);
          saveTimer = setTimeout(() => void core.sync(), 1000);
        }),
        core.on('crashed', () => setStatus('crashed')),
      );
      useSessionStore.getState().attach(core, gameId);
      useSessionStore.getState().applyVolume();
      setStatus('ready');
      void useLibraryStore.getState().markPlayed(gameId);
      await useSessionStore.getState().refreshStates();
      const metas = await listStateMeta(gameId);
      if (!cancelled && metas.some((m) => m.slot === AUTO_SLOT)) setResumePrompt(true);
    };

    const work = chain.then(start).catch((e) => console.error(e));
    chain = work;

    return () => {
      cancelled = true;
      bus.releaseAll();
      coreRef.current = null;
      chain = work.then(async () => {
        offs.forEach((f) => f());
        if (saveTimer) {
          clearTimeout(saveTimer);
          if (loaded) await core.sync();
        }
        const s = useSessionStore.getState();
        if (loaded && s.core === core) await s.captureAuto();
        try {
          await core.quit();
        } catch (e) {
          console.error(e);
        }
        if (useSessionStore.getState().core === core) useSessionStore.getState().detach();
      });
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
      void (async () => {
        await useSessionStore.getState().captureAuto();
        await coreRef.current?.sync();
      })();
    };
    const onPageHide = () => {
      coreRef.current?.pause();
      void (async () => {
        await useSessionStore.getState().captureAuto();
        await coreRef.current?.sync();
      })();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [status, bus, setResumeOverlay]);

  const exit = () => navigate('/');
  const side = layout.orientation === 'portrait' ? 'bottom' : 'right';

  return (
    <div
      className="player"
      data-orientation={layout.orientation}
      data-testid="player"
      onPointerDownCapture={() => {
        // iOS：AudioContext 必須在使用者手勢中 resume
        const c = coreRef.current;
        if (c && canUnlockAudio(c)) c.unlockAudio();
      }}
    >
      <div className="bezel" style={px(layout.bezel)}>
        <div
          ref={canvasHostRef}
          className="gba-canvas-host"
          style={{ position: 'absolute', left: 10, top: 10, width: layout.screen.w, height: layout.screen.h }}
        />
        {status === 'loading' && <div className="center-note">{t.player.coreLoading}</div>}
      </div>

      {layout.orientation === 'portrait' && (
        <div className="brand" style={{ top: layout.bezel.y + layout.bezel.h + 12 + (layout.l.h - 16) / 2, left: 0, right: 0 }}>
          <i style={{ background: '#ff5a5f' }} />
          <i style={{ background: '#ffd166' }} />
          <i style={{ background: '#06d6a0' }} />
          <i style={{ background: '#4cc9f0' }} />
        </div>
      )}

      {status === 'missing' || status === 'error' || status === 'crashed' ? (
        <div className="missing" data-testid="player-error">
          <p>
            {status === 'missing' ? t.player.notFound : status === 'crashed' ? t.player.crashed : t.player.romFailed}
          </p>
          {status !== 'missing' && (
            <button className="btn primary" onClick={() => window.location.reload()}>
              {t.player.reload}
            </button>
          )}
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
