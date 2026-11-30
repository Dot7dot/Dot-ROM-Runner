// 真實核心 E2E：需要一個 GBA ROM（例如 jsmolka/gba-tests 的 arm.gba，MIT）。
// 用法：npm run build && TEST_ROM=/path/to/test.gba node tests/e2e/real-core.mjs
// 未設定 TEST_ROM 時略過。ROM 不可放進 repo。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from '@playwright/test';

const romPath = process.env.TEST_ROM;
if (!romPath || !existsSync(romPath)) {
  console.log('TEST_ROM 未設定或檔案不存在，略過真實核心 E2E。');
  process.exit(0);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'docs/screenshots');
mkdirSync(out, { recursive: true });
const PORT = 4174;
const URL_ = `http://localhost:${PORT}`;

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'pipe' });
process.on('exit', () => server.kill('SIGTERM'));
for (let i = 0; ; i++) {
  try {
    if ((await fetch(URL_)).ok) break;
  } catch { /* retry */ }
  if (i > 80) throw new Error('preview server did not start');
  await new Promise((r) => setTimeout(r, 250));
}

const launchOpts = { args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
for (const p of [process.env.CHROMIUM_PATH, '/opt/pw-browsers/chromium']) {
  if (p && existsSync(p) && !existsSync(path.join(p, 'chrome-linux64'))) {
    launchOpts.executablePath = p;
    break;
  }
}
const browser = await chromium.launch(launchOpts);
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-TW',
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

/** 計算畫布截圖的不同顏色數（判斷是否空白） */
async function distinctColors() {
  const buf = await page.locator('.gba-canvas').screenshot();
  return page.evaluate(async (b64) => {
    const blob = await (await fetch('data:image/png;base64,' + b64)).blob();
    const bmp = await createImageBitmap(blob);
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const x = c.getContext('2d');
    x.drawImage(bmp, 0, 0);
    const d = x.getImageData(0, 0, bmp.width, bmp.height).data;
    const set = new Set();
    for (let i = 0; i < d.length; i += 4) set.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return set.size;
  }, buf.toString('base64'));
}
const core = (fn, ...args) => page.evaluate(fn, ...args);

try {
  await page.goto(URL_ + '/');
  assert.equal(await page.evaluate(() => self.crossOriginIsolated), true, 'crossOriginIsolated');
  console.log('crossOriginIsolated = true');

  await page.getByTestId('file-input').setInputFiles({
    name: 'test.gba',
    mimeType: 'application/octet-stream',
    buffer: readFileSync(romPath),
  });
  await page.getByTestId('game-card').first().waitFor();
  await page.getByTestId('game-card').first().locator('.card-main').click();
  await page.waitForURL(/\/play\//);
  await page.locator('.center-note').waitFor({ state: 'detached', timeout: 60000 });
  console.log('core initialized + ROM loaded');
  await page.waitForTimeout(2500);

  const colors = await distinctColors();
  console.log('distinct colors on canvas:', colors);
  assert.ok(colors > 2, 'canvas is not blank');

  // 速度 3×
  await page.getByTestId('menu-button').click();
  await page.getByTestId('speed-3').click();
  const ff = await core(() => globalThis.__dotCore.M.getFastForwardMultiplier());
  assert.equal(ff, 3, 'fast forward multiplier = 3');
  assert.equal(await core(() => globalThis.__dotCore.getSpeed()), 3);
  await page.getByTestId('speed-1').click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  // 存讀檔（slot 1）與檔名
  const st = await core(async () => {
    const c = globalThis.__dotCore;
    c.pause();
    const saved = await c.saveState(1);
    const has = c.hasState(1);
    const dir = c.M.filePaths().saveStatePath;
    const files = c.M.FS.readdir(dir).filter((n) => n[0] !== '.');
    const loaded = await c.loadState(1);
    const auto = await c.captureAutoState();
    const thumb = await c.captureFrame();
    await c.deleteState(1);
    const hasAfter = c.hasState(1);
    c.resume();
    return { saved, has, files, loaded, auto, thumbSize: thumb.size, hasAfter, savePath: c.M.filePaths().savePath, saves: c.M.FS.readdir(c.M.filePaths().savePath), autosave: c.M.FS.readdir(c.M.filePaths().autosave) };
  });
  console.log('state check:', JSON.stringify(st));
  assert.ok(st.saved && st.has && st.loaded && !st.hasAfter);
  assert.ok(st.thumbSize > 100, 'thumbnail captured');

  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, '11-real-core-portrait.png') });

  // 返回遊戲庫：ROM 應從 FS 移除；再次進入仍可運作
  await page.getByTestId('menu-button').click();
  await page.getByTestId('exit-game').click();
  await page.getByTestId('game-grid').waitFor();
  await page.waitForTimeout(500);
  const roms = await core(() => globalThis.__dotCore.M.listRoms().filter((n) => n[0] !== '.'));
  console.log('roms left in FS after quit:', roms);
  assert.equal(roms.length, 0, 'temp ROM unlinked');

  await page.getByTestId('game-card').first().locator('.card-main').click();
  await page.waitForURL(/\/play\//);
  await page.locator('.center-note').waitFor({ state: 'detached', timeout: 60000 });
  await page.waitForTimeout(1500);
  assert.ok((await distinctColors()) > 2, 'second session renders');
  console.log('re-entry OK');

  // 匯入 .sav → 重新載入頁面（驗證 IndexedDB 持久化）→ 匯出，內容應一致
  const savBytes = Buffer.alloc(32768, 0xff);
  savBytes.write('DOT-SAVE-TEST', 0, 'ascii');
  await page.goto(URL_ + '/'); // 遊戲中直接離開頁面（pagehide 流程）
  await page.getByTestId('game-card').first().waitFor();
  await page.locator('.card-more').first().click();
  await page.getByText('匯入存檔').click();
  // hidden input 由 click() 觸發 → 直接設定檔案
  await page.getByTestId('save-input').setInputFiles({ name: 'x.sav', mimeType: 'application/octet-stream', buffer: savBytes });
  await page.locator('.toast').filter({ hasText: '已匯入' }).waitFor();
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByTestId('game-card').first().waitFor();
  await page.locator('.card-more').first().click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByText('匯出存檔').click()]);
  const got = readFileSync(await dl.path());
  assert.ok(got.equals(savBytes), 'exported .sav equals imported (persisted across reload)');
  console.log('save import/export OK, file:', dl.suggestedFilename());

  const fatal = errors.filter((e) => !/favicon|manifest/i.test(e));
  console.log('page errors:', fatal);
  console.log('REAL CORE E2E PASSED');
} catch (e) {
  await page.screenshot({ path: '/tmp/real-core-fail.png' }).catch(() => {});
  console.error('page errors:', errors);
  throw e;
} finally {
  await browser.close();
  server.kill('SIGTERM');
}
