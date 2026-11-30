import { describe, expect, it } from 'vitest';
import { selectCoreKind } from '../../src/core/createCore';

describe('selectCoreKind', () => {
  it('defaults to the real core', () => {
    expect(selectCoreKind('', undefined)).toBe('mgba');
    expect(selectCoreKind('?foo=1', '')).toBe('mgba');
  });
  it('uses mock for ?core=mock', () => {
    expect(selectCoreKind('?core=mock', undefined)).toBe('mock');
  });
  it('uses mock for VITE_CORE=mock', () => {
    expect(selectCoreKind('', 'mock')).toBe('mock');
  });
});
