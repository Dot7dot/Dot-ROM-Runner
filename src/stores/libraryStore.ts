import { create } from 'zustand';
import type { GameRecord } from '../services/storage/db';
import * as lib from '../services/library';
import { t } from '../i18n/zh-TW';
import { useUiStore } from './uiStore';

interface LibraryState {
  games: GameRecord[];
  loaded: boolean;
  importing: boolean;
  load: () => Promise<void>;
  importFiles: (files: FileList | File[]) => Promise<void>;
  rename: (id: string, title: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  markPlayed: (id: string) => Promise<void>;
}

/** 最近遊玩優先，其次最近加入 */
export const sortGames = (games: GameRecord[]) =>
  [...games].sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0) || b.addedAt - a.addedAt);

export const useLibraryStore = create<LibraryState>((set, get) => ({
  games: [],
  loaded: false,
  importing: false,
  load: async () => {
    const games = await lib.listGames();
    set({ games: sortGames(games), loaded: true });
  },
  importFiles: async (files) => {
    const toast = useUiStore.getState().showToast;
    set({ importing: true });
    for (const f of Array.from(files)) {
      const r = await lib.importFile(f);
      if (r.status === 'added') toast(t.library.imported(r.game.title));
      else if (r.status === 'duplicate') toast(t.library.duplicate(r.game.title));
      else if (r.reason === 'tooLarge') toast(t.library.tooLarge);
      else if (r.reason === 'invalidRom') toast(t.library.invalidRom(r.name));
      else toast(t.library.importFailed(r.name));
    }
    await get().load();
    set({ importing: false });
  },
  rename: async (id, title) => {
    await lib.renameGame(id, title);
    await get().load();
  },
  remove: async (id) => {
    await lib.deleteGame(id);
    await get().load();
  },
  markPlayed: async (id) => {
    await lib.touchPlayed(id);
    await get().load();
  },
}));
