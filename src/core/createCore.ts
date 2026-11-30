import type { EmulatorCore } from './EmulatorCore';
import { MockCore } from './MockCore';
import { MgbaCore } from './MgbaCore';

/** 純函式：依 URL query 與 env 決定核心種類（便於測試）。 */
export function selectCoreKind(search: string, envCore: string | undefined): 'mgba' | 'mock' {
  if (new URLSearchParams(search).get('core') === 'mock') return 'mock';
  if (envCore === 'mock') return 'mock';
  return 'mgba';
}

let kind: 'mgba' | 'mock' | null = null;
/** 第一次呼叫時決定並固定（之後 SPA 導覽會丟掉 ?core=mock，仍需維持）。 */
export function getCoreKind(): 'mgba' | 'mock' {
  kind ??= selectCoreKind(globalThis.location?.search ?? '', import.meta.env.VITE_CORE);
  return kind;
}

let mgba: MgbaCore | null = null;

/** MgbaCore 為整個 session 共用的單例（Module 只建立一次）；MockCore 每次新建。 */
export function createCore(): EmulatorCore {
  if (getCoreKind() === 'mock') return new MockCore();
  if (!mgba) {
    mgba = new MgbaCore();
    // E2E 測試用的除錯掛鉤
    (globalThis as { __dotCore?: unknown }).__dotCore = mgba;
  }
  return mgba;
}
