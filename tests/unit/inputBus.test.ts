import { describe, expect, it, vi } from 'vitest';
import { InputBus } from '../../src/services/input/InputBus';

function make() {
  const sink = { press: vi.fn(), release: vi.fn() };
  return { bus: new InputBus(sink), sink };
}

describe('InputBus ref-counting', () => {
  it('presses once and releases only when all sources let go', () => {
    const { bus, sink } = make();
    bus.set('touch:1', 'A', true);
    bus.set('keyboard', 'A', true);
    expect(sink.press).toHaveBeenCalledTimes(1);
    bus.set('touch:1', 'A', false);
    expect(sink.release).not.toHaveBeenCalled();
    expect(bus.isPressed('A')).toBe(true);
    bus.set('keyboard', 'A', false);
    expect(sink.release).toHaveBeenCalledTimes(1);
    expect(bus.isPressed('A')).toBe(false);
  });

  it('is idempotent per source', () => {
    const { bus, sink } = make();
    bus.set('touch:1', 'B', true);
    bus.set('touch:1', 'B', true);
    bus.set('touch:1', 'B', false);
    expect(sink.press).toHaveBeenCalledTimes(1);
    expect(sink.release).toHaveBeenCalledTimes(1);
  });

  it('ignores release for a button never pressed', () => {
    const { bus, sink } = make();
    bus.set('x', 'L', false);
    expect(sink.release).not.toHaveBeenCalled();
  });

  it('releaseSource releases only that source', () => {
    const { bus, sink } = make();
    bus.set('touch:1', 'A', true);
    bus.set('touch:1', 'Up', true);
    bus.set('gamepad', 'Up', true);
    bus.releaseSource('touch:1');
    expect(sink.release).toHaveBeenCalledWith('A');
    expect(sink.release).not.toHaveBeenCalledWith('Up');
    expect(bus.isPressed('Up')).toBe(true);
  });

  it('notifies subscribers on effective state change only', () => {
    const { bus } = make();
    const cb = vi.fn();
    bus.subscribe(cb);
    bus.set('a', 'R', true);
    bus.set('b', 'R', true);
    bus.releaseAll();
    expect(cb.mock.calls).toEqual([['R', true], ['R', false]]);
  });
});
