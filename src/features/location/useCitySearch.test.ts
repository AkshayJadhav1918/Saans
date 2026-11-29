import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeTimers } from '../../../tests/helpers';
import { useCitySearch } from './useCitySearch';

const geoResponse = {
  results: [
    { id: 1, name: 'Delhi', latitude: 28.6, longitude: 77.2, country: 'India', admin1: 'Delhi' },
  ],
};

function mockFetch(body: unknown, ok = true): void {
  global.fetch = vi.fn().mockResolvedValue({
    ok,
    status: ok ? 200 : 500,
    headers: new Headers(),
    json: async () => body,
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('useCitySearch request lifecycle', () => {
  it('stores results after the debounce fires and the request succeeds', async () => {
    mockFetch(geoResponse);
    const timers = createFakeTimers();
    const { result } = renderHook(() => useCitySearch(timers));

    act(() => result.current.setSearchQuery('Delhi'));
    expect(result.current.isSearching).toBe(true);
    await act(async () => {
      timers.fireAll();
    });

    expect(result.current.isSearching).toBe(false);
    expect(result.current.searchResults).toHaveLength(1);
    expect(result.current.searchError).toBeNull();
  });

  it('exposes the error and clears results when the request fails', async () => {
    mockFetch({}, false);
    const timers = createFakeTimers();
    const { result } = renderHook(() => useCitySearch(timers));

    act(() => result.current.setSearchQuery('Delhi'));
    await act(async () => {
      timers.fireAll();
    });

    expect(result.current.searchError).toBe('http.error.status_500');
    expect(result.current.searchResults).toEqual([]);
  });
});

describe('useCitySearch stale responses and reset', () => {
  it('ignores a response that arrives after the query changed', async () => {
    let release: (value: unknown) => void = () => undefined;
    global.fetch = vi.fn().mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const timers = createFakeTimers();
    const { result } = renderHook(() => useCitySearch(timers));

    act(() => result.current.setSearchQuery('Delhi'));
    await act(async () => {
      timers.fireAll();
    });
    act(() => result.current.setSearchQuery(''));
    await act(async () => {
      release({ ok: true, status: 200, headers: new Headers(), json: async () => geoResponse });
    });

    expect(result.current.searchResults).toEqual([]);
    expect(result.current.isSearching).toBe(false);
  });

  it('clears query, results, and errors through clearSearch', async () => {
    mockFetch(geoResponse);
    const timers = createFakeTimers();
    const { result } = renderHook(() => useCitySearch(timers));

    act(() => result.current.setSearchQuery('Delhi'));
    await act(async () => {
      timers.fireAll();
    });
    act(() => result.current.clearSearch());

    expect(result.current.searchQuery).toBe('');
    expect(result.current.searchResults).toEqual([]);
  });
});
