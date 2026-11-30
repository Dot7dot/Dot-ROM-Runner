// E2E 流程 + 截圖：遊戲庫 → 匯入 → 遊玩 → 按鍵 → MENU → 3× → 快速存檔 → 存檔管理 → 讀檔 → 返回
// 用法：npm run build && node tests/e2e/screenshots.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'docs/screenshots');
mkdirSync(out, { recursive: true });
const PORT = 4173;
const URL_ = `http://localhost:${PORT}`;

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'pipe' });
const stop = () => server.kill('SIGTERM');
process.on('exit', stop);

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(URL_);
      if (r.ok) return;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('preview server did not start');
}

function fakeRom(title, code) {
  const rom = Buffer.alloc(0x2000);
  rom.write(title, 0xa0, 'ascii');
  rom.write(code, 0xac, 'ascii');
  rom[0xb2] = 0x96;
  rom.write(title + code, 0x400, 'ascii'); // 讓每個檔案的 SHA-1 不同
  return rom;
}

const launchOpts = { args: ['--no-sandbox'] };
// 優先使用環境預裝的 Chromium；沒有就走 Playwright 預設（需先 npx playwright install）
for (const p of [process.env.CHROMIUM_PATH, '/opt/pw-browsers/chromium']) {
  if (p && existsSync(p) && !existsSync(path.join(p, 'chrome-linux64'))) {
    launchOpts.executablePath = p;
    break;
  }
}

await waitForServer();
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
const cdp = await ctx.newCDPSession(page);
const shot = (name) => page.screenshot({ path: path.join(out, name) });

// ---- 多點觸控輔助（CDP） ----
const touches = new Map();
const sendTouch = async (type) =>
  cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: [...touches.entries()].map(([id, p]) => ({ x: p.x, y: p.y, id })),
  });
const center = async (sel) => {
  const b = await page.locator(sel).first().boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const touchDown = async (id, pt) => { touches.set(id, pt); await sendTouch(touches.size === 1 ? 'touchStart' : 'touchStart'); };
const touchMove = async (id, pt) => { touches.set(id, pt); await sendTouch('touchMove'); };
const touchUp = async (id) => { touches.delete(id); await sendTouch('touchEnd'); };
const isPressed = (btn) => page.evaluate((b) => !!document.querySelector(`[data-btn="${b}"][data-pressed]`), btn);

try {
  // 1. 空的遊戲庫
  await page.goto(URL_ + '/?core=mock');
  await page.getByTestId('empty-state').waitFor();
  await page.waitForTimeout(300);
  await shot('01-library-empty.png');

  // 2. 匯入
  await page.getByTestId('file-input').setInputFiles([
    { name: 'Dot Runner.gba', mimeType: 'application/octet-stream', buffer: fakeRom('DOT RUNNER', 'DRNE') },
    { name: 'Pixel Quest.gba', mimeType: 'application/octet-stream', buffer: fakeRom('PIXEL QUEST', 'PXQE') },
    { name: 'Tiny Racer.gba', mimeType: 'application/octet-stream', buffer: fakeRom('TINY RACER', 'TRCE') },
  ]);
  await page.getByTestId('game-card').first().waitFor();
  assert.equal(await page.getByTestId('game-card').count(), 3);
  await page.waitForTimeout(2200);
  await shot('02-library-games.png');

  // 3. 開始遊戲（直式）
  await page.getByTestId('game-card').first().locator('.card-main').click();
  await page.waitForURL(/\/play\//);
  await page.locator('.gba-canvas').waitFor();
  await page.waitForTimeout(600);
  await shot('03-player-portrait.png');

  // 4. 多點觸控：同時按 A 與 右
  const A = await center('[data-btn="A"]');
  const B = await center('[data-btn="B"]');
  const right = await page.locator('[data-btn="Right"]').first().boundingBox();
  await touchDown(1, A);
  await touchDown(2, { x: right.x + right.width / 2, y: right.y + right.height / 2 });
  assert.ok(await isPressed('A'), 'A pressed');
  assert.ok(await isPressed('Right'), 'Right pressed (multi-touch)');
  await page.waitForTimeout(250);
  await shot('03b-player-portrait-pressed.png');
  await touchUp(1);
  await touchUp(2);
  assert.ok(!(await isPressed('A')) && !(await isPressed('Right')), 'released');

  // 手指滑動換鍵：A → B
  await touchDown(3, A);
  assert.ok((await isPressed('A')) && !(await isPressed('B')));
  await touchMove(3, { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 });
  assert.ok((await isPressed('A')) && (await isPressed('B')), 'A+B zone');
  await touchMove(3, B);
  assert.ok(!(await isPressed('A')) && (await isPressed('B')), 'slid to B');
  await touchUp(3);

  // 鍵盤
  await page.keyboard.down('KeyX');
  assert.ok(await isPressed('A'), 'keyboard X -> A');
  await page.keyboard.up('KeyX');
  assert.ok(!(await isPressed('A')));

  // 5. 橫式
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(500);
  await shot('04-player-landscape.png');
  const dp = await page.locator('[data-btn="Left"]').first().boundingBox();
  const cv = await page.locator('.gba-canvas').boundingBox();
  assert.ok(dp.x + dp.width <= cv.x + 1, 'landscape: controller does not overlap screen');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);

  // 6. MENU
  await page.getByTestId('menu-button').click();
  await page.getByTestId('speed-3').waitFor();
  await page.waitForTimeout(400);
  await shot('05-menu-sheet.png');
  await page.getByTestId('speed-3').click();
  await page.keyboard.press('Escape');
  await page.getByTestId('speed-badge').waitFor();
  assert.match(await page.getByTestId('speed-badge').innerText(), /3×/);
  await page.waitForTimeout(400);
  await shot('06-hud-speed.png');
  // HUD 點擊 → 回到 1×
  await page.getByTestId('speed-badge').click();
  assert.equal(await page.getByTestId('speed-badge').count(), 0);
  await page.getByTestId('menu-button').click();
  await page.getByTestId('speed-3').click(); // 放著 3× 再截圖
  await page.waitForTimeout(150);

  // 7. 快速存檔
  await page.getByTestId('quick-save').click();
  await page.waitForTimeout(250);
  assert.match(await page.locator('.toast').innerText(), /已存到快速存檔/);
  await page.waitForTimeout(500);

  // 一般槽位：先存槽位 2
  await page.getByTestId('menu-button').click();
  await page.getByTestId('open-states').click();
  await page.getByTestId('slot-grid').waitFor();
  await page.getByTestId('slot-2').click();
  await page.waitForTimeout(500);
  assert.ok(await page.getByTestId('slot-2').evaluate((el) => el.hasAttribute('data-filled')), 'slot 2 filled');
  await page.getByTestId('slot-0').click(); // 選取已有內容的槽 → 動作列
  await page.getByTestId('slot-actions').waitFor();
  await page.waitForTimeout(300);
  await shot('07-save-states.png');
  await page.getByTestId('slot-load').click();
  await page.waitForTimeout(300);
  assert.match(await page.locator('.toast').innerText(), /已讀取快速存檔/);

  // 8. 橫式選單 / 存檔管理
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(400);
  await page.getByTestId('menu-button').click();
  await page.waitForTimeout(400);
  await shot('08-menu-landscape.png');
  await page.getByTestId('open-states').click();
  await page.waitForTimeout(400);
  await shot('09-save-states-landscape.png');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);

  // 9. 返回遊戲庫
  await page.getByTestId('menu-button').click();
  await page.getByTestId('exit-game').click();
  await page.getByTestId('game-grid').waitFor();
  assert.ok(new URL(page.url()).pathname === '/');

  // 設定頁
  await page.getByTestId('settings-btn').click();
  await page.waitForTimeout(300);
  await shot('10-settings.png');

  assert.deepEqual(errors, [], 'no console/page errors: ' + errors.join('\n'));
  console.log('E2E flow OK; screenshots in docs/screenshots/');
} catch (e) {
  await shot('_failure.png').catch(() => {});
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
  stop();
}
