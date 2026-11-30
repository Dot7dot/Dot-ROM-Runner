# Dot ROM Runner — 系統架構設計書

> 版本：v1.0（2026-11-30）
> 目的：讓後續的實作 Agent 能依此文件分工開發，不需要再做架構層級的決策。
> 讀者：實作 Agent、Reviewer。

---

## 1. 產品目標

一個**在手機上遊玩 GBA 遊戲**的模擬器 App，使用者自行匯入合法持有的 ROM。

| 優先級 | 功能 | 參考 |
|---|---|---|
| P0 | 匯入 ROM（`.gba` / `.zip`），建立遊戲庫 | Delta 遊戲庫 |
| P0 | 遊玩：畫面 + 觸控虛擬手把（直式 / 橫式，依手繪設計圖） | Delta 控制器皮膚 |
| P0 | 卡帶存檔（`.sav`, battery save）自動保存 | mGBA |
| P0 | **加速**：1× / 2× / 3× / 4× / 5× | mGBA Fast Forward、Delta 快轉 |
| P0 | **即時存檔**（Save State）：快速存 / 讀 + 9 個槽位 + 縮圖 | mGBA 存檔槽、Delta 存檔清單 |
| P1 | 自動續玩（Auto Save State：切出 App / 關閉時自動存，重開時回到原處） | Delta 自動存檔 |
| P1 | 離線可用、可加到主畫面（PWA） | — |
| P1 | 藍牙手把（Gamepad API）、鍵盤 | mGBA、Delta |
| P1 | 備份匯出 / 匯入（`.sav`、存檔槽、整包備份） | Delta |
| P2 | 倒轉（Rewind）、金手指（Cheats）、畫面濾鏡、多款控制器外觀 | mGBA、Delta |

**不做**：內建或下載 ROM、BIOS 分發（mGBA 內建 HLE BIOS，不需要 BIOS 檔）。

---

## 2. 平台與技術選型（已決定）

### 2.1 平台：PWA（Progressive Web App）

| 選項 | 結論 | 理由 |
|---|---|---|
| **PWA (Web + WASM)** | ✅ 採用 | iOS / Android 同一份程式碼；不需上架 App Store（模擬器在 iOS 側載很麻煩）；加到主畫面後全螢幕、可離線 |
| 原生 iOS (Swift) | ✗ | 只限 iOS、需開發者帳號與側載 |
| React Native / Flutter | ✗ | 仍需把 C 核心橋接到兩個平台，成本高 |

### 2.2 技術棧

| 層 | 選擇 | 版本 |
|---|---|---|
| 模擬核心 | `@thenick775/mgba-wasm`（mGBA 編譯成 WebAssembly，gbajs3 使用中） | **鎖定 `2.6.0`** |
| 建置 | Vite + TypeScript（strict） | Vite 6 / TS 5 |
| UI | React 18 | 18.3.x |
| 狀態管理 | Zustand | 5.x |
| 路由 | React Router | 7.x（只用 3–4 個路由） |
| 樣式 | CSS Modules + CSS 變數（設計 token） | — |
| 本地儲存 | IndexedDB（透過 `idb` 套件） | 8.x |
| ZIP 解壓 | `fflate` | 0.8.x |
| PWA | `vite-plugin-pwa`（Workbox） | — |
| 測試 | Vitest（單元）、Playwright（E2E、手機尺寸截圖） | — |
| 部署 | Cloudflare Pages（可設 header），備案 GitHub Pages + `coi-serviceworker` | — |

### 2.3 關鍵限制：Cross-Origin Isolation（一定要處理）

mgba-wasm 使用 pthreads → 需要 `SharedArrayBuffer` → 網站**必須**送出：

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

- 開發：在 `vite.config.ts` 的 `server.headers` 與 `preview.headers` 設定。
- 部署：Cloudflare Pages / Netlify 用 `public/_headers`。
- GitHub Pages 無法設 header → 用 `coi-serviceworker` 注入（備案）。
- `mgba.js` 與 `mgba.wasm` 必須與頁面**同源**（從 `public/core/` 提供，不可走 CDN）。
- 啟動時檢查 `self.crossOriginIsolated === true`，否則顯示錯誤頁，不要讓核心靜默失敗。

---

## 3. 系統分層

```
┌────────────────────────────────────────────────────────────┐
│  UI Layer (React)                                          │
│  LibraryScreen · PlayerScreen · MenuSheet · SaveStateSheet │
│  SettingsScreen · VirtualController · HUD/Toast            │
└──────────────┬─────────────────────────────────────────────┘
               │ 只透過 hooks / store 存取，不直接碰核心
┌──────────────▼─────────────────────────────────────────────┐
│  State Layer (Zustand stores)                              │
│  libraryStore · sessionStore · settingsStore · uiStore     │
└──────────────┬─────────────────────────────────────────────┘
               │
┌──────────────▼─────────────────────────────────────────────┐
│  Service Layer（純 TS，無 React 依賴，可單元測試）          │
│  EmulatorService ── implements EmulatorCore interface      │
│  LibraryService   (匯入、解析 ROM header、SHA-1)            │
│  SaveStateService (槽位、縮圖、自動存檔)                     │
│  InputService     (InputBus：觸控 / 手把 / 鍵盤 → GBA 按鍵)  │
│  StorageService   (IndexedDB 封裝)                          │
│  LifecycleService (切背景、關閉 → 暫停 + 存檔 + 同步)         │
│  BackupService    (匯出 / 匯入)                              │
└──────────────┬─────────────────────────────────────────────┘
               │
┌──────────────▼─────────────────────────────────────────────┐
│  Core Adapter                                              │
│  MgbaCore (真實，包裝 mgba-wasm)  ·  MockCore (UI 開發用)    │
└──────────────┬─────────────────────────────────────────────┘
               │
┌──────────────▼─────────────────────────────────────────────┐
│  mgba-wasm (WASM + pthreads)  ── Emscripten FS (IDBFS)     │
└────────────────────────────────────────────────────────────┘
```

**規則：**
1. UI 元件**絕不**直接 import `mgba-wasm`。一律經過 `EmulatorCore` 介面。
2. Service 層不 import React。
3. 透過 `VITE_CORE=mock` 環境變數或 `?core=mock` query 切換 MockCore，UI 可在沒有核心的情況下開發與截圖。

---

## 4. 目錄結構

```
Dot-ROM-Runner/
├─ public/
│  ├─ core/                 # mgba.js / mgba.wasm（postinstall script 從 node_modules 複製）
│  ├─ icons/                # PWA 圖示
│  └─ _headers              # COOP / COEP
├─ src/
│  ├─ main.tsx
│  ├─ app/                  # App.tsx、路由、全域 provider、COI 檢查
│  ├─ core/
│  │  ├─ EmulatorCore.ts    # 介面（§5）
│  │  ├─ MgbaCore.ts        # 真實實作
│  │  ├─ MockCore.ts        # 假核心：畫測試圖、依速度跑 frame counter
│  │  └─ createCore.ts      # 依環境選擇實作
│  ├─ services/
│  │  ├─ storage/db.ts      # IndexedDB schema（§7）
│  │  ├─ library.ts
│  │  ├─ romHeader.ts       # 解析標題 / 遊戲代碼
│  │  ├─ saveStates.ts
│  │  ├─ input/
│  │  │  ├─ InputBus.ts
│  │  │  ├─ touch.ts        # 由 VirtualController 呼叫
│  │  │  ├─ gamepad.ts
│  │  │  └─ keyboard.ts
│  │  ├─ lifecycle.ts
│  │  └─ backup.ts
│  ├─ stores/               # Zustand
│  ├─ screens/
│  │  ├─ Library/
│  │  ├─ Player/
│  │  └─ Settings/
│  ├─ components/
│  │  ├─ VirtualController/ # DPad、FaceButton、ShoulderButton、SmallButton、MenuButton
│  │  ├─ sheets/            # MenuSheet、SaveStateSheet
│  │  └─ common/            # Toast、HUD、Button、Sheet、EmptyState
│  ├─ styles/tokens.css     # 設計 token
│  └─ i18n/zh-TW.ts         # 所有 UI 字串（繁體中文）
├─ tests/ (unit + e2e)
└─ docs/
   ├─ ARCHITECTURE.md       # 本文件
   ├─ UI_SPEC.md            # UI 細節規格
   └─ screenshots/
```

---

## 5. 核心介面 `EmulatorCore`（所有實作的契約）

```ts
export type GbaButton =
  | 'A' | 'B' | 'L' | 'R' | 'Start' | 'Select'
  | 'Up' | 'Down' | 'Left' | 'Right';

export type SpeedMultiplier = 1 | 2 | 3 | 4 | 5;

export interface EmulatorCore {
  readonly kind: 'mgba' | 'mock';

  /** 綁定 canvas 並初始化（含 FSInit）。只呼叫一次。 */
  init(canvas: HTMLCanvasElement): Promise<void>;

  /** 載入 ROM 並開始執行。gameId 用來決定 FS 內的檔名。 */
  loadRom(gameId: string, rom: Uint8Array): Promise<void>;
  quit(): Promise<void>;          // 結束遊戲、清除 FS 中暫存的 ROM
  reset(): void;

  pause(): void;
  resume(): void;
  readonly isPaused: boolean;

  /** 加速 */
  setSpeed(multiplier: SpeedMultiplier): void;
  getSpeed(): SpeedMultiplier;

  /** 輸入 */
  press(button: GbaButton): void;
  release(button: GbaButton): void;

  /** 即時存檔（slot 0 = 快速存檔，1–9 = 一般槽位） */
  saveState(slot: number): Promise<boolean>;
  loadState(slot: number): Promise<boolean>;
  deleteState(slot: number): Promise<void>;
  hasState(slot: number): boolean;

  /** 自動存檔（續玩） */
  captureAutoState(): Promise<boolean>;
  loadAutoState(): Promise<boolean>;

  /** 卡帶存檔 */
  exportBatterySave(): Uint8Array | null;
  importBatterySave(data: Uint8Array): Promise<void>;

  /** 擷取目前畫面（存檔縮圖用），回傳 PNG Blob，約 240×160 */
  captureFrame(): Promise<Blob>;

  setVolume(v: number): void;     // 0..1
  /** 將記憶體中的 FS 寫回 IndexedDB */
  sync(): Promise<void>;

  on(event: CoreEvent, cb: () => void): () => void; // 回傳 unsubscribe
}

export type CoreEvent = 'batterySaveUpdated' | 'crashed' | 'frame';
```

### 5.1 `MgbaCore` 對應 mgba-wasm API

| EmulatorCore | mgba-wasm |
|---|---|
| `init` | `mGBA({ canvas })` → `FSInit()` → `setCoreSettings({...})` |
| `loadRom` | `FS.writeFile(\`${gamePath}/${gameId}.gba\`, rom)` → `loadGame(path)` |
| `quit` | `quitGame()` → `FS.unlink(romPath)` → `FSSync()` |
| `setSpeed(n)` | `setFastForwardMultiplier(n)` |
| `press / release` | `buttonPress(name)` / `buttonUnpress(name)` |
| `saveState / loadState` | `saveState(slot)` / `loadState(slot)` 後 `FSSync()` |
| `captureAutoState / loadAutoState` | `forceAutoSaveState()` / `loadAutoSaveState()` |
| `exportBatterySave` | `getSave()` |
| `on('batterySaveUpdated')` | `addCoreCallbacks({ saveDataUpdatedCallback })` |
| `on('crashed')` | `coreCrashedCallback` |
| `captureFrame` | `canvas.toBlob()`（若 WebGL 讀不到內容，改用 `screenshot()` 再讀 `screenshotsPath` 的 PNG） |

**初始 `setCoreSettings`：**
```ts
{
  autoSaveStateEnable: true,
  autoSaveStateTimerIntervalSeconds: 30,
  restoreAutoSaveStateOnLoad: false, // 由 App 詢問使用者「要繼續上次進度嗎？」
  rewindEnable: false,               // P2 再開
  audioSampleRate: 48000,
  audioBufferSize: 1024,
  timestepSync: true,
}
```

**檔名規則：** FS 內一律用 `gameId`（ROM 的 SHA-1 前 16 碼）作為檔名，例如 `a1b2c3d4e5f60718.gba`。這樣 mGBA 產生的 `.sav`、`.ss1` 等都以 gameId 命名，不會因使用者改名或同名 ROM 而衝突。

### 5.2 `MockCore`

- 在 canvas 上畫 240×160 的測試圖（漸層 + 移動方塊 + frame 計數 + 目前速度 + 目前按下的按鍵）。
- `setSpeed` 會實際讓動畫加速，用來驗證 HUD。
- `saveState` 存在記憶體 Map 中；`captureFrame` 回傳 canvas 截圖。
- 讓 UI Agent 與 E2E 測試可以在沒有 ROM 的情況下跑完整流程。

---

## 6. 主要流程

### 6.1 匯入 ROM
```
使用者點「匯入」→ <input type=file accept=".gba,.zip" multiple>
→ LibraryService.import(files)
   ├─ .zip → fflate 解壓，取出第一個 .gba
   ├─ 驗證：大小 ≤ 32MB、header 0xB2 固定值 0x96
   ├─ 計算 SHA-1 → gameId（前 16 hex）；重複則略過並提示
   ├─ 解析 header：標題 (0xA0, 12 bytes)、遊戲代碼 (0xAC, 4 bytes)
   └─ 寫入 IndexedDB：games（metadata）+ roms（Blob）
→ libraryStore 更新 → 畫面顯示新卡片
```
匯入後呼叫一次 `navigator.storage.persist()`，降低瀏覽器清除資料的機率。

### 6.2 開始遊戲
```
點卡片 → /play/:gameId
→ 讀 roms[gameId] → core.loadRom()
→ 若有 auto state → 顯示「繼續上次進度 / 從頭開始」
→ 套用 settingsStore（音量、速度預設 1×）
→ 第一次觸控時 resume AudioContext（iOS 必須由使用者手勢觸發）
```

### 6.3 加速
- MENU 內提供分段選擇器：`1× 2× 3× 4× 5×`。
- 畫面右上角 HUD 顯示 `▶▶ 3×`（1× 時隱藏）。點 HUD 可在 1× 與「上次選的倍率」之間切換（快速開關）。
- 設定項：「加速時靜音」（預設開）。
- 每局遊戲開始時速度重設為 1×（不持久化）。

### 6.4 即時存檔
- MENU 內：**快速存檔**（slot 0）、**快速讀檔**、**存檔管理**（開啟 SaveStateSheet）。
- SaveStateSheet：顯示 自動存檔 + slot 1–9，每格有縮圖、時間；點空槽 = 存，點有內容的槽 = 讀 / 覆蓋 / 刪除。
- 存檔流程：`core.pause()` → `captureFrame()` → `core.saveState(slot)` → 寫入 `stateMeta`（縮圖、時間）→ `core.sync()` → `resume()` → Toast「已存到槽位 N」。
- 讀檔前若該局有未存進度，不另外確認（與 mGBA 一致），但先自動做一次 `captureAutoState()` 作為保險（Delta 做法）。

### 6.5 生命週期（手機特別重要）
| 事件 | 動作 |
|---|---|
| `visibilitychange → hidden` / `pagehide` | `pause()` → `captureAutoState()` → `sync()` |
| `visibilitychange → visible` | 保持暫停，顯示「點擊繼續」覆蓋層（避免突然有聲音） |
| `batterySaveUpdated` | debounce 1 秒後 `sync()` |
| 從遊戲返回遊戲庫 | `captureAutoState()` → `quit()` |
| `crashed` | 顯示錯誤，提供「重新載入」 |

---

## 7. 資料儲存

### 7.1 責任分工
| 資料 | 存放位置 | 理由 |
|---|---|---|
| ROM 二進位 | 我們的 IndexedDB `roms` | 單一來源；FS 內只放遊戲進行中的暫存複本，`quit()` 時刪除 |
| 遊戲 metadata | IndexedDB `games` | — |
| `.sav`、save state、auto state | mgba-wasm 的 Emscripten IDBFS（`/data/...`） | 核心原生管理，避免自己搬資料 |
| 存檔縮圖與時間 | IndexedDB `stateMeta` | FS 中沒有縮圖 |
| 設定 | `localStorage`（小、同步讀取） | — |

### 7.2 IndexedDB schema（DB 名稱 `dot-rom-runner`, version 1）
```ts
games:     { id: string; title: string; gameCode: string; fileName: string;
             size: number; addedAt: number; lastPlayedAt?: number;
             cover?: Blob }                       // keyPath: id
roms:      { id: string; data: Blob }             // keyPath: id
stateMeta: { key: string /* `${gameId}:${slot}` */; gameId: string;
             slot: number; createdAt: number; thumbnail: Blob }
           // keyPath: key, index: gameId
```

### 7.3 iOS 儲存風險
- Safari 對「未加到主畫面」的網站，7 天未造訪可能清除資料 → 首次使用時提示「加到主畫面」。
- 提供「備份」：將 games + roms + FS 中的 `/data` 打包成 `.zip` 下載；可再匯入還原。

---

## 8. 輸入系統

```
Touch (VirtualController) ─┐
Gamepad API (rAF 輪詢) ─────┼─► InputBus ─► 參考計數合併 ─► core.press / release
Keyboard ──────────────────┘
```

- **InputBus** 以「來源 + 按鍵」做參考計數，多個來源同時按同一鍵時，全部放開才送出 release。
- **觸控規則**（參考 Delta）：
  - 控制器整層一個 Pointer Events 監聽，自行 hit-test，**支援手指滑動換鍵**（從 A 滑到 B 不必抬手）。
  - 十字鍵分 8 方向（中心死區 15%），斜角同時按兩鍵。
  - A 與 B 之間有隱藏的「A+B」熱區。
  - 每個按鍵 hit area 比視覺大 20%。
  - `touch-action: none`、`user-select: none`、`-webkit-touch-callout: none`、viewport `user-scalable=no`，禁止捲動 / 縮放 / 長按選單。
  - 觸覺回饋：`navigator.vibrate(10)`（Android）；iOS 不支援則不處理。
- **Gamepad**：預設對應標準配置（A/B/LB/RB/Start/Back/D-pad/左搖桿）。
- **Keyboard**：方向鍵、Z=B、X=A、A=L、S=R、Enter=Start、Shift=Select、Tab=按住加速。

---

## 9. UI 結構（細節見 `docs/UI_SPEC.md`）

| 路由 | 畫面 |
|---|---|
| `/` | LibraryScreen：遊戲格狀清單、匯入按鈕、空狀態 |
| `/play/:gameId` | PlayerScreen：遊戲畫面 + VirtualController（依方向自動切換直式 / 橫式） |
| `/settings` | SettingsScreen |
| （Sheet）| MenuSheet、SaveStateSheet：PlayerScreen 上的底部 / 側邊面板 |

控制器配置依使用者手繪設計圖，見 `UI_SPEC.md` §2。

---

## 10. 非功能需求

| 項目 | 目標 |
|---|---|
| 效能 | 中階手機 1× 穩定 60fps；5× 在 iPhone 12 以上可達 ≥ 4×（無法全速時 HUD 顯示實際倍率） |
| 輸入延遲 | 觸控 → `press()` 同一個事件迴圈內完成，不經 React state |
| 首次載入 | WASM 預快取；第二次起可離線開啟 |
| 相容 | iOS Safari 16.4+、Android Chrome 110+ |
| 安全區 | 使用 `env(safe-area-inset-*)`，避開瀏海與 Home 條 |
| 授權 | mGBA 為 MPL-2.0，於設定頁「關於」列出授權與原始碼連結 |

---

## 11. 開發階段與 Agent 分工

每個階段都要：通過 `npm run build`、`npm run test`、提供手機尺寸截圖（Playwright：iPhone 14 直式 + 橫式）。

| 階段 | 內容 | 驗收條件 |
|---|---|---|
| **Phase 0** UI 骨架 | Vite 專案、全部畫面、VirtualController（含真實多點觸控邏輯）、MockCore、InputBus、設計 token | 以 MockCore 能走完：遊戲庫 → 遊玩 → MENU → 切速度 → 存 / 讀檔 → 返回 |
| **Phase 1** 核心整合 | `MgbaCore`、COOP/COEP、postinstall 複製核心、ROM 匯入（含 zip）、IndexedDB、卡帶存檔、COI 檢查頁 | 匯入真實 ROM 可遊玩、有聲音、重開 App 卡帶存檔仍在 |
| **Phase 2** 加速 + 即時存檔 | `setSpeed`、HUD、SaveStateService、縮圖、自動存檔與續玩、生命週期 | 2–5× 皆可切換；10 個槽位可存讀；切出 App 再回來可續玩 |
| **Phase 3** PWA + 周邊 | Service Worker、manifest、加到主畫面提示、Gamepad、鍵盤、設定頁全部功能、備份匯出入 | 飛航模式下可開啟並遊玩；藍牙手把可操作；備份可還原 |
| **Phase 4** 進階 | Rewind（`toggleRewind`）、Cheats（`uploadCheats`）、畫面濾鏡、控制器外觀切換 | — |

Phase 1 與 Phase 0 可並行（Phase 1 Agent 只做 `src/core/MgbaCore.ts` 與 `services/`，不碰 UI）。

---

## 12. 已知風險

| 風險 | 對策 |
|---|---|
| iOS 未加到主畫面時資料被清除 | 加到主畫面提示 + 備份功能 |
| iOS 靜音開關讓 Web Audio 無聲 | 「關於音效」說明；第一次觸控時 resume AudioContext |
| 舊手機 5× 跑不動 | HUD 顯示實際速度；不強求 |
| mgba-wasm API 變動 | 鎖定版本；所有呼叫集中在 `MgbaCore.ts` |
| WebGL canvas 無法 `toBlob` | 改用核心 `screenshot()` |
