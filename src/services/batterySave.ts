import { createCore } from '../core/createCore';
import { getSharedCanvas } from '../core/canvas';
import { hasBatteryFsAccess } from '../core/extras';

/** 取得已初始化的核心；不需要正在執行遊戲。mock 核心不支援卡帶存檔檔案存取，回傳 null。 */
async function fsCore() {
  const core = createCore();
  if (!hasBatteryFsAccess(core)) return null;
  await core.init(getSharedCanvas());
  return core;
}

export type SaveResult = 'ok' | 'none' | 'unavailable';

function download(data: Uint8Array, name: string) {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'save';

/** 匯出 `<title>.sav`。 */
export async function exportSave(gameId: string, title: string): Promise<SaveResult> {
  const core = await fsCore();
  if (!core) return 'unavailable';
  const data = await core.readBatterySaveFromFs(gameId);
  if (!data || data.length === 0) return 'none';
  download(data, `${safeName(title)}.sav`);
  return 'ok';
}

/** 匯入 .sav → `${savePath}/${gameId}.sav` → sync。 */
export async function importSave(gameId: string, file: File): Promise<SaveResult> {
  const core = await fsCore();
  if (!core) return 'unavailable';
  const data = new Uint8Array(await file.arrayBuffer());
  if (data.length === 0) throw new Error('empty save');
  await core.writeBatterySaveToFs(gameId, data);
  return 'ok';
}
