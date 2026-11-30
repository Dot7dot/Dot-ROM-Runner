import { unzipSync } from 'fflate';
import { getDb, type GameRecord } from './storage/db';
import { parseGbaHeader } from './romHeader';
import { generateCover } from './cover';

export const MAX_ROM_BYTES = 32 * 1024 * 1024;

export type ImportResult =
  | { status: 'added'; game: GameRecord }
  | { status: 'duplicate'; game: GameRecord }
  | { status: 'failed'; name: string; reason: 'tooLarge' | 'error' };

async function sha1Hex(data: Uint8Array): Promise<string> {
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-1', data as BufferSource);
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // 非安全環境的備援（僅 UI 開發用）：兩組 FNV 雜湊
  let h1 = 2166136261;
  let h2 = 5381;
  for (let i = 0; i < data.length; i++) {
    h1 = Math.imul(h1 ^ data[i], 16777619);
    h2 = (Math.imul(h2, 33) + data[i]) | 0;
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).repeat(3);
}

function stripExt(name: string) {
  return name.replace(/\.[^.]+$/, '');
}

/** 從 .zip 取出第一個 ROM；找不到副檔名相符者時退而取第一個檔案（Phase 0 寬鬆模式）。 */
export function extractFromZip(zip: Uint8Array): { name: string; data: Uint8Array } | null {
  const files = unzipSync(zip);
  const names = Object.keys(files).filter((n) => !n.endsWith('/'));
  const pick = names.find((n) => /\.(gba|agb)$/i.test(n)) ?? names[0];
  return pick ? { name: pick.split('/').pop() ?? pick, data: files[pick] } : null;
}

export async function importFile(file: File): Promise<ImportResult> {
  try {
    if (file.size > MAX_ROM_BYTES * 2) return { status: 'failed', name: file.name, reason: 'tooLarge' };
    let name = file.name;
    let data: Uint8Array = new Uint8Array(await file.arrayBuffer());
    if (/\.zip$/i.test(name) || (data[0] === 0x50 && data[1] === 0x4b)) {
      const inner = extractFromZip(data);
      if (!inner) return { status: 'failed', name: file.name, reason: 'error' };
      name = inner.name;
      data = inner.data;
    }
    if (data.length > MAX_ROM_BYTES) return { status: 'failed', name: file.name, reason: 'tooLarge' };

    const id = (await sha1Hex(data)).slice(0, 16);
    const db = await getDb();
    const existing = await db.get('games', id);
    if (existing) return { status: 'duplicate', game: existing };

    const header = parseGbaHeader(data);
    // Phase 0 使用模擬核心：header 無效的檔案也允許匯入，標題改用檔名。
    const title = header.valid && header.title ? header.title : stripExt(name);
    const cover = await generateCover(id);
    const game: GameRecord = {
      id,
      title,
      gameCode: header.gameCode,
      fileName: name,
      size: data.length,
      addedAt: Date.now(),
      cover,
    };
    const tx = db.transaction(['games', 'roms'], 'readwrite');
    await Promise.all([
      tx.objectStore('games').put(game),
      tx.objectStore('roms').put({ id, data: new Blob([data as BlobPart]) }),
      tx.done,
    ]);
    try {
      await navigator.storage?.persist?.();
    } catch {
      /* ignore */
    }
    return { status: 'added', game };
  } catch {
    return { status: 'failed', name: file.name, reason: 'error' };
  }
}

export async function listGames(): Promise<GameRecord[]> {
  return (await getDb()).getAll('games');
}

export async function getGame(id: string) {
  return (await getDb()).get('games', id);
}

export async function getRom(id: string): Promise<Uint8Array | null> {
  const rec = await (await getDb()).get('roms', id);
  return rec ? new Uint8Array(await rec.data.arrayBuffer()) : null;
}

export async function renameGame(id: string, title: string) {
  const db = await getDb();
  const g = await db.get('games', id);
  if (g) await db.put('games', { ...g, title });
}

export async function touchPlayed(id: string) {
  const db = await getDb();
  const g = await db.get('games', id);
  if (g) await db.put('games', { ...g, lastPlayedAt: Date.now() });
}

export async function deleteGame(id: string) {
  const db = await getDb();
  const tx = db.transaction(['games', 'roms', 'stateMeta'], 'readwrite');
  const metaKeys = await tx.objectStore('stateMeta').index('gameId').getAllKeys(id);
  await Promise.all([
    tx.objectStore('games').delete(id),
    tx.objectStore('roms').delete(id),
    ...metaKeys.map((k) => tx.objectStore('stateMeta').delete(k)),
    tx.done,
  ]);
}
