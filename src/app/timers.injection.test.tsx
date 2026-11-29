import '@testing-library/jest-dom';
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AI_RETRY_DELAY_MS, TIMEOUT_MS } from '../config/ai-constants';
import { FOCUS_DELAY_MS, NOTICE_DISMISS_MS, SEARCH_DEBOUNCE_MS } from '../config/constants';
import { fetchJson } from '../data/http';
import { GeminiProvider } from '../ai/gemini';
import { HouseholdPanel } from '../features/household/HouseholdPanel';
import { useCitySearch } from '../features/location/useCitySearch';
import { PlanPanel } from '../features/plan/PlanPanel';
import { useAppStore } from '../state/store';
import { createFakeTimers, mockClock } from '../../tests/helpers';
import { App } from './App';

beforeEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  useAppStore.setState({ language: 'en', airData: null, plan: null, aiKey: '' });
});

describe('Injected timers in UI components', () => {
  it('dismisses the household clear notice through the injected timers', async () => {
    const timers = createFakeTimers();
    render(<HouseholdPanel timers={timers} />);

    await userEvent.click(screen.getByRole('button', { name: 'Clear Stored Data' }));
    expect(screen.getByText('All local data successfully cleared.')).toBeInTheDocument();
    expect(timers.delays).toEqual([NOTICE_DISMISS_MS]);

    act(() => timers.fireAll());
    expect(screen.queryByText('All local data successfully cleared.')).not.toBeInTheDocument();
  });

  it('dismisses the plan copy notice through the injected timers', async () => {
    const timers = createFakeTimers();
    const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, pm25: 150, aqi: 200 }));
    useAppStore.setState({ airData: { hourly, currentAqi: 200, currentPm25: 150 } });
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });

    render(<PlanPanel clock={mockClock} timers={timers} />);
    await userEvent.click(screen.getByRole('button', { name: 'Copy Summary Text' }));
    expect(screen.getByText('Summary copied to clipboard.')).toBeInTheDocument();
    expect(timers.delays).toContain(NOTICE_DISMISS_MS);

    act(() => timers.fireAll());
    expect(screen.queryByText('Summary copied to clipboard.')).not.toBeInTheDocument();
  });

  it('delays heading focus after navigation using the injected timers', async () => {
    const timers = createFakeTimers();
    render(<App timers={timers} />);

    await userEvent.click(await screen.findByRole('tab', { name: 'Exposure Budget & Plan' }));
    await userEvent.click(await screen.findByRole('button', { name: /1\) Location & Air/ }));
    expect(timers.delays).toEqual([FOCUS_DELAY_MS]);
    expect(document.activeElement?.id).not.toBe('location-panel-heading');

    await screen.findByRole('heading', { name: 'Monitor Air Quality' });
    act(() => timers.fireAll());
    expect(document.activeElement?.id).toBe('location-panel-heading');
  });

  it('debounces city search using the injected timers and cancels stale requests', () => {
    const timers = createFakeTimers();
    const { result } = renderHook(() => useCitySearch(timers));

    act(() => result.current.setSearchQuery('De'));
    expect(timers.delays).toEqual([SEARCH_DEBOUNCE_MS]);
    expect(timers.pending()).toBe(1);

    act(() => result.current.setSearchQuery('Del'));
    expect(timers.pending()).toBe(1);
    expect(timers.delays).toEqual([SEARCH_DEBOUNCE_MS, SEARCH_DEBOUNCE_MS]);
  });
});

describe('Injected timers in network adapters', () => {
  it('aborts fetchJson when the injected timeout fires', async () => {
    const timers = createFakeTimers();
    global.fetch = vi.fn().mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );

    const pending = fetchJson('https://example.com/slow', undefined, 1234, timers);
    expect(timers.delays).toEqual([1234]);
    timers.fireAll();

    const res = await pending;
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe('http.error.timeout');
  });

  it('cancels the fetchJson timeout after a successful response', async () => {
    const timers = createFakeTimers();
    global.fetch = vi
      .fn()
      .mockResolvedValue({ ok: true, headers: new Headers(), json: async () => ({ a: 1 }) });
    await fetchJson('https://example.com/ok', undefined, 50, timers);
    expect(timers.pending()).toBe(0);
  });

  it('retries Gemini once using the injected sleep and timeout', async () => {
    const timers = createFakeTimers();
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 503 });

    const res = await GeminiProvider.answerQuestion({
      question: 'Mask?',
      apiKey: 'key',
      timers,
      payload: {
        aqiBandKey: 'unhealthy',
        roundedPm25: 120,
        memberKinds: ['adult'],
        actions: [],
        language: 'en',
      },
    });

    expect(res.ok).toBe(false);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(timers.sleeps).toEqual([AI_RETRY_DELAY_MS]);
    expect(timers.delays).toEqual([TIMEOUT_MS, TIMEOUT_MS]);
    expect(timers.pending()).toBe(0);
  });
});
