import { describe, expect, it } from 'vitest';
import { parseGbaHeader } from '../../src/services/romHeader';

function makeRom(title: string, code: string, fixed = 0x96) {
  const rom = new Uint8Array(0x200);
  for (let i = 0; i < title.length; i++) rom[0xa0 + i] = title.charCodeAt(i);
  for (let i = 0; i < code.length; i++) rom[0xac + i] = code.charCodeAt(i);
  rom[0xb2] = fixed;
  return rom;
}

describe('parseGbaHeader', () => {
  it('reads title and game code', () => {
    expect(parseGbaHeader(makeRom('POKEMON EMER', 'BPEE'))).toEqual({
      title: 'POKEMON EMER',
      gameCode: 'BPEE',
      valid: true,
    });
  });
  it('trims null padding', () => {
    expect(parseGbaHeader(makeRom('ZELDA', 'AZLE')).title).toBe('ZELDA');
  });
  it('flags a bad fixed byte', () => {
    expect(parseGbaHeader(makeRom('X', 'AAAA', 0x00)).valid).toBe(false);
  });
  it('handles tiny files', () => {
    expect(parseGbaHeader(new Uint8Array(10))).toEqual({ title: '', gameCode: '', valid: false });
  });
});
