import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { MAX_ROM_BYTES, extractFromZip, validateRom } from '../../src/services/library';

const rom = (size = 0x200, fixed = 0x96) => {
  const r = new Uint8Array(size);
  r[0xb2] = fixed;
  return r;
};

describe('validateRom', () => {
  it('accepts a valid header', () => expect(validateRom(rom())).toBe('ok'));
  it('rejects wrong fixed byte', () => expect(validateRom(rom(0x200, 0x00))).toBe('invalidRom'));
  it('rejects too-short files', () => expect(validateRom(new Uint8Array(10))).toBe('invalidRom'));
  it('accepts exactly 32MB', () => expect(validateRom(rom(MAX_ROM_BYTES))).toBe('ok'));
  it('rejects > 32MB', () => expect(validateRom(rom(MAX_ROM_BYTES + 1))).toBe('tooLarge'));
  it('validates the extracted zip content', () => {
    const z = zipSync({ 'game.gba': rom() });
    const inner = extractFromZip(z);
    expect(inner?.name).toBe('game.gba');
    expect(validateRom(inner!.data)).toBe('ok');
  });
});
