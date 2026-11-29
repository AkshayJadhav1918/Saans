import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSystemTimers } from './ports';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('System timers port', () => {
  it('runs the callback once the delay elapses', () => {
    const callback = vi.fn();
    createSystemTimers().after(500, callback);
    vi.advanceTimersByTime(499);
    expect(callback).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('cancels a pending callback through the returned canceller', () => {
    const callback = vi.fn();
    const cancel = createSystemTimers().after(500, callback);
    cancel();
    vi.advanceTimersByTime(1000);
    expect(callback).not.toHaveBeenCalled();
  });

  it('resolves sleep after the requested delay', async () => {
    const done = vi.fn();
    const pending = createSystemTimers().sleep(250).then(done);
    await vi.advanceTimersByTimeAsync(249);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(done).toHaveBeenCalledTimes(1);
  });
});
