import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export interface GameRecord {
  id: string;
  title: string;
  gameCode: string;
  fileName: string;
  size: number;
  addedAt: number;
  lastPlayedAt?: number;
  cover?: Blob;
}

export interface StateMetaRecord {
  key: string; // `${gameId}:${slot}`；slot -1 = 自動存檔
  gameId: string;
  slot: number;
  createdAt: number;
  thumbnail: Blob;
}

interface DotDB extends DBSchema {
  games: { key: string; value: GameRecord };
  roms: { key: string; value: { id: string; data: Blob } };
  stateMeta: { key: string; value: StateMetaRecord; indexes: { gameId: string } };
}

let dbPromise: Promise<IDBPDatabase<DotDB>> | null = null;

export function getDb() {
  dbPromise ??= openDB<DotDB>('dot-rom-runner', 1, {
    upgrade(db) {
      db.createObjectStore('games', { keyPath: 'id' });
      db.createObjectStore('roms', { keyPath: 'id' });
      const sm = db.createObjectStore('stateMeta', { keyPath: 'key' });
      sm.createIndex('gameId', 'gameId');
    },
  });
  return dbPromise;
}
