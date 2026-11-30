import { getDb, type StateMetaRecord } from './storage/db';

export const AUTO_SLOT = -1;
export const QUICK_SLOT = 0;
export const SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

const key = (gameId: string, slot: number) => `${gameId}:${slot}`;

export async function putStateMeta(gameId: string, slot: number, thumbnail: Blob) {
  const rec: StateMetaRecord = { key: key(gameId, slot), gameId, slot, createdAt: Date.now(), thumbnail };
  await (await getDb()).put('stateMeta', rec);
  return rec;
}

export async function listStateMeta(gameId: string): Promise<StateMetaRecord[]> {
  return (await getDb()).getAllFromIndex('stateMeta', 'gameId', gameId);
}

export async function deleteStateMeta(gameId: string, slot: number) {
  await (await getDb()).delete('stateMeta', key(gameId, slot));
}

/** 「今天 14:32」「昨天 09:05」「11/28 21:10」 */
export function formatStateTime(ts: number, labels: { today: string; yesterday: string }, now = new Date()): string {
  const d = new Date(ts);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return `${labels.today} ${hm}`;
  if (diff === 1) return `${labels.yesterday} ${hm}`;
  return `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}
