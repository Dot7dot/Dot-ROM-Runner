# Dot ROM Runner

在手機上遊玩 GBA 遊戲的模擬器 App（PWA）。使用者自行匯入合法持有的 ROM，支援直式 / 橫式虛擬手把、1×–5× 加速、即時存檔（含縮圖與 9 個槽位）。

> 目前進度：**Phase 0（UI 骨架）**。使用 `MockCore` 假核心，已可走完「遊戲庫 → 匯入 → 遊玩 → 按鍵 → MENU → 切速度 → 存 / 讀檔 → 返回」；mGBA 核心（`@thenick775/mgba-wasm`）將在 Phase 1 接入。

## 特色

- 依手繪設計圖實作的掌機配置：直式（MENU 壓在螢幕上緣、十字鍵在左、A 右上 / B 左下、Select / Start 置中於底部）與橫式自動切換，並補上 L / R 肩鍵。
- 真實多點觸控：單一 Pointer Events 層自行 hit-test、手指滑動換鍵、8 方向十字鍵（15% 死區）、隱藏 A+B 熱區、熱區比視覺大 20%、按下狀態直接寫 DOM（零延遲）。
- 輸入匯流排 `InputBus`（觸控 / 鍵盤 / 手把以來源參考計數合併）。
- 遊戲庫：匯入檔案存入 IndexedDB、解析 GBA header、像素風占位封面、空狀態、加到主畫面提示。
- 全部介面字串為繁體中文（`src/i18n/zh-TW.ts`）。

## 開發

```bash
npm install        # 安裝相依套件
npm run dev        # 開發伺服器（已加上 COOP / COEP header）
npm run build      # 型別檢查 + 正式建置
npm run test       # Vitest 單元測試
npm run preview    # 預覽建置結果（port 4173）
```

端對端流程與手機尺寸截圖（需先 `npm run build`；使用環境中的 Chromium，沒有的話先執行 `npx playwright install chromium`）：

```bash
npm run build && npm run screenshots
```

截圖輸出到 `docs/screenshots/`（iPhone 14 直式 390×844、橫式 844×390，deviceScaleFactor 2）。

### 鍵盤對應

方向鍵 = 十字鍵、`X` = A、`Z` = B、`A` = L、`S` = R、`Enter` = Start、`Shift` = Select、按住 `Tab` = 加速（5×）。

## 文件

- [系統架構設計書](docs/ARCHITECTURE.md)：技術選型、分層、`EmulatorCore` 介面、開發階段
- [UI 規格](docs/UI_SPEC.md)：直式 / 橫式配置、Sheet、遊戲庫、設定頁
- 截圖：[docs/screenshots/](docs/screenshots/)

## 授權與聲明

本程式不提供任何 ROM 或 BIOS，請只匯入你合法持有的遊戲。mGBA 以 MPL-2.0 授權（Phase 1 起使用）。
