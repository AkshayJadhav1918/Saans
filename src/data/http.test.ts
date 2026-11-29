import { describe, expect, it, vi } from 'vitest';
import { fetchJson } from './http';

describe('fetchJson edge cases', () => {
  it('maps non-abort failures to a network error result', async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const res = await fetchJson('https://example.com/api');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe('http.error.network_failure');
  });

  it('recognizes abort-like plain objects as timeouts', async () => {
    global.fetch = vi.fn().mockRejectedValue({ name: 'AbortError' });
    const res = await fetchJson('https://example.com/api');
    if (!res.ok) expect(res.error).toBe('http.error.timeout');
    expect(res.ok).toBe(false);
  });

  it('treats other thrown objects as network failures', async () => {
    global.fetch = vi.fn().mockRejectedValue({ name: 'SomethingElse' });
    const res = await fetchJson('https://example.com/api');
    if (!res.ok) expect(res.error).toBe('http.error.network_failure');
    expect(res.ok).toBe(false);
  });

  it('accepts responses that omit a content-length header', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers(),
      json: async () => ({ ok: 1 }),
    });
    const res = await fetchJson('https://example.com/api');
    expect(res).toEqual({ ok: true, value: { ok: 1 } });
  });
});
