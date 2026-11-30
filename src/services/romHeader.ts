export interface GbaHeader {
  /** 0xA0 起 12 bytes 的遊戲標題（已去除空字元與空白） */
  title: string;
  /** 0xAC 起 4 bytes 的遊戲代碼 */
  gameCode: string;
  /** 0xB2 固定值是否為 0x96，且長度足夠 */
  valid: boolean;
}

function ascii(data: Uint8Array, start: number, len: number): string {
  let out = '';
  for (let i = start; i < start + len && i < data.length; i++) {
    const c = data[i];
    if (c === 0) break;
    out += c >= 0x20 && c < 0x7f ? String.fromCharCode(c) : '';
  }
  return out.trim();
}

export function parseGbaHeader(data: Uint8Array): GbaHeader {
  if (data.length < 0xc0) return { title: '', gameCode: '', valid: false };
  return {
    title: ascii(data, 0xa0, 12),
    gameCode: ascii(data, 0xac, 4),
    valid: data[0xb2] === 0x96,
  };
}
