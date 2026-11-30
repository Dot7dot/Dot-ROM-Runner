// 以 import(url) 於執行期載入 public/core/mgba.js；型別沿用套件自己的 d.ts。
import type mGBAFactory from '@thenick775/mgba-wasm';

export type MgbaFactory = typeof mGBAFactory;
export type MgbaModule = Awaited<ReturnType<MgbaFactory>>;
