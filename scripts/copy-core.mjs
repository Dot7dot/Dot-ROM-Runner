// 將 @thenick775/mgba-wasm 的 mgba.js / mgba.wasm 複製到 public/core/（需與頁面同源）。
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'node_modules/@thenick775/mgba-wasm/dist');
const dst = path.join(root, 'public/core');

if (!existsSync(src)) {
  console.warn('[copy-core] 找不到 @thenick775/mgba-wasm，略過（請先 npm install）');
  process.exit(0);
}
mkdirSync(dst, { recursive: true });
for (const f of ['mgba.js', 'mgba.wasm']) copyFileSync(path.join(src, f), path.join(dst, f));
console.log('[copy-core] 已複製 mgba.js / mgba.wasm → public/core/');
